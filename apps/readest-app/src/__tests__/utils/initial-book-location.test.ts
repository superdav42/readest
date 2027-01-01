// SPDX-License-Identifier: AGPL-3.0-only
// Added 2026-11-05 for the Gutenberg AI fork of Readest; see MODIFICATIONS.md.

import { describe, expect, it } from 'vitest';
import type { BookDoc, SectionItem } from '@/libs/document';
import { getMeaningfulFirstLocation, resolveOpenLocation } from '@/utils/initialBookLocation';

const section = (id: string, cfi: string, linear = 'yes'): SectionItem => ({
  id,
  cfi,
  linear,
  size: 1,
  createDocument: async () => document.implementation.createHTMLDocument(),
});

const bookDoc = (overrides: Partial<BookDoc> = {}): BookDoc => ({
  metadata: { title: 'Book', author: 'Author', language: 'en' },
  rendition: {},
  dir: 'ltr',
  sections: [],
  splitTOCHref: (href) => href.split('#'),
  getCover: async () => null,
  ...overrides,
});

describe('getMeaningfulFirstLocation', () => {
  it('skips a contiguous cover and navigation prefix identified by EPUB landmarks', () => {
    const doc = bookDoc({
      sections: [
        section('cover.xhtml', 'cover-cfi'),
        section('nav.xhtml', 'nav-cfi'),
        section('preface.xhtml', 'preface-cfi'),
      ],
      landmarks: [
        { label: 'Cover', href: 'cover.xhtml', type: ['cover'] },
        { label: 'Contents', href: 'nav.xhtml#toc', type: ['toc'] },
      ],
    });

    expect(getMeaningfulFirstLocation(doc)).toBe('preface-cfi');
  });

  it('preserves authored front matter that is not explicitly cover or navigation', () => {
    const doc = bookDoc({
      sections: [section('letter.xhtml', 'letter-cfi'), section('chapter-1.xhtml', 'chapter-cfi')],
      landmarks: [{ label: 'Start', href: 'chapter-1.xhtml', type: ['bodymatter'] }],
    });

    expect(getMeaningfulFirstLocation(doc)).toBeNull();
  });

  it('keeps the existing start when cover metadata is not at the initial linear section', () => {
    const doc = bookDoc({
      sections: [section('preface.xhtml', 'preface-cfi'), section('cover.xhtml', 'cover-cfi')],
      landmarks: [{ label: 'Cover', href: 'cover.xhtml', type: ['cover'] }],
    });

    expect(getMeaningfulFirstLocation(doc)).toBeNull();
  });
});

describe('resolveOpenLocation (GH#67)', () => {
  const sound = 'epubcfi(/6/24!/4/20/1:58)';
  const damaged = 'epubcfi(/6/24!/4,,/20/1:58)';

  it('opens at a link position whatever is saved', () => {
    expect(resolveOpenLocation('epubcfi(/6/8!/4/2/1:0)', damaged, [40, 200])).toEqual({
      cfi: 'epubcfi(/6/8!/4/2/1:0)',
      fraction: null,
    });
  });

  it('keeps a sound saved position, with the saved fraction as its fallback', () => {
    expect(resolveOpenLocation(null, sound, [41, 200])).toEqual({ cfi: sound, fraction: 0.2 });
  });

  it('ignores a damaged saved position and opens at the saved fraction', () => {
    expect(resolveOpenLocation(null, damaged, [41, 200])).toEqual({ cfi: null, fraction: 0.2 });
  });

  it('opens a damaged position with no saved progress at the start of the book', () => {
    expect(resolveOpenLocation(null, damaged, null)).toEqual({ cfi: null, fraction: 0 });
    expect(resolveOpenLocation(null, damaged, [0, 0])).toEqual({ cfi: null, fraction: 0 });
  });

  it('leaves a book with no saved place to its first-open default', () => {
    expect(resolveOpenLocation(null, null, null)).toEqual({ cfi: null, fraction: null });
    expect(resolveOpenLocation(undefined, '', [3, 10])).toEqual({ cfi: null, fraction: null });
  });
});
