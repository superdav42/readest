// SPDX-License-Identifier: AGPL-3.0-only
// Added 2026-11-05 for the Gutenberg AI fork of Readest; see MODIFICATIONS.md.

import type { BookDoc, LandmarkItem } from '@/libs/document';
import { isMalformedLocationCfi } from '@/utils/cfi';

const SKIPPABLE_LANDMARK_TYPES = new Set(['cover', 'toc']);

/** Where a book opens. */
export interface OpenLocation {
  /** The position to open at: a link's position, else the saved one when it is sound. */
  cfi: string | null;
  /**
   * Where to go when `cfi` is missing or cannot be resolved: the saved reading fraction. Null for
   * a book with no saved place (it opens at its first-open default) and for a link's position.
   */
  fraction: number | null;
}

/**
 * Decide where a book opens (GH#67). An explicit link position always wins. A saved position that
 * is damaged (`isMalformedLocationCfi`) is ignored for this open and the saved reading fraction is
 * used instead; the stored value is left alone, and the first page turn replaces it.
 * `progress` is `[page, pages]`, page numbers starting at 1.
 */
export const resolveOpenLocation = (
  linkCfi: string | null | undefined,
  savedCfi: string | null | undefined,
  progress: [number, number] | null | undefined,
): OpenLocation => {
  if (linkCfi) return { cfi: linkCfi, fraction: null };
  if (!savedCfi) return { cfi: null, fraction: null };
  const [page, pages] = progress ?? [];
  const fraction = page && pages && pages > 0 ? Math.min(Math.max((page - 1) / pages, 0), 1) : 0;
  return { cfi: isMalformedLocationCfi(savedCfi) ? null : savedCfi, fraction };
};

const getSectionIndex = (bookDoc: BookDoc, landmark: LandmarkItem): number => {
  if (!landmark.href) return -1;
  const [path] = bookDoc.splitTOCHref(landmark.href);
  return bookDoc.sections.findIndex((section) => section.id === path || section.href === path);
};

/**
 * Resolve a conservative first-open location from EPUB navigation semantics.
 *
 * Only a contiguous run of initial spine documents explicitly identified as a
 * cover or table of contents is skipped. Labels, filenames, document text, and
 * bodymatter landmarks are deliberately ignored so authored front matter and
 * ambiguous starts remain exactly where the publisher put them.
 */
export const getMeaningfulFirstLocation = (bookDoc: BookDoc): string | null => {
  const { landmarks, sections } = bookDoc;
  if (!landmarks?.length || !sections.length) return null;

  const skippable = new Set(
    landmarks
      .filter((item) => item.type?.some((type) => SKIPPABLE_LANDMARK_TYPES.has(type)))
      .map((item) => getSectionIndex(bookDoc, item))
      .filter((index) => index >= 0),
  );
  if (!skippable.size) return null;

  const firstLinear = sections.findIndex((section) => section.linear !== 'no');
  if (firstLinear < 0 || !skippable.has(firstLinear)) return null;

  for (let index = firstLinear + 1; index < sections.length; index += 1) {
    const section = sections[index]!;
    if (section.linear === 'no' || skippable.has(index)) continue;
    return section.cfi || null;
  }
  return null;
};
