// SPDX-License-Identifier: AGPL-3.0-only
// Added 2026-12-17 for the Gutenberg AI fork of Readest; see MODIFICATIONS.md.
//
// The library search box looks through the books on the device and the whole online catalog at
// once: device matches come first (the shelf above), then this section with the catalog's books
// that aren't downloaded yet. Every book is available in every language, so an untranslated book
// is listed too; its book page asks for the translation.
'use client';

import { useEffect, useState } from 'react';
import { MdChevronRight } from 'react-icons/md';
import { useAppRouter } from '@/hooks/useAppRouter';
import { useTranslation } from '@/hooks/useTranslation';
import {
  type CatalogSearchResult,
  getLibrarySearchPath,
  searchCatalog,
} from '@/services/gutenbergLibrary';
import { CoverImg } from './DiscoverHome';

interface CatalogSearchResultsProps {
  query: string;
  lang: string;
  /** Works already on the device, listed above instead. */
  localWorkIds: ReadonlySet<number>;
}

const CatalogSearchResults: React.FC<CatalogSearchResultsProps> = ({
  query,
  lang,
  localWorkIds,
}) => {
  const _ = useTranslation();
  const router = useAppRouter();
  const [result, setResult] = useState<CatalogSearchResult | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setResult(null);
    setFailed(false);
    searchCatalog(query, lang)
      .then((found) => !cancelled && setResult(found))
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [query, lang, attempt]);

  const hits = result?.hits.filter((hit) => !localWorkIds.has(hit.work_id)) ?? [];
  const seeAll = getLibrarySearchPath(query, lang);

  return (
    <section aria-label={_('Not downloaded')} className='flex flex-col gap-2 pb-4'>
      <div className='px-4 pt-1 sm:px-6'>
        <hr className='border-base-content/10 eink:border-base-content border-t' />
      </div>
      <div className='flex items-center justify-between px-4 sm:px-6'>
        <h2 className='text-sm font-semibold'>{_('Not downloaded')}</h2>
        {seeAll && result && result.total > result.hits.length && (
          <button
            type='button'
            className='touch-target text-base-content/75 hover:text-base-content flex items-center text-sm'
            onClick={() => router.push(seeAll)}
          >
            {_('See all')}
            <MdChevronRight className='h-5 w-5' />
          </button>
        )}
      </div>
      {failed ? (
        <div className='text-base-content/70 flex items-center gap-3 px-4 text-sm sm:px-6'>
          <p>{_('Could not search the online catalog.')}</p>
          <button type='button' className='btn btn-sm' onClick={() => setAttempt((n) => n + 1)}>
            {_('Try again')}
          </button>
        </div>
      ) : !result ? (
        <p role='status' className='text-base-content/60 animate-pulse px-4 text-sm sm:px-6'>
          {_('Searching all books…')}
        </p>
      ) : !hits.length ? (
        <p className='text-base-content/60 px-4 text-sm sm:px-6'>
          {_('No other books match in the catalog.')}
        </p>
      ) : (
        <ul className='grid grid-cols-[repeat(auto-fill,minmax(6.5rem,1fr))] gap-x-3 gap-y-4 px-4 sm:grid-cols-[repeat(auto-fill,minmax(8rem,1fr))] sm:px-6'>
          {hits.map((hit) => (
            <li key={hit.work_id} className='min-w-0'>
              <button
                type='button'
                className='group flex w-full flex-col gap-1.5 text-left'
                aria-label={hit.author ? `${hit.title}, ${hit.author}` : hit.title}
                onClick={() =>
                  router.push(`/book?work=${hit.work_id}&lang=${encodeURIComponent(lang)}`)
                }
              >
                <div className='bg-base-300 relative aspect-[2/3] w-full overflow-hidden rounded-md shadow-md'>
                  <CoverImg
                    src={hit.cover}
                    loading='lazy'
                    className='h-full w-full object-cover transition-transform group-hover:scale-[1.03]'
                  />
                  {hit.lang !== lang && (
                    <span
                      className='bg-base-100/90 text-base-content absolute bottom-1 left-1 rounded px-1 text-[10px] font-semibold uppercase leading-5'
                      title={_('Not yet translated')}
                    >
                      {hit.lang}
                    </span>
                  )}
                </div>
                <p className='text-base-content line-clamp-2 text-sm font-medium leading-tight'>
                  {hit.title}
                </p>
                {hit.author && (
                  <p className='text-base-content/75 truncate text-xs'>{hit.author}</p>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};

export default CatalogSearchResults;
