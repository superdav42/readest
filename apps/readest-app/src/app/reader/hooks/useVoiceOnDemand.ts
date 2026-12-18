// SPDX-License-Identifier: AGPL-3.0-only
// Added 2026-11-12 for the Gutenberg AI fork of Readest; see MODIFICATIONS.md.
//
// Read-along voices are built as people listen. A LibriVox recording is cleaned and aligned a
// few tracks at a time (migration 0391), and AI narration is published chapter by chapter as it
// is made (modified 2026-12-18: AI voices too). While a library voice plays this hook
//   * tells the catalog where the listener is (request_voice: the track and the two after it),
//     which queues a reader-priority job when they are not built yet,
//   * swaps newer builds into the voice in place (more tracks, or tracks cleaned again), and
//   * when playback reaches the end of what is built, shows "preparing" and carries on by itself
//     as soon as the next part is published.
import { RefObject, useEffect, useRef } from 'react';
import { useBookDataStore } from '@/store/bookDataStore';
import { useReaderStore } from '@/store/readerStore';
import { eventDispatcher } from '@/utils/event';
import {
  fetchWorkVoices,
  parseWorkId,
  requestEdition,
  requestVoice,
  toContentLanguage,
} from '@/services/gutenbergLibrary';
import { LibraryVoice, getChosenLibraryVoice } from '@/services/tts/libraryVoice';
import { isOffline, topUpVoiceDownload } from '@/services/tts/voiceOffline';
import type { TTSController } from '@/services/tts/TTSController';

/** Tracks asked for after the one being listened to. */
const AHEAD = 2;
/** How often a listener's place is reported while playing. */
const FOLLOW_MS = 15_000;
/**
 * Delay before the next "is it ready yet?" question of a listener who is waiting for a voice or its
 * next part: quick while a build is likely to finish soon (the first minute: the original
 * recording's tracks appear), then slower, so one waiting listener costs a few requests a minute
 * instead of dozens. `waited` is the time spent waiting so far, in ms.
 */
export const pollDelay = (waited: number): number =>
  waited < 60_000 ? 3_000 : waited < 180_000 ? 6_000 : 10_000;
/** Give up waiting after this long (the job may have failed or the queue is deep). */
const WAIT_GIVE_UP_MS = 10 * 60_000;
/** AI narration is published in growing parts (each about twice the last): wait longer. */
const AI_WAIT_GIVE_UP_MS = 30 * 60_000;

export const VOICE_WAIT_EVENT = 'voice-wait';
export const VOICE_PREPARING_EVENT = 'voice-preparing';

export type VoiceWait = {
  bookKey: string;
  /** The section playback could not enter because no voice track times it yet. */
  fromSection: number;
  /** 'end': playback ran out of the built tracks. 'jump': the listener started beyond them. */
  mode: 'end' | 'jump';
  /** 'end': the last sentence read aloud (a voice can grow inside the chapter it ran out in). */
  lastSentence?: string | null;
};

/** Track whose time span contains this share of the recording (0..1). */
export const trackAtShare = (seconds: number[], share: number): number => {
  const total = seconds.reduce((a, b) => a + b, 0);
  if (!total) return 0;
  let at = 0;
  for (let i = 0; i < seconds.length; i++) {
    at += seconds[i]!;
    if (at / total > share) return i;
  }
  return Math.max(seconds.length - 1, 0);
};

type Identity = { workId: number; lang: string };

/** The library sentence (gai-s… span) at the reader's place: the last one read aloud. */
const lastSentenceId = (view: unknown): string | null => {
  try {
    const range = (view as { lastLocation?: { range?: Range } }).lastLocation?.range;
    const node = range?.startContainer;
    const element = (node?.nodeType === 1 ? node : node?.parentElement) as Element | null;
    return element?.closest('[id^="gai-s"]')?.id ?? null;
  } catch {
    return null;
  }
};

export const identityOf = (bookKey: string): Identity | null => {
  const view = useReaderStore.getState().getView(bookKey);
  const metadata = view?.book?.metadata as
    | { identifier?: string; language?: string | string[] }
    | undefined;
  const workId = parseWorkId(metadata?.identifier);
  if (workId === null) return null;
  const book = useBookDataStore.getState().getBookData(bookKey)?.book;
  const lang = toContentLanguage(
    (Array.isArray(metadata?.language) ? metadata.language[0] : metadata?.language) ||
      book?.primaryLanguage,
  );
  return { workId, lang };
};

