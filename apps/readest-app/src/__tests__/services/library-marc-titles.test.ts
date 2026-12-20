// Added 2026-12-20 for the Gutenberg AI fork of Readest; see MODIFICATIONS.md.
import { describe, expect, it } from 'vitest';
import type { Book } from '@/types/book';
import { repairMarcTitles } from '@/services/libraryService';
import { cleanMarcTitle } from '@/utils/marcTitle';

const book = (title: string): Book =>
  ({
    hash: title,
    title,
    author: '',
    format: 'EPUB',
    metadata: { title },
    createdAt: 1,
    updatedAt: 1,
  }) as unknown as Book;

describe('MARC subfield codes in library titles', () => {
  it('cleans catalogue titles', () => {
    expect(cleanMarcTitle('The silent Baltic : $b or, Detained near Kiel')).toBe(
      'The silent Baltic: or, Detained near Kiel',
    );
    expect(cleanMarcTitle('Max Havelaar; $b or, the coffee auctions')).toBe(
      'Max Havelaar; or, the coffee auctions',
    );
    expect(cleanMarcTitle('Price $5 book')).toBe('Price $5 book');
  });

  it('repairs affected books once and leaves others alone', () => {
    const bad = book('Peter Pan : $b [Peter and Wendy]');
    const good = book('Frankenstein');
    expect(repairMarcTitles([bad, good])).toBe(true);
    expect(bad.title).toBe('Peter Pan: [Peter and Wendy]');
    expect(bad.metadata?.title).toBe('Peter Pan: [Peter and Wendy]');
    expect(bad.metadataUpdatedAt).toBeGreaterThan(1);
    expect(good.updatedAt).toBe(1);
    expect(repairMarcTitles([bad, good])).toBe(false);
  });
});
