// SPDX-License-Identifier: AGPL-3.0-only
// Added 2026-11-23 for the Gutenberg AI fork of Readest; see MODIFICATIONS.md.
//
// Book page: every way to listen to a book (each LibriVox recording and the AI narration, with
// a Sample and a Play button) and Read now. `?work=<id>&lang=<code>`.
'use client';

import clsx from 'clsx';
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';

import { useEnv } from '@/context/EnvContext';
import { useAppRouter } from '@/hooks/useAppRouter';
import { useKeyDownActions } from '@/hooks/useKeyDownActions';
import { useLibrary } from '@/hooks/useLibrary';
import { useTheme } from '@/hooks/useTheme';
import { useTranslation } from '@/hooks/useTranslation';
import { useThemeStore } from '@/store/themeStore';
import { useOpenEdition } from '@/app/library/hooks/useOpenEdition';
import {
  type BookPageData,
  type DiscoverCard,
  type LibraryLanguage,
  type LibraryWork,
  type ListenOptions,
  fetchBookPage,
  fetchLibraryLanguages,
  fetchListenOptions,
  fetchRelatedBooks,
  fetchWork,
  getContentLanguage,
  languageLabel,
  requestTranslation,
} from '@/services/gutenbergLibrary';
import { playListenOption } from '@/services/listen/playOption';
import { getUiDirAttr } from '@/utils/rtl';
import { resolvePlayTarget, resolveReadNow } from '@/services/listen/playTarget';
import {
  getRecordingVersionDetail,
  getVisibleVersions,
  type VisibleVersion,
} from '@/services/listen/optionsDisplay';
import { stopSample } from '@/services/listen/samplePlayer';
import { eventDispatcher } from '@/utils/event';
import { getHorizontalInsetStyle } from '@/utils/insets';
import { navigateToLibrary } from '@/utils/nav';
import { formatPlaybackTime } from '@/utils/time';
import { Toast } from '@/components/Toast';
import Spinner from '@/components/Spinner';
import PlayerHeader from '@/app/player/components/PlayerHeader';
import BookHero from './components/BookHero';
import { bookSummary, BookRow, Details, Summary } from './components/BookInfo';
import ListenRow from './components/ListenRow';
import VersionsList from './components/VersionsList';

