import { beforeEach, describe, expect, it } from 'vitest';

import {
  getGroupWorkId,
  hasBookInLanguage,
  pickEditionsForLanguage,
  rememberWorkGroup,
  resetWorkGroups,
  worksMissingLanguage,
} from '@/services/gutenbergLibrary';
import type { Book } from '@/types/book';

// Alice is a work group: the default text is ebook 28885, ebook 11 is a version of it.
const book = (workId: number, lang: string, updatedAt = 1): Book =>
  ({
    hash: `${workId}-${lang}`,
    format: 'EPUB',
    title: `${workId} ${lang}`,
    author: '',
    primaryLanguage: lang,
    metadata: {
      title: `${workId} ${lang}`,
      author: '',
      language: lang,
      identifier: `urn:gutenberg-ai:${workId}${lang === 'en' ? '' : `:${lang}`}`,
    },
    createdAt: 1,
    updatedAt,
    deletedAt: null,
  }) as Book;

// What the catalog answers when ebook 11 is looked up: the group's primary and its versions.
const aliceAnswer = {
  work_id: 28885,
  requested_work_id: 11,
  text_work_id: 28885,
  group: { primary_id: 28885, versions: [{ work_id: 28885 }, { work_id: 11 }, { work_id: 928 }] },
};

describe('work groups on the shelf', () => {
  beforeEach(() => {
    localStorage.clear();
    resetWorkGroups();
  });

  it('keeps an ungrouped ebook as its own book', () => {
    rememberWorkGroup({ work_id: 1952, requested_work_id: 1952, text_work_id: 1952, group: null });
    expect(getGroupWorkId(1952)).toBe(1952);
    expect(localStorage.getItem('gutenbergWorkGroups')).toBeNull();
  });

  it('remembers the versions of a book across sessions', () => {
    rememberWorkGroup(aliceAnswer);
    expect(getGroupWorkId(11)).toBe(28885);
    expect(getGroupWorkId(928)).toBe(28885);
    resetWorkGroups(); // a new session reads the device's copy
    expect(getGroupWorkId(11)).toBe(28885);
  });

  it('shows one entry for a book held as two ebooks', () => {
    const shelf = [book(11, 'en'), book(28885, 'es'), book(1952, 'en')];
    expect(pickEditionsForLanguage(shelf, 'es')).toHaveLength(3); // the group is not known yet
    rememberWorkGroup(aliceAnswer);
    expect(pickEditionsForLanguage(shelf, 'es').map((b) => b.hash)).toEqual([
      '28885-es',
      '1952-en',
    ]);
    expect(pickEditionsForLanguage(shelf, 'en').map((b) => b.hash)).toEqual(['11-en', '1952-en']);
  });

  it('does not ask for a language the book already has under another ebook', () => {
    const shelf = [book(11, 'en'), book(28885, 'es')];
    // Before the catalog has named the group, the Spanish ebook looks like a book without English.
    expect(worksMissingLanguage(shelf, 'en')).toEqual([28885]);
    expect(hasBookInLanguage(shelf, 28885, 'en')).toBe(false);
    rememberWorkGroup(aliceAnswer);
    expect(hasBookInLanguage(shelf, 28885, 'en')).toBe(true);
    expect(worksMissingLanguage(shelf, 'en')).toEqual([]);
    expect(worksMissingLanguage(shelf, 'fr')).toEqual([11]);
  });

  it('ignores deleted editions', () => {
    rememberWorkGroup(aliceAnswer);
    const shelf = [book(11, 'en'), { ...book(28885, 'es'), deletedAt: 5 }];
    expect(hasBookInLanguage(shelf, 11, 'es')).toBe(false);
    expect(worksMissingLanguage(shelf, 'es')).toEqual([11]);
  });
});
