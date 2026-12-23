import { describe, it, expect, beforeAll, afterEach } from 'vitest';
import type { BookDoc } from '@/libs/document';
import type { Renderer } from '@/types/view';

// readest/readest#9160: a one-column section (a cover) sized by single columns
// put the next section half a spread in when it was loaded first, and on a
// spread boundary when it was not, so a saved location reopened on the other
// side of the spread. Every section now starts on a spread.

const html = (body: string) =>
  `<!DOCTYPE html><html><head><title>T</title></head><body>${body}</body></html>`;

const makeSection = (id: string, body: string) => {
  const content = html(body);
  const url = URL.createObjectURL(new Blob([content], { type: 'text/html' }));
  return {
    id,
    linear: 'yes',
    size: content.length,
    load: () => Promise.resolve(url),
    loadContent: () => content,
    unload: () => {},
  };
};

const FILLER = 'It is a truth universally acknowledged, that a single man in possession. '.repeat(
  3,
);
const makeBook = () =>
  ({
    dir: 'ltr',
    sections: [
      makeSection('cover.html', '<p>Cover</p>'),
      makeSection(
        'text.html',
        Array.from({ length: 120 }, (_, i) => `<p id="p${i}">${i}. ${FILLER}</p>`).join('\n'),
      ),
    ],
  }) as unknown as BookDoc;

const waitFor = (el: HTMLElement, type: string, timeout = 15000) =>
  new Promise<Event>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${type} timeout`)), timeout);
    el.addEventListener(
      type,
      (e) => {
        clearTimeout(timer);
        resolve(e);
      },
      { once: true },
    );
  });

describe('Paginator spread alignment (browser)', () => {
  let paginator: Renderer;

  beforeAll(async () => {
    await import('foliate-js/paginator.js');
  });

  afterEach(() => {
    paginator?.destroy?.();
    paginator?.remove();
  });

  it('starts the section after a one-column section on a spread', async () => {
    paginator = document.createElement('foliate-paginator') as Renderer;
    Object.assign(paginator.style, { width: '800px', height: '600px', display: 'block' });
    document.body.append(paginator);
    paginator.open(makeBook());
    const stabilized = waitFor(paginator, 'stabilized');
    await paginator.goTo({ index: 0 });
    await stabilized;

    // wait for the fill to load the text section after the cover
    const deadline = Date.now() + 10000;
    while (!paginator.getContents().some((c) => c.index === 1) && Date.now() < deadline)
      await new Promise((r) => setTimeout(r, 50));
    const text = paginator.getContents().find((c) => c.index === 1);
    expect(text).toBeDefined();
    expect(paginator.columnCount).toBe(2);

    const cover = paginator.getContents().find((c) => c.index === 0);
    const left = (doc: Document) => doc.defaultView!.frameElement!.getBoundingClientRect().left;
    const offset = left(text!.doc) - left(cover!.doc);
    // a whole number of spreads after the cover's start, not half a spread
    expect(Math.abs(offset / paginator.size - Math.round(offset / paginator.size))).toBeLessThan(
      0.01,
    );
  });
});
