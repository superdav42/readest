import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';

const search = vi.hoisted(() => ({ searchCatalog: vi.fn() }));
vi.mock('@/services/gutenbergLibrary', async (orig) => ({
  ...(await orig<typeof import('@/services/gutenbergLibrary')>()),
  searchCatalog: search.searchCatalog,
  getLibrarySearchPath: () => '/opds/?url=search',
}));
vi.mock('@/hooks/useAppRouter', () => ({ useAppRouter: () => ({ push: vi.fn() }) }));

const lang = vi.hoisted(() => ({ value: 'en' }));
vi.mock('@/utils/misc', async (orig) => ({
  ...(await orig<typeof import('@/utils/misc')>()),
  getUserLang: () => lang.value,
}));
vi.mock('@/hooks/useTranslation', () => ({ useTranslation: () => (text: string) => text }));

import { getUiDirAttr } from '@/utils/rtl';
import CatalogSearchResults from '@/app/library/components/CatalogSearchResults';

describe('getUiDirAttr', () => {
  beforeEach(() => {
    lang.value = 'en';
  });

  it('is rtl for a right-to-left interface language', () => {
    lang.value = 'ar';
    expect(getUiDirAttr()).toBe('rtl');
    lang.value = 'he';
    expect(getUiDirAttr()).toBe('rtl');
  });

  it('leaves other languages alone (no attribute)', () => {
    expect(getUiDirAttr()).toBeUndefined();
    lang.value = 'fi';
    expect(getUiDirAttr()).toBeUndefined();
  });
});

describe('CatalogSearchResults', () => {
  afterEach(cleanup);

  it('lists catalog books that are not on the device, after the local ones', async () => {
    search.searchCatalog.mockResolvedValue({
      total: 2,
      hits: [
        { work_id: 1, title: 'On device', lang: 'en', cover: 'a.jpg' },
        { work_id: 2, title: 'Online only', lang: 'fr', cover: 'b.jpg' },
      ],
    });
    render(<CatalogSearchResults query='holmes' lang='en' localWorkIds={new Set([1])} />);
    expect(await screen.findByText('Online only')).toBeTruthy();
    expect(screen.queryByText('On device')).toBeNull();
    expect(screen.getByText('fr')).toBeTruthy();
    expect(search.searchCatalog).toHaveBeenCalledWith('holmes', 'en');
  });

  it('offers a retry when the catalog cannot be reached', async () => {
    search.searchCatalog.mockRejectedValue(new Error('offline'));
    render(<CatalogSearchResults query='holmes' lang='en' localWorkIds={new Set()} />);
    expect(await screen.findByText('Could not search the online catalog.')).toBeTruthy();
  });
});