export const useVoiceOnDemand = (
  bookKey: string,
  controllerRef: RefObject<TTSController | null>,
) => {
  const waiting = useRef(false);

  // While a library voice sounds: report the place, take newer builds.
  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | undefined;
    let busy = false;
    /** The last answer was not 'ready': a build is on its way, so look for it. */
    let building = false;
    let identity: Identity | null = null;

    const follow = async () => {
      const controller = controllerRef.current;
      const voice = controller?.activeLibraryVoice;
      // Nothing to ask the catalog without a connection (a saved voice plays on its own).
      if (busy || isOffline() || !controller || !voice) return;
      if (voice.info.kind === 'ai') {
        // AI narration grows by itself (its job narrates the whole book): take each newer
        // publication in place while it is still being made.
        if (voice.complete) return;
        identity ??= identityOf(bookKey);
        if (!identity) return;
        busy = true;
        try {
          const listing = await fetchWorkVoices(identity.workId, identity.lang, true);
          const info = listing?.voices.find((v) => v.key === voice.info.key);
          if (info) await controller.refreshLibraryVoice(info);
        } catch (error) {
          console.warn('Voice on demand: could not follow the narration', error);
        } finally {
          busy = false;
        }
        return;
      }
      if (voice.info.kind !== 'human') return;
      const track = controller.currentLibraryTrack();
      if (track === null) return;
      identity ??= identityOf(bookKey);
      if (!identity) return;
      busy = true;
      try {
        const answer = await requestVoice(identity.workId, identity.lang, track, AHEAD);
        if (answer.status === 'unavailable') return;
        const wasBuilding = building;
        building = answer.status !== 'ready';
        // A build is queued or running, or just finished: look for what it published.
        if (building || wasBuilding) {
          const listing = await fetchWorkVoices(identity.workId, identity.lang, true);
          const info = listing?.voices.find((v) => v.key === voice.info.key);
          if (info && (await controller.refreshLibraryVoice(info))) {
            topUpVoiceDownload(identity.workId, identity.lang, info);
          }
        }
      } catch (error) {
        console.warn('Voice on demand: could not follow the listener', error);
      } finally {
        busy = false;
      }
    };

    const onState = (event: CustomEvent) => {
      const detail = event.detail as { bookKey?: string; state?: string };
      if (detail.bookKey !== bookKey) return;
      clearInterval(timer);
      timer = undefined;
      if (detail.state === 'playing') {
        // Soon after playback starts, then regularly.
        setTimeout(() => void follow(), 2000);
        timer = setInterval(() => void follow(), FOLLOW_MS);
      }
    };
    eventDispatcher.on('tts-playback-state', onState);
    return () => {
      clearInterval(timer);
      eventDispatcher.off('tts-playback-state', onState);
    };
  }, [bookKey, controllerRef]);

  // Playback ran out of built tracks, or started beyond them: wait for the next part.
  useEffect(() => {
    const onWait = async (event: CustomEvent) => {
      const detail = event.detail as VoiceWait;
      if (detail.bookKey !== bookKey || waiting.current) return;
      const identity = identityOf(bookKey);
      const view = useReaderStore.getState().getView(bookKey);
      if (!identity || !view?.book) return;
      waiting.current = true;
      // The voice the listener was playing: the chosen one, else the default recording, else
      // the AI narration.
      const chosen = getChosenLibraryVoice(identity.workId, identity.lang);
      const ai = chosen?.startsWith('ai-') ?? false;
      const announce = (preparing: boolean) =>
        eventDispatcher.dispatch(VOICE_PREPARING_EVENT, { bookKey, preparing, ai });
      announce(true);
      const began = Date.now();
      const giveUp = ai ? AI_WAIT_GIVE_UP_MS : WAIT_GIVE_UP_MS;
      let loaded: LibraryVoice | null = null;
      let narrationAsked = false;
      // Where playback ran out: AI narration publishes a chapter still being made with the
      // sentences narrated so far, so the rest of that chapter may follow before the next one.
      const heard = useReaderStore.getState().getProgress(bookKey)?.index ?? detail.fromSection;
      const lastSpoken = detail.lastSentence ?? lastSentenceId(view);
      try {
        while (Date.now() - began < giveUp) {
          const listing = await fetchWorkVoices(identity.workId, identity.lang, true);
          const voices = listing?.voices ?? [];
          const info =
            voices.find((v) => v.key === chosen) ??
            voices.find((v) => v.kind === 'human' && v.default) ??
            voices.find((v) => v.kind === 'ai') ??
            null;
          if (!info) break;
          let ready: boolean;
          if (info.kind === 'ai') {
            // AI narration: a listener who started beyond it asks its job to narrate from there
            // next (once). One who caught up waits: a redirect would restart the turn in
            // progress at the chapter it is already narrating.
            if (!narrationAsked && detail.mode === 'jump') {
              narrationAsked = true;
              await requestEdition(
                identity.workId,
                identity.lang,
                'readalong',
                detail.fromSection,
              ).catch(() => null);
            }
            // Lists only the chapters narrated so far: finished when no longer progressive.
            ready = !info.info?.progressive;
          } else {
            // Which track to ask for: the first not built when playback ran out; for a start
            // far ahead, the track at the same share of the book as the listener's section.
            const unbuilt = info.tracks.findIndex((t) => t.ready === false);
            let track = unbuilt >= 0 ? unbuilt : 0;
            if (detail.mode === 'jump') {
              const sizes = (view.book.sections ?? []).map((s) => s.size || 0);
              const all = sizes.reduce((a, b) => a + b, 0);
              const before = sizes.slice(0, detail.fromSection).reduce((a, b) => a + b, 0);
              track = trackAtShare(
                info.tracks.map((t) => t.seconds),
                all ? before / all : 0,
              );
            }
            const answer = await requestVoice(identity.workId, identity.lang, track, AHEAD);
            ready = answer.status === 'ready';
          }
          // The sync map is fetched once per published build, not on every look.
          if (!loaded || loaded.info.sync_url !== info.sync_url) loaded = new LibraryVoice(info);
          const voice = loaded;
          await voice.load().catch(() => undefined);
          if (voice.loaded) {
            // The chapter that ran out has grown: carry on at its first new sentence.
            if (detail.mode === 'end' && info.kind === 'ai' && lastSpoken) {
              // The section the last sentence belongs to (usually the one being heard).
              const count = view.book.sections?.length ?? 0;
              let index = heard;
              if (!voice.sentenceIds(view.book, index).includes(lastSpoken)) {
                for (let i = 0; i < count; i++) {
                  if (voice.sentenceIds(view.book, i).includes(lastSpoken)) index = i;
                }
              }
              const ids = voice.sentenceIds(view.book, index);
              const at = ids.indexOf(lastSpoken);
              const section = view.book.sections?.[index];
              if (at >= 0 && at < ids.length - 1 && section?.id) {
                announce(false);
                waiting.current = false;
                await view.goTo(`${section.id}#${ids[at + 1]}`);
                setTimeout(() => eventDispatcher.dispatch('tts-speak', { bookKey }), 600);
                return;
              }
            }
            const forward = voice.findSection(view.book, detail.fromSection, 1);
            // 'end': carry on at the next timed section. 'jump': at the listener's own section
            // when it is timed; once the tracks asked for are built, at the nearest timed one.
            const target =
              detail.mode === 'end'
                ? forward
                : forward === detail.fromSection || ready
                  ? forward >= 0
                    ? forward
                    : voice.findSection(view.book, detail.fromSection, -1)
                  : -1;
            if (target >= 0) {
              announce(false);
              waiting.current = false;
              await view.goTo(target);
              setTimeout(() => eventDispatcher.dispatch('tts-speak', { bookKey }), 600);
              return;
            }
          }
          await new Promise((resolve) => setTimeout(resolve, pollDelay(Date.now() - began)));
        }
      } catch (error) {
        console.warn('Voice on demand: waiting for the next part failed', error);
      }
      announce(false);
      waiting.current = false;
      eventDispatcher.dispatch('toast', {
        message: 'The next part is not ready yet. Try again in a moment.',
        type: 'info',
        timeout: 5000,
      });
    };
    eventDispatcher.on(VOICE_WAIT_EVENT, onWait);
    return () => eventDispatcher.off(VOICE_WAIT_EVENT, onWait);
  }, [bookKey]);
};
