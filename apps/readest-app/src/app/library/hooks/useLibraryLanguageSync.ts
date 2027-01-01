// SPDX-License-Identifier: AGPL-3.0-only
// Added 2026-10-25 for the Gutenberg AI fork of Readest; see MODIFICATIONS.md.
// Keep the library in the reader's language: for every work on the shelf that
// has an edition in the current language, add that edition (the bookshelf then
// shows it instead of the other-language copy). Runs once the library has
// loaded and again whenever the reader switches language.
import { useEffect, useRef } from 'react';
import { useEnv } from '@/context/EnvContext';
import { useTranslation } from '@/hooks/useTranslation';
import { useLibraryStore } from '@/store/libraryStore';
import {
  CONTENT_LANGUAGE_EVENT,
  fetchWork,
  getCatalogBase,
  getContentLanguage,
  getWorkGroupsRevision,
  hasBookInLanguage,
  worksMissingLanguage,
} from '@/services/gutenbergLibrary';
import { eventDispatcher } from '@/utils/event';

export const useLibraryLanguageSync = () => {
  const _ = useTranslation();
  const { envConfig } = useEnv();
  const libraryLoaded = useLibraryStore((state) => state.libraryLoaded);
  const syncedOnLoad = useRef(false);

  const sync = async (lang: string) => {
    if (!getCatalogBase()) return;
    const { library } = useLibraryStore.getState();
    const missing = worksMissingLanguage(library, lang);
    if (!missing.length) return;
    const appService = await envConfig.getAppService();
    const groupsBefore = getWorkGroupsRevision();
    let added = 0;
    for (const workId of missing) {
      try {
        const work = await fetchWork(workId, lang);
        if (!work.best || work.best.lang !== lang) continue;
        const current = useLibraryStore.getState().library;
        // The answer names the other versions of this book (a work group). One of them may
        // already be here in this language: adding the group's own edition beside it put a
        // second copy of the book on the shelf at every language change.
        if (hasBookInLanguage(current, workId, lang)) continue;
        if (await appService.importBook(work.best.url, current)) added++;
      } catch (error) {
        console.warn('Library edition fetch failed', workId, error);
      }
    }
    const current = useLibraryStore.getState().library;
    // The lookups can also teach the device that two books already on the shelf are one
    // (a shelf that got its second copy before groups were remembered). Nothing is added
    // then, but the shelf on screen was drawn from the old groups: redraw it.
    if (added || getWorkGroupsRevision() !== groupsBefore) {
      useLibraryStore.getState().setLibrary([...current]);
    }
    if (added) {
      await appService.saveLibraryBooks(current);
      eventDispatcher.dispatch('toast', {
        message: _('Added {{count}} books in your language', { count: added }),
        type: 'info',
      });
    }
  };

  useEffect(() => {
    if (!libraryLoaded || syncedOnLoad.current) return;
    syncedOnLoad.current = true;
    void sync(getContentLanguage());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [libraryLoaded]);

  useEffect(() => {
    const onLanguage = (event: CustomEvent) => sync((event.detail as { lang: string }).lang);
    eventDispatcher.on(CONTENT_LANGUAGE_EVENT, onLanguage);
    return () => eventDispatcher.off(CONTENT_LANGUAGE_EVENT, onLanguage);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
};
