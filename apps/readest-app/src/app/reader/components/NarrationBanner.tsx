// SPDX-License-Identifier: AGPL-3.0-only
// Added 2026-11-01, modified 2026-11-14 for the Gutenberg AI fork of Readest; see
// MODIFICATIONS.md.
//
// Narration that is still being made. After Speak asks for narration (useTTSControl), the
// library narrates from the reader's chapter and publishes it chapter by chapter as an AI voice
// (streamed tracks plus a sync map). This banner says how far along the narration is and, once
// the first chapter is published, opens the voice's text edition at the same place and starts
// streaming; useVoiceOnDemand follows the rest. (Modified 2026-12-18: read-along editions, with
// the audio inside one large file, are no longer opened; the switch into one below remains
// only for narrations published that way.)
'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { PiHeadphones, PiX } from 'react-icons/pi';
import { useEnv } from '@/context/EnvContext';
import { useTranslation } from '@/hooks/useTranslation';
import { useBookDataStore } from '@/store/bookDataStore';
import { useLibraryStore } from '@/store/libraryStore';
import { useReaderStore } from '@/store/readerStore';
import { markBookDeleted } from '@/utils/book';
import { eventDispatcher } from '@/utils/event';
import { reloadReaderWith } from '@/utils/nav';
import { isTauriAppPlatform } from '@/services/environment';
import {
  findNarratedSection,
  hasMediaOverlays,
} from '@/services/tts/mediaOverlay/narratedSections';
import {
  fetchWork,
  fetchWorkVoices,
  forgetRequestedBook,
  parseWorkId,
  toContentLanguage,
  type LibraryWork,
} from '@/services/gutenbergLibrary';
import { openCatalogBook } from '@/services/openCatalogBook';
import { setChosenLibraryVoice } from '@/services/tts/libraryVoice';
import { formatEta } from './TranslationPreviewBanner';
import { VOICE_PREPARING_EVENT } from '../hooks/useVoiceOnDemand';

/** Set by Speak when it asks for narration: { workId, lang, autoplay }. */
export const NARRATION_WANTED_KEY = 'gai:narrationWanted';
/** Where to land in a newer narration edition: { hash, index, anchor, autoplay }. */
const LANDING_KEY = 'gai:narrationLanding';
export const NARRATION_REQUESTED_EVENT = 'narration-requested';

const FAST_POLL_MS = 1500;
/** While a listener follows a growing narration: a part that runs out is followed quickly. */
const LISTEN_POLL_MS = 4000;
const SLOW_POLL_MS = 20_000;

type Wanted = {
  workId: number;
  lang: string;
  autoplay: boolean;
  since: number;
  /** Speak found no narration from this section on yet: waiting for it to be narrated. */
  atSection?: number;
};
type Landing = {
  hash: string;
  index: number;
  anchor?: string;
  autoplay: boolean;
  /** The partial narration edition this one replaces: removed from the device after landing. */
  replaces?: string;
};

const readWanted = (): Wanted | null => {
  try {
    return JSON.parse(sessionStorage.getItem(NARRATION_WANTED_KEY) || 'null') as Wanted | null;
  } catch {
    return null;
  }
};

