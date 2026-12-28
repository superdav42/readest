// SPDX-License-Identifier: AGPL-3.0-only
// Added 2026-10-25 for the Gutenberg AI fork of Readest; see MODIFICATIONS.md.
// Switching language while reading a library book opens the same work in the
// new language at the same chapter, or requests that edition when it does not
// exist yet. Chapter order is stable across editions (translations keep the
// spine), so the section index carries the position across.
import { useEffect, useRef } from 'react';
import { useEnv } from '@/context/EnvContext';
import { useTranslation } from '@/hooks/useTranslation';
import { useLibraryStore } from '@/store/libraryStore';
import { useReaderStore } from '@/store/readerStore';
import {
  CONTENT_LANGUAGE_EVENT,
  EDITION_LANGUAGE_EVENT,
  fetchWork,
  parseWorkId,
  requestEdition,
  toContentLanguage,
} from '@/services/gutenbergLibrary';
import { preferTextEdition } from '@/services/openCatalogBook';
import { eventDispatcher } from '@/utils/event';
import { reloadReaderWith } from '@/utils/nav';

const PENDING_KEY = 'gai:pendingSection';

type BookMetadata = { identifier?: string; language?: string | string[] };

export const useEditionSwitch = (bookKey: string) => {
  const _ = useTranslation();
  const { envConfig } = useEnv();
  const { getView, getProgress } = useReaderStore();
  /** This book's latest language switch: an earlier one still loading gives way to it. */
  const switchSeq = useRef(0);

  // Land on the chapter the reader was at before switching editions.
  useEffect(() => {
    const raw = sessionStorage.getItem(PENDING_KEY);
    if (!raw) return;
    const pending = JSON.parse(raw) as { hash: string; index: number };
    if (pending.hash !== bookKey.split('-')[0]) return;
    let tries = 0;
    const timer = setInterval(() => {
      const view = getView(bookKey);
      if (view?.book || ++tries > 40) {
        clearInterval(timer);
        sessionStorage.removeItem(PENDING_KEY);
        if (view) void view.goTo(pending.index);
      }
    }, 250);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookKey]);

  useEffect(() => {
    const onLanguage = async (event: CustomEvent) => {
      const lang = (event.detail as { lang: string }).lang;
      const seq = ++switchSeq.current;
      const view = getView(bookKey);
      const metadata = view?.book?.metadata as BookMetadata | undefined;
      const workId = parseWorkId(metadata?.identifier);
      if (!view || workId === null) return;
      const bookLang = toContentLanguage(
        Array.isArray(metadata?.language) ? metadata?.language[0] : metadata?.language,
      );
      try {
        const work = await fetchWork(workId, lang);
        if (seq !== switchSeq.current) return; // another language was chosen meanwhile
        if (!work.best) {
          const noDerivatives =
            work.source?.no_derivatives === true || work.translation_available === false;
          const requested = noDerivatives
            ? null
            : await requestEdition(workId, lang, 'translation');
          eventDispatcher.dispatch('toast', {
            message:
              noDerivatives ||
              (requested?.status === 'unsupported' && requested.reason === 'licence')
                ? _("This book's licence does not allow translations.")
                : _('This book is not available in your language yet. It has been requested.'),
            type: 'info',
            timeout: 6000,
          });
          return;
        }
        if (work.best.lang === bookLang) return;
        eventDispatcher.dispatch('toast', {
          message: _('Opening {{title}}…', { title: work.title }),
          type: 'info',
        });
        const appService = await envConfig.getAppService();
        // The text, not a read-along edition with every audio clip inside (hundreds of MB):
        // listening streams the book's voice instead.
        const edition = await preferTextEdition(appService, {
          work_id: work.text_work_id ?? workId,
          lang: work.best.lang,
          url: work.best.url,
          hash: work.best.hash,
          kind: work.best.kind,
        });
        if (seq !== switchSeq.current) return;
        const { library, setLibrary } = useLibraryStore.getState();
        const book = await appService.importBook(edition.url, library);
        if (!book || seq !== switchSeq.current) return;
        setLibrary([...library]);
        await appService.saveLibraryBooks(library);
        const index = getProgress(bookKey)?.index ?? 0;
        sessionStorage.setItem(PENDING_KEY, JSON.stringify({ hash: book.hash, index }));
        // The reader initialises its book from the URL once: a full page load swaps it.
        reloadReaderWith(book.hash);
      } catch (error) {
        console.error('Edition switch failed', error);
      }
    };
    // The interface language chosen again: only when this is the one open book, since a switch
    // reloads the reader with this book alone.
    const onEditionLanguage = (event: CustomEvent) => {
      if (useReaderStore.getState().bookKeys.length === 1) void onLanguage(event);
    };
    eventDispatcher.on(CONTENT_LANGUAGE_EVENT, onLanguage);
    eventDispatcher.on(EDITION_LANGUAGE_EVENT, onEditionLanguage);
    return () => {
      eventDispatcher.off(CONTENT_LANGUAGE_EVENT, onLanguage);
      eventDispatcher.off(EDITION_LANGUAGE_EVENT, onEditionLanguage);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookKey]);
};
