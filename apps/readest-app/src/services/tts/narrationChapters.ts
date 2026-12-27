// Gutenberg AI fork: chapters of the text being read aloud, for the player's previous/next
// chapter buttons and chapter list. A Gutenberg edition often holds many chapters in one
// section, so a chapter is a contents entry (section plus anchor), not a section.

import type { BookDoc, TOCItem } from '@/libs/document';

// Previous Chapter this far into a chapter restarts it, as audiobook players do.
export const CHAPTER_RESTART_SEC = 3;

type ChapterAnchor = (doc: Document) => Range | Element | number | null | undefined;

export interface NarrationChapter {
  label: string;
  depth: number;
  sectionIndex: number;
  /** Absent for a chapter that starts with its section. */
  anchor?: ChapterAnchor;
}

type ResolveHref = (
  href: string,
) =>
  | { index: number; anchor?: unknown }
  | null
  | Promise<{ index: number; anchor?: unknown } | null>;

/** The book's chapters in reading order: its contents entries, else one per section. */
export const listNarrationChapters = async (
  book: Pick<BookDoc, 'toc' | 'sections'>,
  resolveHref: ResolveHref,
): Promise<NarrationChapter[]> => {
  const entries: { item: TOCItem; depth: number }[] = [];
  const flatten = (items: TOCItem[], depth: number) => {
    for (const item of items) {
      entries.push({ item, depth });
      if (item.subitems?.length) flatten(item.subitems, depth + 1);
    }
  };
  flatten(book.toc ?? [], 0);

  const sectionCount = book.sections?.length ?? 0;
  const seen = new Set<string>();
  const chapters: NarrationChapter[] = [];
  for (const { item, depth } of entries) {
    if (!item.href || seen.has(item.href)) continue;
    seen.add(item.href);
    let target: Awaited<ReturnType<ResolveHref>> = null;
    try {
      target = await resolveHref(item.href);
    } catch {
      // A contents entry that points nowhere is not a chapter.
    }
    if (!target || !(target.index >= 0 && target.index < sectionCount)) continue;
    chapters.push({
      label: item.label?.trim() ?? '',
      depth,
      sectionIndex: target.index,
      anchor:
        item.href.includes('#') && typeof target.anchor === 'function'
          ? (target.anchor as ChapterAnchor)
          : undefined,
    });
  }
  if (!chapters.length) {
    return Array.from({ length: sectionCount }, (_, sectionIndex) => ({
      label: '',
      depth: 0,
      sectionIndex,
    }));
  }
  // Stable: entries of one section keep their order in the contents list.
  return chapters.sort((a, b) => a.sectionIndex - b.sectionIndex);
};

/** Where a chapter starts in its section's document; null when the document lacks its anchor. */
export const chapterStart = (doc: Document, chapter: NarrationChapter): Range | null => {
  const start = doc.createRange();
  if (!chapter.anchor) {
    // A page still loading can have no root yet.
    const root = doc.body ?? doc.documentElement;
    if (!root) return null;
    start.selectNodeContents(root);
    start.collapse(true);
    return start;
  }
  let target: ReturnType<ChapterAnchor>;
  try {
    target = chapter.anchor(doc);
  } catch {
    return null;
  }
  if (!target || typeof target === 'number') return null;
  if ('startContainer' in target) {
    start.setStart(target.startContainer, target.startOffset);
  } else {
    start.selectNodeContents(target);
  }
  start.collapse(true);
  return start;
};

/** True when `start` lies before the end of `range`: that chapter has begun once it is read. */
export const startsBeforeEndOf = (start: Range, range: Range): boolean =>
  // START_TO_END compares the argument's start with this range's end.
  range.compareBoundaryPoints(Range.START_TO_END, start) > 0;
