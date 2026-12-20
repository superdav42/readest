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
    metadata: { title, identifier: 'urn:gutenberg-ai:16' },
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
    expect(cleanMarcTitle('Titre : sous-titre')).toBe('Titre : sous-titre');
    expect(cleanMarcTitle('Understanding $a and $c')).toBe('Understanding $a and $c');
    expect(cleanMarcTitle('A : $b$b B')).toBe('A: B');
  });

  it('repairs affected books once and leaves others alone', () => {
    const bad = book('Peter Pan : $b [Peter and Wendy]');
    const good = book('Frankenstein');
    expect(repairMarcTitles([bad, good])).toBe(true);
    expect(bad.title).toBe('Peter Pan: [Peter and Wendy]');
    expect(bad.metadata?.title).toBe('Peter Pan: [Peter and Wendy]');
    expect(bad.metadataUpdatedAt).toBeGreaterThan(1);
    expect(bad.updatedAt).toBe(1);
    expect(good.metadataUpdatedAt).toBeUndefined();
    expect(repairMarcTitles([bad, good])).toBe(false);
  });

  it('leaves books that are not from Project Gutenberg alone', () => {
    const other = book('Notes : $b draft');
    other.metadata = { ...other.metadata, identifier: 'isbn:123' } as Book['metadata'];
    expect(repairMarcTitles([other])).toBe(false);
    expect(other.title).toBe('Notes : $b draft');
  });
});
