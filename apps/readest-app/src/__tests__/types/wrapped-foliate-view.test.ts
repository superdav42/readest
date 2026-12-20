import { describe, expect, it, vi } from 'vitest';
import { wrappedFoliateView, type FoliateView } from '@/types/view';

function makeFakeView(goToImpl: (href: string) => Promise<void>) {
  const el = document.createElement('div') as unknown as FoliateView;
  el.addAnnotation = vi.fn() as unknown as FoliateView['addAnnotation'];
  el.goTo = goToImpl as unknown as FoliateView['goTo'];
  return el;
}

describe('wrappedFoliateView goTo events', () => {
  it('dispatches navigate-start before and navigate-end after goTo resolves', async () => {
    const order: string[] = [];
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const view = makeFakeView(() => gate);
    view.addEventListener('navigate-start', () => order.push('start'));
    view.addEventListener('navigate-end', () => order.push('end'));
    const wrapped = wrappedFoliateView(view);
    const nav = wrapped.goTo('5');
    expect(order).toEqual(['start']); // start fired synchronously, end pending
    release();
    await nav;
    expect(order).toEqual(['start', 'end']);
  });

  it('dispatches navigate-end even when goTo rejects', async () => {
    const order: string[] = [];
    const view = makeFakeView(() => Promise.reject(new Error('nav failed')));
    view.addEventListener('navigate-start', () => order.push('start'));
    view.addEventListener('navigate-end', () => order.push('end'));
    const wrapped = wrappedFoliateView(view);
    await expect(wrapped.goTo('5')).rejects.toThrow('nav failed');
    expect(order).toEqual(['start', 'end']);
  });
});

describe('wrappedFoliateView getCFI', () => {
  // #228: a page that starts at a table's cfi-skip scroll wrapper was saved as
  // the wrapper's parent, which reopens at the parent's (earlier) start.
  it('starts a range at a cfi-skip wrapper on the wrapped table', () => {
    document.body.innerHTML =
      '<div class="blk"><div class="scroll-wrapper" cfi-skip=""><!-- c --><table><tr><td>Ruskin House</td></tr></table></div></div>';
    const wrapper = document.querySelector('.scroll-wrapper')!;
    const table = document.querySelector('table')!;
    const range = document.createRange();
    range.setStart(wrapper, 0);
    range.setEnd(table.querySelector('td')!.firstChild!, 6);

    let seen: Range | undefined;
    const view = makeFakeView(() => Promise.resolve());
    view.getCFI = (_index: number, r?: Range) => {
      seen = r;
      return 'cfi';
    };
    wrappedFoliateView(view).getCFI(0, range);

    expect(seen?.startContainer).toBe(table);
    expect(seen?.startOffset).toBe(0);
    expect(seen?.endOffset).toBe(6);
    expect(range.startContainer).toBe(wrapper); // the caller's range is untouched
  });
});
