// SPDX-License-Identifier: AGPL-3.0-only
// Added 2027-01-01 for the Gutenberg AI fork of Readest; see MODIFICATIONS.md.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';

import type { DiscoverCard, DiscoverHome as HomeData } from '@/services/gutenbergLibrary';

const card = (work_id: number, title: string, extra: Partial<DiscoverCard>): DiscoverCard => ({
  work_id,
  title,
  author: 'An Author',
  kind: 'readalong',
  lang: 'en',
  url: `https://library.test/${work_id}.epub`,
  cover: `https://library.test/covers/${work_id}.jpg`,
  identifier: `id-${work_id}`,
  ...extra,
});

const home = vi.hoisted(() => ({ value: null as unknown }));
vi.mock('@/services/gutenbergLibrary', async (orig) => ({
  ...(await orig<typeof import('@/services/gutenbergLibrary')>()),
  getContentLanguage: () => 'en',
  getCachedDiscoverHome: () => home.value,
  fetchDiscoverHome: () => Promise.resolve(home.value),
  fetchRelatedBooks: () => Promise.resolve([]),
  getRequestedBooks: () => [],
}));
vi.mock('@/hooks/useAppRouter', () => ({ useAppRouter: () => ({ push: vi.fn() }) }));
vi.mock('@/hooks/useTranslation', () => ({ useTranslation: () => (text: string) => text }));
vi.mock('@/context/EnvContext', () => ({ useEnv: () => ({ appService: null }) }));
vi.mock('@/app/library/hooks/useOpenEdition', () => ({
  useOpenEdition: () => ({
    opening: null,
    setOpening: vi.fn(),
    openAttempt: 0,
    openEdition: vi.fn(),
    cancelOpening: vi.fn(),
  }),
}));

import DiscoverHome from '@/app/library/components/DiscoverHome';

describe('Discover card voice icon', () => {
  afterEach(cleanup);

  it('marks a human-read book with its own icon and a synthetic read-along with headphones', () => {
    const data: HomeData = {
      lang: 'en',
      sections: [
        {
          id: 'popular',
          kind: 'popular',
          items: [
            card(1, 'Read by a person', { voice: { kind: 'human', label: 'LibriVox volunteers' } }),
            card(2, 'Synthetic voice', { voice: { kind: 'ai', label: 'AI narration' } }),
            card(3, 'No voice named', { voice: null }),
            card(4, 'Text only', { kind: 'translation' }),
          ],
        },
      ],
    };
    home.value = data;
    render(<DiscoverHome libraryBooks={[]} />);

    const human = screen.getByRole('button', { name: 'Read by a person, An Author, Human-read' });
    const humanBadge = human.querySelector('[data-voice]');
    expect(humanBadge?.getAttribute('data-voice')).toBe('human');
    expect(humanBadge?.getAttribute('title')).toBe('Human-read');
    expect(humanBadge?.querySelector('svg')).toBeTruthy();
    // The words are in the tooltip and the accessible name, never on the cover: they do not fit
    // a phone cover in half the languages.
    expect(human.textContent).not.toContain('Human-read');

    for (const title of ['Synthetic voice', 'No voice named']) {
      const synthetic = screen.getByRole('button', { name: `${title}, An Author` });
      const badge = synthetic.querySelector('[data-voice]');
      expect(badge?.getAttribute('data-voice')).toBe('synthetic');
      expect(badge?.getAttribute('title')).toBe('Read-along');
      expect(badge?.innerHTML).not.toBe(humanBadge?.innerHTML);
    }

    const text = screen.getByRole('button', { name: 'Text only, An Author' });
    expect(text.querySelector('[data-voice]')).toBeNull();
  });
});