const BookRoute = () => {
  const _ = useTranslation();
  const router = useAppRouter();
  const searchParams = useSearchParams();
  const { appService } = useEnv();
  const { safeAreaInsets, isIPhoneDuo } = useThemeStore();
  useTheme({ systemUIVisible: false });

  const workId = Number(searchParams?.get('work'));
  const lang = searchParams?.get('lang') || getContentLanguage();

  const [options, setOptions] = useState<ListenOptions | null>(null);
  const [work, setWork] = useState<LibraryWork | null>(null);
  // The catalog has no such work (a stale or mistyped link): say so instead of an empty page.
  const [notFound, setNotFound] = useState(false);
  const [playing, setPlaying] = useState<string | null>(null);
  const [data, setData] = useState<BookPageData | null>(null);
  // fetchBookPage always settles (null without the RPC): Read now waits for it, so it knows
  // whether the book is translated and must ask for the translation.
  const [dataLoaded, setDataLoaded] = useState(false);
  const [related, setRelated] = useState<DiscoverCard[]>([]);
  const [languages, setLanguages] = useState<LibraryLanguage[]>([]);
  const listenRef = useRef<HTMLDivElement>(null);
  const { opening, openEdition } = useOpenEdition();
  // The reader finds the book in the library store: when this page is the first one loaded (a
  // reload or a link), the library and settings must be read before Play or Read now navigates.
  const { libraryLoaded } = useLibrary();

  const validWork = Number.isInteger(workId) && workId > 0;
  useEffect(() => {
    if (!validWork) navigateToLibrary(router);
  }, [validWork, router]);

  useEffect(() => {
    if (!validWork) return;
    let cancelled = false;
    setOptions(null);
    // A related book changes only the query: drop the previous book's work so Read now never
    // opens it.
    setWork(null);
    setNotFound(false);
    void fetchListenOptions(workId, lang).then((result) => !cancelled && setOptions(result));
    fetchWork(workId, lang)
      .then((result) => !cancelled && setWork(result))
      .catch((error) => {
        if (!cancelled && String(error?.message).endsWith('_404')) setNotFound(true);
      });
    setData(null);
    setDataLoaded(false);
    setRelated([]);
    void fetchBookPage(workId, lang).then((result) => {
      if (cancelled) return;
      setData(result);
      setDataLoaded(true);
    });
    fetchRelatedBooks(workId, lang, 12)
      .then((cards) => !cancelled && setRelated(cards ?? []))
      .catch(() => undefined);
    fetchLibraryLanguages()
      .then((list) => !cancelled && setLanguages(list))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [workId, lang]);

  const languageName = useCallback((code: string) => languageLabel(code, languages), [languages]);
  // Every book counts as available in every language: a related book opens in the reader's
  // language, translated or not (Read now then asks for the translation).
  const openBook = useCallback(
    (card: DiscoverCard) =>
      router.push(`/book?work=${card.work_id}&lang=${encodeURIComponent(lang)}`),
    [router, lang],
  );
  const untranslated = !!data && data.card.lang !== lang;

  // Leaving the page stops the sample.
  useEffect(() => stopSample, []);

  const handleGoBack = useCallback(() => {
    if (window.history.length > 1) router.back();
    else navigateToLibrary(router);
  }, [router]);
  useKeyDownActions({ onCancel: handleGoBack });

  const title = work?.title || options?.title || '';
  const summary = data ? bookSummary(data) : null;

  const play = async (key: string) => {
    if (!appService || !libraryLoaded || !options || playing) return;
    stopSample();
    setPlaying(key);
    try {
      // A recording is played against the ebook it was built on, which can be another version of
      // this book (a work group), not the one the page was opened for.
      const target = resolvePlayTarget(options, key);
      await playListenOption(
        {
          appService,
          router,
          workId: target.workId,
          lang,
          text: target.text,
          openText: target.openText,
        },
        { key },
      );
    } catch (error) {
      console.warn('Book page: could not play', workId, error);
      eventDispatcher.dispatch('toast', {
        message: _('Could not open this book. Check your connection and try again.'),
        type: 'error',
      });
    } finally {
      setPlaying(null);
    }
  };

  const readNow = () => {
    stopSample();
    // Not yet in this language: when its licence allows adaptations, ask for the high-quality
    // translation; the reader follows the request and offers the switch when it is ready.
    if (untranslated && data && !data.source?.no_derivatives) {
      requestTranslation(data.card, lang).catch((error) =>
        console.warn('Book page: translation request failed', workId, error),
      );
    }
    void openEdition(resolveReadNow(work, workId, lang, options?.text?.url ?? ''), {
      title,
      cover: data?.card.cover ?? '',
    });
  };

  const openVersion = (version: VisibleVersion) => {
    stopSample();
    void openEdition(
      {
        work_id: version.work_id,
        lang: version.best.lang,
        url: version.best.url,
        hash: version.best.hash,
        kind: version.best.kind,
      },
      { title: version.title, cover: '' },
    );
  };

  const rows = useMemo(() => {
    if (!options || data?.source?.no_derivatives) return [];
    const recordings = options.recordings.map((rec) => {
      const meta = [
        rec.seconds > 0 ? formatPlaybackTime(rec.seconds) : '',
        rec.year ? String(rec.year) : '',
        rec.solo ? _('solo') : '',
      ].filter(Boolean);
      const readers = rec.readers.join(', ');
      return {
        key: rec.key,
        label: rec.label || rec.title,
        details: [readers && readers !== rec.label ? readers : '', ...meta]
          .filter(Boolean)
          .join(' · '),
        versionDetail: getRecordingVersionDetail(options, rec, _),
        sampleUrl: rec.sample_url,
      };
    });
    if (options.ai.available) {
      recordings.push({
        key: options.ai.key,
        label: _('AI narration'),
        details: _('synthetic voice, every book'),
        versionDetail: '',
        sampleUrl: options.ai.sample_url,
      });
    }
    return recordings;
  }, [options, data?.source?.no_derivatives, _]);

  const versions = useMemo(() => (options ? getVisibleVersions(options) : []), [options]);

  if (!validWork) return <Spinner loading />;

  return (
    <div
      dir={getUiDirAttr()}
      className='bg-base-100 full-height relative flex select-none flex-col overflow-hidden'
      style={{
        paddingTop: `${safeAreaInsets?.top || 0}px`,
        paddingBottom: `${safeAreaInsets?.bottom || 0}px`,
        ...getHorizontalInsetStyle(safeAreaInsets, isIPhoneDuo),
      }}
    >
      <PlayerHeader title={title} subtitle={_('Book')} onGoBack={handleGoBack} />
      {notFound ? (
        <div className='flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center'>
          <p className='text-base-content/75' role='status'>
            {_('This book is not in the library.')}
          </p>
          <button
            type='button'
            className='btn btn-contrast btn-sm'
            onClick={() => navigateToLibrary(router)}
          >
            {_('Browse books')}
          </button>
        </div>
      ) : (
        <div className='flex flex-1 flex-col overflow-y-auto'>
          <BookHero
            title={title}
            originalTitle={work?.original_title}
            data={data}
            languageName={languageName(data?.card.lang ?? lang)}
            readDisabled={!!opening || !libraryLoaded || !dataLoaded}
            onRead={readNow}
            onListen={
              rows.length > 0
                ? () =>
                    listenRef.current?.scrollIntoView({
                      behavior: 'smooth',
                      block: 'start',
                    })
                : undefined
            }
          />
          <div className='mx-auto flex w-full max-w-2xl shrink-0 flex-col gap-6 px-4 pb-8 pt-2'>
            {untranslated && (
              <p className='text-base-content/75 text-center text-sm' data-testid='untranslated'>
                {data?.source?.no_derivatives
                  ? _(
                      'Available in {{language}} only: its licence does not allow translations.',
                      { language: languageName(data.source_lang) },
                    )
                  : _(
                      'Not yet translated into {{language}}. Read now opens the original and asks for the translation.',
                      { language: languageName(lang) },
                    )}
              </p>
            )}
            {summary && <Summary text={summary} />}
            <div ref={listenRef} className='flex scroll-mt-2 flex-col gap-2'>
              {(rows.length > 0 || !options) && (
                <h2 className='text-lg font-semibold tracking-tight'>{_('Listen')}</h2>
              )}
              {!options ? (
                <Spinner loading />
              ) : (
                <ul className={clsx('flex flex-col gap-2')}>
                  {rows.map((row) => (
                    <ListenRow
                      key={row.key}
                      label={row.label}
                      details={row.details}
                      versionDetail={row.versionDetail}
                      sampleUrl={row.sampleUrl}
                      busy={playing === row.key}
                      disabled={!!playing || !!opening || !libraryLoaded}
                      onPlay={() => void play(row.key)}
                    />
                  ))}
                </ul>
              )}
            </div>
            <VersionsList
              versions={versions}
              disabled={!!opening || !libraryLoaded}
              onOpen={openVersion}
            />
            {opening && (
              <p className='text-base-content/70 text-sm' role='status'>
                {_('Opening book…')}
                {opening.progress > 0 &&
                  opening.progress < 1 &&
                  ` ${Math.round(opening.progress * 100)}%`}
              </p>
            )}
            {data && <Details workId={workId} data={data} languageName={languageName} />}
            {data && (
              <BookRow
                title={_('More by {{author}}', {
                  author: data.card.author ?? '',
                })}
                cards={data.by_author}
                onOpen={openBook}
              />
            )}
            <BookRow title={_('You may also enjoy…')} cards={related} onOpen={openBook} />
          </div>
        </div>
      )}
      <Toast />
    </div>
  );
};

const BookPage = () => (
  <Suspense fallback={<div className='full-height bg-base-100' />}>
    <BookRoute />
  </Suspense>
);

export default BookPage;
