// SPDX-License-Identifier: AGPL-3.0-only
// Added 2026-12-18 for the Gutenberg AI fork of Readest; see MODIFICATIONS.md.
// (Moved out of VoiceBanner so useVoiceOnDemand can resume a growing voice at a sentence.)
import { useReaderStore } from '@/store/readerStore';
import { eventDispatcher } from '@/utils/event';

/**
 * Start reading aloud at a sentence. A bare tts-speak starts at the first passage of the page
 * shown, which is up to a page (minutes of audio) before the sentence the listener had reached;
 * the sentence's own range starts exactly there. Waits for the section to render, falls back to
 * the page start when the sentence cannot be found.
 */
export const speakFromSentence = async (
  bookKey: string,
  sectionIndex: number,
  sentenceId: string | undefined,
) => {
  let range: Range | null = null;
  if (sentenceId && sectionIndex >= 0) {
    for (let tries = 0; tries < 20 && !range; tries++) {
      const view = useReaderStore.getState().getView(bookKey);
      const doc = view?.renderer
        ?.getContents?.()
        .find((content: { index?: number }) => content.index === sectionIndex)?.doc;
      const element = doc?.getElementById(sentenceId);
      if (doc && element) {
        range = doc.createRange();
        range.selectNodeContents(element);
      } else {
        await new Promise((resolve) => setTimeout(resolve, 150));
      }
    }
  }
  eventDispatcher.dispatch(
    'tts-speak',
    range ? { bookKey, range, index: sectionIndex } : { bookKey },
  );
};
