// SPDX-License-Identifier: AGPL-3.0-only
// Added 2026-12-01 for the Gutenberg AI fork of Readest; see MODIFICATIONS.md.
//
// Below the hero: summary (expandable), product details and book rows (same author, similar).
import { useState } from 'react';

import { useTranslation } from '@/hooks/useTranslation';
import type { BookPageData, DiscoverCard } from '@/services/gutenbergLibrary';

export const Summary = ({ text }: { text: string }) => {
  const _ = useTranslation();
  const [open, setOpen] = useState(false);
  const long = text.length > 320;
  return (
    <section className='flex flex-col gap-2' aria-labelledby='book-summary-title'>
      <h2 id='book-summary-title' className='text-lg font-semibold tracking-tight'>
        {_('Summary')}
      </h2>
      <p
        className={`whitespace-pre-line text-sm leading-relaxed ${open || !long ? '' : 'line-clamp-5'}`}
      >
        {text}
      </p>
      {long && (
        <button
          type='button'
          className='self-start text-sm font-semibold underline'
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          {open ? _('Read less') : _('Read more')}
        </button>
      )}
    </section>
  );
};

interface DetailsProps {
  workId: number;
  data: BookPageData;
  languageName: (code: string) => string;
}

export const bookSummary = (data: BookPageData): string | null | undefined => {
  if (!data.source || !data.summary) return data.summary;
  const paragraphs = data.summary.trim().split(/\n\s*\n/);
  return paragraphs.slice(0, -1).join('\n\n');
};

export const Details = ({ workId, data, languageName }: DetailsProps) => {
  const _ = useTranslation();
  const licence = data.source?.licence_url ? (
    <a
      className='underline'
      href={data.source.licence_url}
      target='_blank'
      rel='noopener noreferrer'
    >
      {data.source.licence}
    </a>
  ) : (
    data.source?.licence
  );
  const source = data.source ? (
    <a
      className='underline'
      href={data.source.url}
      target='_blank'
      rel='noopener noreferrer'
    >
      {data.source.name}
    </a>
  ) : (
    <a
      className='underline'
      href={`https://www.gutenberg.org/ebooks/${workId}`}
      target='_blank'
      rel='noopener noreferrer'
    >
      {_('Project Gutenberg #{{id}}', { id: workId })}
    </a>
  );
  const rows: [string, React.ReactNode][] = [
    [_('Original language'), languageName(data.source_lang)],
    ...(data.first_year
      ? [[_('First published'), String(data.first_year)] as [string, string]]
      : []),
    [_('Available in'), _('{{count}} languages', { count: data.languages.length })],
    ...(data.translated.length
      ? [[_('Translated'), data.translated.map(languageName).join(', ')] as [string, string]]
      : []),
    ...(licence ? [[_('Licence'), licence] as [string, React.ReactNode]] : []),
    [_('Source'), source],
  ];
  const links = [
    data.openlibrary_url && {
      href: data.openlibrary_url,
      label: _('Open Library'),
    },
    data.goodreads_url && { href: data.goodreads_url, label: _('Goodreads') },
  ].filter(Boolean) as { href: string; label: string }[];
  return (
    <section className='flex flex-col gap-2' aria-labelledby='book-details-title'>
      <h2 id='book-details-title' className='text-lg font-semibold tracking-tight'>
        {_('Details')}
      </h2>
      <dl className='grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm'>
        {rows.map(([label, value]) => (
          <div key={label} className='contents'>
            <dt className='text-base-content/75'>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {links.length > 0 && (
        <p className='text-base-content/75 text-sm'>
          {_('Ratings and more:')}{' '}
          {links.map((link, i) => (
            <span key={link.href}>
              {i > 0 && ' · '}
              <a className='underline' href={link.href} target='_blank' rel='noopener noreferrer'>
                {link.label}
              </a>
            </span>
          ))}
        </p>
      )}
    </section>
  );
};

interface BookRowProps {
  title: string;
  cards: DiscoverCard[];
  onOpen: (card: DiscoverCard) => void;
}

export const BookRow = ({ title, cards, onOpen }: BookRowProps) => {
  if (!cards.length) return null;
  return (
    <section className='flex flex-col gap-2'>
      <h2 className='text-lg font-semibold tracking-tight'>{title}</h2>
      <ul className='-mx-4 flex gap-3 overflow-x-auto px-4 pb-2'>
        {cards.map((card) => (
          <li key={card.work_id} className='w-28 shrink-0'>
            <button
              type='button'
              className='flex w-full flex-col gap-1.5 text-start'
              onClick={() => onOpen(card)}
              aria-label={card.author ? `${card.title}, ${card.author}` : card.title}
            >
              <div className='bg-base-300 aspect-[2/3] w-full overflow-hidden rounded-md shadow-md'>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={card.cover}
                  alt=''
                  loading='lazy'
                  decoding='async'
                  className='h-full w-full object-cover'
                />
              </div>
              <span className='line-clamp-2 text-sm font-medium leading-tight'>{card.title}</span>
              {card.author && (
                <span className='text-base-content/75 truncate text-xs'>{card.author}</span>
              )}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
};