const NarrationBanner: React.FC<{ bookKey: string }> = ({ bookKey }) => {
  const _ = useTranslation();
  const { appService, envConfig } = useEnv();
  const bookData = useBookDataStore((s) => s.getBookData(bookKey));
  const getView = useReaderStore((s) => s.getView);
  const getProgress = useReaderStore((s) => s.getProgress);
  const [work, setWork] = useState<LibraryWork | null>(null);
  const [wanted, setWanted] = useState<Wanted | null>(readWanted);
  const [switching, setSwitching] = useState(false);
  /** Autoplay was refused (a fresh page load in a browser): the listener has to tap. */
  const [needsTap, setNeedsTap] = useState(false);
  /** Audio is playing (or was, and is paused) in this reader: the listener follows progress. */
  const [listening, setListening] = useState(false);
  /** Audio plays now (or is paused): the "Ready to listen" offer stays hidden meanwhile. */
  const [audioOn, setAudioOn] = useState(false);
  /** A streamed voice waits for its next part, or is about to start after a switch. */
  const [voiceWaiting, setVoiceWaiting] = useState(false);
  /** Closed with ×: hidden for this book until the page is reloaded. */
  const [dismissed, setDismissed] = useState(false);
  /** Speak is waiting for the book's background download (a big book opened by streaming). */
  const [preparing, setPreparing] = useState(false);
  const preparingRef = useRef(false);
  /** A switch asked for playback to start on its own (it may still be waiting for the download). */
  const autoplayWaiting = useRef(false);
  /** Last playback state: 'playing', 'paused' (by the listener) or 'stopped' (ended). */
  const playback = useRef<string | null>(null);
  /** Whether audio has actually played for this book on this page (autoplay can be refused). */
  const played = useRef(false);
  const switchedTo = useRef<string | null>(null);
  /** A streamed voice is being opened (listenWithVoice): later polls wait for it. */
  const voiceOpening = useRef(false);

  const book = bookData?.book;
  const metadata = bookData?.bookDoc?.metadata as
    | { identifier?: string; language?: string | string[] }
    | undefined;
  const workId = parseWorkId(metadata?.identifier);
  const lang = toContentLanguage(
    (Array.isArray(metadata?.language) ? metadata?.language[0] : metadata?.language) ||
      book?.primaryLanguage,
  );
  const narrated = hasMediaOverlays(bookData?.bookDoc);
  const isWanted = !!wanted && wanted.workId === workId && wanted.lang === lang;
  const job = work?.jobs.find((j) => j.kind === 'readalong');
  // Shown while narration is wanted or still being made for this book.
  // Shown to someone who asked for narration (waiting for it, or following it as it grows) or is
  // listening; a reader who only opened a book whose narration is being made doesn't see it.
  const active = workId !== null && !dismissed && (isWanted || (narrated && !!job && listening));
  // Followed (polled) whenever it may still grow: a narrated book is checked until the server
  // reports no narration job, which also covers a reload into a newer edition.
  const following = workId !== null && (isWanted || narrated);

  // A library book: once it is open, check once whether it has a streamed voice (a recording or
  // AI narration) and offer it. Nothing is downloaded until the listener taps; then it streams,
  // on this text when it is the voices' own, else after opening the voices' text.
  // (Modified 2026-12-18: offered for any voice, no longer for read-along editions.)
  const loaded = !!bookData?.bookDoc;
  const [offer, setOffer] = useState(false);
  const bookHash = book?.hash;
  useEffect(() => {
    setOffer(false);
    if (workId === null || !bookHash || !loaded || narrated || isWanted || dismissed) return;
    // Opened to listen (a switch that lands here and starts playing): nothing to offer.
    if (sessionStorage.getItem(LANDING_KEY)?.includes(bookHash)) return;
    let cancelled = false;
    fetchWorkVoices(workId, lang)
      .then((listing) => {
        if (cancelled || !listing?.voices.length || !listing.text?.hash) return;
        setOffer(true);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [workId, lang, bookHash, loaded, narrated, isWanted, dismissed]);

  const listenNow = async () => {
    if (workId === null) return;
    setOffer(false);
    // Stream it: the book's voice (recording or AI narration) on its text edition.
    if (await listenWithVoice()) return;
    const wish: Wanted = { workId, lang, autoplay: true, since: Date.now() };
    sessionStorage.setItem(NARRATION_WANTED_KEY, JSON.stringify(wish));
    setWanted(wish);
  };

  // Land at the sentence the listener was at, and keep playing, after a switch.
  useEffect(() => {
    if (!book) return;
    let landing: Landing | null = null;
    try {
      landing = JSON.parse(sessionStorage.getItem(LANDING_KEY) || 'null') as Landing | null;
    } catch {
      landing = null;
    }
    if (!landing || landing.hash !== book.hash) return;
    let tries = 0;
    const timer = setInterval(async () => {
      const view = getView(bookKey);
      // Big illustrated books take a while to open on a phone: wait up to a minute.
      // Ready when the view is initialised and has a reading position (what speech needs; the
      // same readiness Readest's own autoplay waits for in useBooksManager).
      const state = useReaderStore.getState().viewStates[bookKey];
      const ready = !!view?.book && !!state?.inited && !!getProgress(bookKey);
      if (!ready && ++tries < 240) return;
      clearInterval(timer);
      sessionStorage.removeItem(LANDING_KEY);
      if (!view) return;
      const section = view.book.sections?.[landing!.index];
      try {
        await view.goTo(
          landing!.anchor && section?.id ? `${section.id}#${landing!.anchor}` : landing!.index,
        );
      } catch {
        await view.goTo(landing!.index);
      }
      if (landing!.autoplay) {
        // Waiting at a chapter the narration hadn't reached: stay there (speaking it again
        // either plays or asks again). Otherwise, on a page without narration (a cover or
        // contents page), show the first narrated section, where playback starts.
        const waiting = readWanted()?.atSection != null;
        if (waiting && !section?.mediaOverlay?.href) {
          // This edition doesn't narrate the listener's chapter yet (it may have narrated a
          // later one first): keep waiting here rather than start further on.
          if (landing!.replaces) void removeSuperseded(landing!.replaces);
          return;
        }
        if (!waiting && !section?.mediaOverlay?.href) {
          const narratedIndex = findNarratedSection(view.book, landing!.index, 1);
          if (narratedIndex >= 0) await view.goTo(narratedIndex);
        }
        autoplayWaiting.current = true;
        setTimeout(() => eventDispatcher.dispatch('tts-speak', { bookKey }), 600);
        setTimeout(
          () =>
            !played.current &&
            !preparingRef.current &&
            readWanted()?.atSection == null &&
            setNeedsTap(true),
          5000,
        );
      }
      if (landing!.replaces) void removeSuperseded(landing!.replaces);
    }, 250);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [book, bookKey, getView, getProgress]);

  /**
   * A growing narration is published as a series of editions; each one opened is a new file
   * (on Android a full download). Once the reader is in the newer one, the older partial copy
   * is removed from the device so the library keeps one copy of the book.
   */
  const removeSuperseded = async (hash: string) => {
    if (!appService || hash === book?.hash) return;
    const old = useLibraryStore.getState().library.find((b) => b.hash === hash && !b.deletedAt);
    if (!old) return;
    try {
      await appService.deleteBook(old, 'local');
      markBookDeleted(old, Date.now(), false);
      await useLibraryStore.getState().updateBook(envConfig, old);
    } catch (error) {
      console.warn('Narration: could not remove the older edition', error);
    }
  };

  useEffect(() => {
    const onRequested = () => setWanted(readWanted());
    const onPlayback = (event: CustomEvent) => {
      const detail = event.detail as { bookKey?: string; state?: string };
      if (detail.bookKey && detail.bookKey !== bookKey) return;
      playback.current = detail.state ?? null;
      // A chapter change can report a brief stop: the offer returns only if it lasts.
      if (detail.state === 'stopped') {
        setTimeout(() => playback.current === 'stopped' && setAudioOn(false), 2500);
      }
      if (detail.state === 'playing') {
        played.current = true;
        setAudioOn(true);
        setListening(true);
        setNeedsTap(false);
        // Narration reached the chapter the listener was waiting at.
        const current = readWanted();
        if (current?.atSection != null) {
          const { atSection: _reached, ...rest } = current;
          sessionStorage.setItem(NARRATION_WANTED_KEY, JSON.stringify(rest));
          setWanted(rest);
        }
      }
    };
    const onPreparing = (event: CustomEvent) => {
      const detail = event.detail as { bookKey?: string; preparing?: boolean };
      if (detail.bookKey && detail.bookKey !== bookKey) return;
      preparingRef.current = !!detail.preparing;
      setPreparing(!!detail.preparing);
      // Playback was meant to start by itself; if the wait is over and it still hasn't
      // (autoplay refused after the wait), offer the tap.
      if (!detail.preparing && autoplayWaiting.current) {
        autoplayWaiting.current = false;
        setTimeout(() => !played.current && setNeedsTap(true), 4000);
      }
    };
    // A voice waiting for its next part (useVoiceOnDemand) is listening too: no offer meanwhile.
    const onVoicePreparing = (event: CustomEvent) => {
      const detail = event.detail as { bookKey?: string; preparing?: boolean };
      if (detail.bookKey === bookKey) setVoiceWaiting(!!detail.preparing);
    };
    eventDispatcher.on(NARRATION_REQUESTED_EVENT, onRequested);
    eventDispatcher.on('tts-playback-state', onPlayback);
    eventDispatcher.on('narration-preparing', onPreparing);
    eventDispatcher.on(VOICE_PREPARING_EVENT, onVoicePreparing);
    return () => {
      eventDispatcher.off(NARRATION_REQUESTED_EVENT, onRequested);
      eventDispatcher.off('tts-playback-state', onPlayback);
      eventDispatcher.off('narration-preparing', onPreparing);
      eventDispatcher.off(VOICE_PREPARING_EVENT, onVoicePreparing);
    };
  }, [bookKey]);

  /** Where the reader is: section index and the narrated sentence (span id) there, if any. */
  const currentPlace = useCallback((): { index: number; anchor?: string } => {
    const view = getView(bookKey);
    const index = getProgress(bookKey)?.index ?? 0;
    try {
      const range = (view as unknown as { lastLocation?: { range?: Range } })?.lastLocation?.range;
      const node = range?.startContainer;
      const element = (node?.nodeType === 1 ? node : node?.parentElement) as Element | null;
      const span =
        element?.closest('[id^="gai-s"]') ?? element?.ownerDocument?.querySelector('[id^="gai-s"]');
      return { index, anchor: span?.id || undefined };
    } catch {
      return { index };
    }
  }, [bookKey, getProgress, getView]);

  const switchTo = useCallback(
    async (
      latest: LibraryWork,
      autoplay: boolean,
      /** Where to land; the reader's own place unless playback ran out of narration. */
      landAt?: { index: number; anchor?: string },
    ) => {
      if (!appService || !latest.best || workId === null || switching) return;
      const hash = latest.best.hash;
      if (!hash || switchedTo.current === hash) return;
      switchedTo.current = hash;
      setSwitching(true);
      try {
        const opened = await openCatalogBook(appService, {
          work_id: workId,
          kind: 'readalong',
          lang: latest.best.lang,
          url: latest.best.url,
          hash,
        });
        const place = landAt ?? currentPlace();
        sessionStorage.setItem(
          LANDING_KEY,
          JSON.stringify({
            hash: opened.hash,
            ...place,
            autoplay,
            // Only a partial narration edition is replaced; the plain book the listener
            // started from stays in the library.
            replaces: narrated && book ? book.hash : undefined,
          } satisfies Landing),
        );
        if (isTauriAppPlatform()) {
          // Apps: a full load (the native narration player needs no user gesture).
          reloadReaderWith(opened.hash);
        } else {
          // Web: swap the book in place. A new page load would lose the listener's tap, and
          // browsers (Firefox by default) then refuse to start audio on their own.
          eventDispatcher.dispatch('open-book-in-reader', { bookHash: opened.hash });
        }
      } catch (error) {
        console.warn('Narration: could not open the newer edition', error);
        switchedTo.current = null;
      } finally {
        setSwitching(false);
      }
    },
    [appService, workId, switching, currentPlace, narrated, book],
  );

  /**
   * Listen by streaming: open the voices' text edition at the reader's chapter (or `landIndex`)
   * with `key` (default: the book's default voice) and start playing. Read-along editions, with
   * every clip inside one file of up to hundreds of MB, are not downloaded for this (retired
   * 2026-12-18). False when the book has no such voice.
   */
  const listenWithVoice = async (key?: string, landIndex?: number): Promise<boolean> => {
    // One at a time: polls keep running while a large text is imported.
    if (!appService || workId === null || voiceOpening.current) return false;
    voiceOpening.current = true;
    try {
      return await openVoice(key, landIndex);
    } finally {
      voiceOpening.current = false;
    }
  };

  const openVoice = async (key?: string, landIndex?: number): Promise<boolean> => {
    if (!appService || workId === null) return false;
    const listing = await fetchWorkVoices(workId, lang, true).catch(() => null);
    const voices = listing?.voices ?? [];
    const voice = key
      ? voices.find((v) => v.key === key)
      : (voices.find((v) => v.default) ?? voices[0]);
    if (!listing?.text?.url || !voice) return false;
    if (listing.text.hash === book?.hash) {
      // This is the voices' text already: play here.
      setChosenLibraryVoice(listing.work_id, listing.lang, voice.key);
      if (landIndex != null) await getView(bookKey)?.goTo(landIndex);
      setTimeout(() => eventDispatcher.dispatch('tts-speak', { bookKey }), 300);
      return true;
    }
    setSwitching(true);
    try {
      const opened = await openCatalogBook(appService, {
        work_id: listing.work_id,
        kind: 'readalong',
        lang: listing.lang,
        url: listing.text.url,
        hash: listing.text.hash,
      });
      setChosenLibraryVoice(listing.work_id, listing.lang, voice.key);
      const index = landIndex ?? currentPlace().index;
      sessionStorage.setItem(
        LANDING_KEY,
        JSON.stringify({ hash: opened.hash, index, autoplay: true } satisfies Landing),
      );
      if (isTauriAppPlatform()) reloadReaderWith(opened.hash);
      else eventDispatcher.dispatch('open-book-in-reader', { bookHash: opened.hash });
      return true;
    } catch (error) {
      console.warn('Narration: could not open the voice', error);
      return false;
    } finally {
      setSwitching(false);
    }
  };

  // Follow the narration while it is being made.
  useEffect(() => {
    if (workId === null || !book || !following) return;
    let cancelled = false;
    let timer: ReturnType<typeof setInterval> | undefined;
    const poll = async () => {
      const latest = await fetchWork(workId, lang).catch(() => null);
      if (cancelled || !latest) return;
      setWork(latest);
      // Narration asked for in this book: once its AI voice has a narrated chapter, stream it
      // (from the chapter the listener asked at). The voice follows the rest as it is made.
      if (isWanted && !narrated && !switching) {
        const listing = await fetchWorkVoices(workId, lang, true).catch(() => null);
        const ai = listing?.voices.find((v) => v.kind === 'ai');
        if (cancelled) return;
        if (ai && ai.tracks.some((t) => t.ready !== false)) {
          const wish = readWanted();
          if (await listenWithVoice(ai.key, wish?.atSection)) {
            sessionStorage.removeItem(NARRATION_WANTED_KEY);
            setWanted(null);
            clearInterval(timer);
          }
          return;
        }
      }
      const best = latest.best;
      const newer = best?.kind === 'readalong' && !!best.hash && best.hash !== book.hash;
      const jobActive = latest.jobs.some((j) => j.kind === 'readalong');
      if (!jobActive && best?.kind === 'readalong' && !newer) {
        // The whole book is narrated and open: nothing more to follow.
        forgetRequestedBook(workId, lang, 'readalong');
        sessionStorage.removeItem(NARRATION_WANTED_KEY);
        clearInterval(timer);
        return;
      }
      if (!newer) return;
      const latestWish = readWanted();
      // A new request waits for the streamed voice above; it never opens a read-along edition.
      if (isWanted && !narrated) return;
      if (isWanted && latestWish?.atSection != null) {
        // The first narration exists, or a newer one may reach the chapter the listener is
        // waiting at: open it here and start listening. The wish stays in session storage,
        // so each later part also carries on playing when one runs out.
        await switchTo(latest, wanted!.autoplay);
        return;
      }
      // Playback ran out at the end of the narrated part: open the larger edition there and
      // carry on playing. Nothing else switches editions (on a phone each switch is a full
      // download and reload, which would interrupt someone reading); a listener in an older
      // edition simply moves on when they reach its end.
      const view = getView(bookKey);
      const index = getProgress(bookKey)?.index ?? 0;
      const ranOut =
        // Only after audio has really played here: a refused autoplay also ends as
        // 'stopped', and switching then would reload in a loop without a sound.
        played.current &&
        playback.current === 'stopped' &&
        !!view?.book &&
        narrated &&
        findNarratedSection(view.book, index + 1, 1) === -1;
      // Carry on with the chapter after the one that just finished. Landing at the reader's
      // own place instead put it back at the first narrated sentence of the chapter it had
      // just heard, so the listener got that chapter again rather than the next one. A
      // listener who heard the last chapter has finished the book: nothing to continue.
      if (ranOut && index + 1 < (view?.book.sections?.length ?? 0)) {
        await switchTo(latest, true, { index: index + 1 });
      }
    };
    void poll();
    timer = setInterval(
      poll,
      !narrated || readWanted()?.atSection != null
        ? FAST_POLL_MS
        : isWanted
          ? LISTEN_POLL_MS
          : SLOW_POLL_MS,
    );
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workId, lang, book?.hash, following, narrated, isWanted]);

  const waitingForDownload = preparing && !dismissed;
  // Not while audio already plays (a read-along voice of this text): it would offer what runs.
  if (offer && !audioOn && !voiceWaiting && !active && !waitingForDownload) {
    return (
      <div
        className='pointer-events-none absolute inset-x-0 z-20 flex justify-center px-3'
        style={{ top: 'calc(env(safe-area-inset-top, 0px) + 3.25rem)' }}
      >
        <div className='bg-base-200/95 text-base-content pointer-events-auto flex items-center gap-1 rounded-full py-1 pe-1 ps-1 text-sm shadow-md'>
          <button
            type='button'
            onClick={listenNow}
            className='bg-primary text-primary-content flex items-center gap-2 rounded-full px-4 py-1.5'
          >
            <PiHeadphones className='h-4 w-4' />
            <span>{_('Ready to listen')}</span>
          </button>
          <button
            type='button'
            onClick={() => setDismissed(true)}
            aria-label={_('Close')}
            title={_('Close')}
            className='btn btn-ghost btn-circle btn-xs shrink-0'
          >
            <PiX className='h-3.5 w-3.5' />
          </button>
        </div>
      </div>
    );
  }
  if (!active && !waitingForDownload) return null;
  const percent = Math.max(1, Number((job?.progress ?? '').match(/(\d+)%/)?.[1] ?? 0));
  const message = waitingForDownload
    ? _('Preparing narration… it starts in a few seconds')
    : switching
      ? _('Opening the narration…')
      : !narrated
        ? job?.status === 'queued' || job?.status === 'blocked'
          ? _('Narration starts in a moment (#{{position}} in line)…', {
              position: job.position ?? 1,
            })
          : _('Preparing narration… it starts in a few seconds')
        : wanted?.atSection != null && isWanted
          ? _("Narration hasn't reached this chapter yet. It will start here shortly.")
          : job
            ? _('Narration in progress: {{percent}}% of the book narrated', { percent })
            : null;
  if (needsTap && narrated && !waitingForDownload) {
    return (
      <div
        className='pointer-events-none absolute inset-x-0 z-20 flex justify-center px-3'
        style={{ top: 'calc(env(safe-area-inset-top, 0px) + 3.25rem)' }}
      >
        <button
          type='button'
          onClick={() => {
            setNeedsTap(false);
            eventDispatcher.dispatch('tts-speak', { bookKey });
          }}
          className='bg-primary text-primary-content pointer-events-auto flex items-center gap-2 rounded-full px-4 py-2 text-sm shadow-md'
        >
          <PiHeadphones className='h-4 w-4' />
          <span>{_('Ready to listen')}</span>
        </button>
      </div>
    );
  }
  if (!message) return null;

  return (
    <div
      className='pointer-events-none absolute inset-x-0 z-20 flex justify-center px-3'
      style={{ top: 'calc(env(safe-area-inset-top, 0px) + 3.25rem)' }}
    >
      <div
        role='status'
        aria-live='polite'
        className='bg-base-200/95 text-base-content pointer-events-auto flex max-w-[min(28rem,100%)] items-center gap-2 rounded-full py-1 pe-1 ps-3 text-xs shadow-md'
      >
        <PiHeadphones
          className={narrated ? 'h-4 w-4 shrink-0' : 'h-4 w-4 shrink-0 animate-pulse'}
        />
        <span className='min-w-0 truncate'>{message}</span>
        {narrated && job?.estimate?.eta_seconds ? (
          <span className='hidden shrink-0 opacity-60 sm:inline'>
            · {formatEta(job.estimate.eta_seconds, _)}
          </span>
        ) : null}
        <button
          type='button'
          onClick={() => setDismissed(true)}
          aria-label={_('Close')}
          title={_('Close')}
          className='btn btn-ghost btn-circle btn-xs shrink-0'
        >
          <PiX className='h-3.5 w-3.5' />
        </button>
      </div>
    </div>
  );
};

export default NarrationBanner;
