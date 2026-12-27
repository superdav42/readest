// Added 2026-12-26 for the Gutenberg AI fork of Readest (AGPL-3.0); see MODIFICATIONS.md.
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { ReadonlyURLSearchParams, useRouter } from 'next/navigation';

import { closeOPDSBrowser } from '@/app/opds/utils/opdsClose';
import { isLibraryFileUrl, isLibraryUrl } from '@/services/gutenbergLibrary';

const API = 'https://api.library.example';
const FILES = 'https://cdn.library.example/books';

const router = { replace: vi.fn() } as unknown as ReturnType<typeof useRouter>;
const noParams = new URLSearchParams() as unknown as ReadonlyURLSearchParams;

beforeEach(() => {
  window.__READEST_RUNTIME_CONFIG = {
    sharedLibraryOnly: true,
    featuredCatalogUrl: `${API}/rest/v1/rpc/opds?path=root`,
    libraryFilesUrl: FILES,
  };
});

afterEach(() => {
  delete window.__READEST_RUNTIME_CONFIG;
  sessionStorage.clear();
  vi.clearAllMocks();
});

describe('the library is the only source of books', () => {
  test('only feeds under the catalog base are the library', () => {
    expect(isLibraryUrl(`${API}/rest/v1/rpc/opds?path=search&lang=es&query=x`)).toBe(true);
    expect(isLibraryUrl('https://opds.example.com/feed')).toBe(false);
    // A host that merely starts with the base is another site.
    expect(isLibraryUrl(`${API}/rest/v1/rpc.evil.example/opds`)).toBe(false);
  });

  test('a link may open the catalog or a library file, and nothing else', () => {
    expect(isLibraryFileUrl(`${FILES}/0123abcd.epub`)).toBe(true);
    expect(isLibraryFileUrl(`${API}/rest/v1/rpc/opds?path=root`)).toBe(true);
    expect(isLibraryFileUrl('https://example.com/book.epub')).toBe(false);
    expect(isLibraryFileUrl(`${FILES}.evil.example/book.epub`)).toBe(false);
  });

  test('closing the catalog returns to the library, not to a list of catalogs', () => {
    sessionStorage.setItem('lastLibraryParams', 'groupBy=author&opds=true');

    closeOPDSBrowser(router, noParams);

    expect(router.replace).toHaveBeenCalledWith('/library?groupBy=author', {});
  });

  test('a standard deployment still returns to its catalog list', () => {
    window.__READEST_RUNTIME_CONFIG = {};

    closeOPDSBrowser(router, noParams);

    expect(router.replace).toHaveBeenCalledWith('/library?opds=true', {});
  });
});
