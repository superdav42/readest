// SPDX-License-Identifier: AGPL-3.0-only
// Added 2026-12-01 for the Gutenberg AI fork of Readest; see MODIFICATIONS.md.
//
// Top of the book page: large cover over a blurred, tinted copy of itself (so every title gets
// its own colour without reading pixels), title, author, rating, genres and the main actions.
import { useEffect, useState } from 'react';
import { PiHeadphones, PiStarFill } from 'react-icons/pi';

import { useTranslation } from '@/hooks/useTranslation';
import type { BookPageData } from '@/services/gutenbergLibrary';

/** Library covers are also stored as WebP; artwork resolved from other sources likewise. */
const WEBP_COVER = /\/(covers\/[0-9a-f]{32}|art\/\d+-[0-9a-f]{8})\.jpg$/;

const CoverPicture = ({ src, className }: { src: string; className: string }) => {
  const webp = WEBP_COVER.test(src) ? src.replace(/\.jpg$/, '.webp') : src;
  const [current, setCurrent] = useState(webp);
  useEffect(() => setCurrent(webp), [webp]);
  // eslint-disable-next-line @next/next/no-img-element
  return (
    <img
      src={current}
      alt=''
      decoding='async'
      onError={() => current !== src && setCurrent(src)}
      className={className}
    />
  );
};

interface BookHeroProps {
  title: string;
  originalTitle?: string | null;
  data: BookPageData | null;
  languageName: string;
  readDisabled: boolean;
  onRead: () => void;
  onListen?: () => void;
}

const BookHero = ({
  title,
  originalTitle,
  data,
  languageName,
  readDisabled,
  onRead,
  onListen,
}: BookHeroProps) => {
  const _ = useTranslation();
  const cover = data?.card.cover;
  const author = data?.card.author;
  const chips = Array.from(new Set([...(data?.shelves ?? []), ...(data?.subjects ?? [])])).slice(
    0,
    4,
  );
  const meta = [languageName, data?.first_year ? String(data.first_year) : ''].filter(Boolean);

  return (
    <header className='relative isolate shrink-0 overflow-hidden'>
      {cover && (
        <div aria-hidden className='absolute inset-0 -z-10'>
          <CoverPicture
            src={cover}
            className='h-full w-full scale-150 object-cover opacity-50 blur-3xl'
          />
          <div className='to-base-100 absolute inset-0 bg-gradient-to-b from-transparent via-transparent' />
        </div>
      )}
      <div className='mx-auto flex max-w-2xl flex-col items-center gap-3 px-4 pb-6 pt-4 text-center'>
        {cover && (
          <div className='bg-base-300 aspect-[2/3] w-40 overflow-hidden rounded-lg shadow-2xl sm:w-48'>
            <CoverPicture src={cover} className='h-full w-full object-cover' />
          </div>
        )}
        <h1 className='text-2xl font-bold leading-tight tracking-tight'>{title}</h1>
        {originalTitle && (
          <p className='text-base-content/75 text-sm italic' data-testid='original-title'>
            {_('Original title: {{title}}', { title: originalTitle })}
          </p>
        )}
        {author && <p className='text-base-content/90 text-base font-medium'>{author}</p>}
        {meta.length > 0 && <p className='text-base-content/75 text-sm'>{meta.join(' · ')}</p>}
        {data?.rating ? (
          <p
            className='flex items-center gap-1.5 text-sm'
            aria-label={_('Rated {{rating}} out of 5', {
              rating: data.rating.toFixed(1),
            })}
          >
            <PiStarFill className='h-4 w-4 text-amber-500' aria-hidden />
            <span className='font-semibold'>{data.rating.toFixed(1)}</span>
            {!!data.rating_count && (
              <span className='text-base-content/75'>
                {_('{{count}} ratings', {
                  count: data.rating_count,
                })}
              </span>
            )}
          </p>
        ) : null}
        {chips.length > 0 && (
          <ul className='flex flex-wrap justify-center gap-2'>
            {chips.map((chip) => (
              <li
                key={chip}
                className='eink-bordered border-base-content/20 text-base-content/90 rounded-full border px-3 py-1 text-xs'
              >
                {chip}
              </li>
            ))}
          </ul>
        )}
        <div className='mt-2 flex w-full max-w-sm flex-col gap-2'>
          <button
            type='button'
            className='btn btn-primary w-full'
            disabled={readDisabled}
            onClick={onRead}
          >
            {_('Read now')}
          </button>
          {onListen && (
            <button type='button' className='btn btn-outline w-full gap-2' onClick={onListen}>
              <PiHeadphones className='h-5 w-5' aria-hidden />
              {_('Listen')}
            </button>
          )}
        </div>
      </div>
    </header>
  );
};

export default BookHero;
