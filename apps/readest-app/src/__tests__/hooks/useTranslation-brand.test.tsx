// Added 2026-12-19 for the Gutenberg AI fork of Readest; see MODIFICATIONS.md.
import { renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const load = async () => {
  vi.resetModules();
  vi.stubEnv('NEXT_PUBLIC_APP_NAME', 'Librebooks');
  const { useTranslation } = await import('@/hooks/useTranslation');
  return renderHook(() => useTranslation()).result.current;
};

describe('useTranslation under a deployment name', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('names the deployment in a translated string', async () => {
    const _ = await load();
    expect(_('Go to Readest')).toBe('Go to Librebooks');
  });

  it('keeps interpolated values as given', async () => {
    const _ = await load();
    expect(_('Downloading {{title}}', { title: 'Readest Guide' })).toBe(
      'Downloading Readest Guide',
    );
  });

  it('keeps the credit to upstream Readest', async () => {
    const _ = await load();
    expect(_('Based on Readest')).toBe('Based on Readest');
  });
});
