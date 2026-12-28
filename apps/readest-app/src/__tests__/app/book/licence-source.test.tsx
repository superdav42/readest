import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/hooks/useTranslation', () => ({
  useTranslation: () => (text: string) => text,
}));

import { bookSummary, Details } from '@/app/book/components/BookInfo';
import type { BookPageData } from '@/services/gutenbergLibrary';

const data = (extra: Partial<BookPageData> = {}): BookPageData => ({
  card: {
    work_id: 42,
    title: 'A book',
    kind: 'original',
    lang: 'en',
    url: 'https://catalog.example/book.epub',
    cover: 'https://catalog.example/cover.jpg',
    identifier: 'urn:example:42',
  },
  shelves: [],
  subjects: [],
  source_lang: 'en',
  downloads: 0,
  languages: ['en'],
  translated: [],
  narrated: false,
  by_author: [],
  ...extra,
});

afterEach(cleanup);

describe('book source and licence details', () => {
  it('links catalog source metadata and removes its repeated summary paragraph', () => {
    const book = data({
      summary: 'First paragraph.\n\nLicence: CC BY-NC-ND. Source: Unglue.it.',
      source: {
        name: 'Unglue.it',
        url: 'https://unglue.it/work/42',
        author: 'An Author',
        publisher: 'A Publisher',
        licence: 'CC BY-NC-ND 4.0',
        licence_url: 'https://creativecommons.org/licenses/by-nc-nd/4.0/',
        no_derivatives: true,
      },
    });

    render(<Details workId={42} data={book} languageName={(code) => code} />);

    expect(screen.getByRole('link', { name: 'CC BY-NC-ND 4.0' })).toHaveAttribute(
      'href',
      'https://creativecommons.org/licenses/by-nc-nd/4.0/',
    );
    expect(screen.getByRole('link', { name: 'Unglue.it' })).toHaveAttribute(
      'href',
      'https://unglue.it/work/42',
    );
    expect(bookSummary(book)).toBe('First paragraph.');
  });

  it('keeps legacy Gutenberg details and summaries unchanged', () => {
    const book = data({ summary: 'One paragraph.\n\nAnother paragraph.' });

    render(<Details workId={42} data={book} languageName={(code) => code} />);

    expect(screen.getByRole('link', { name: 'Project Gutenberg #{{id}}' })).toHaveAttribute(
      'href',
      'https://www.gutenberg.org/ebooks/42',
    );
    expect(bookSummary(book)).toBe(book.summary);
  });
});
