import { describe, expect, it, vi } from 'vitest';
import { languageLabel } from '@/services/gutenbergLibrary';

const languages = [
  { code: 'en', name: 'English', available: 0, narration: true },
  { code: 'fr', name: 'Français', available: 3, narration: false },
];

describe('languageLabel', () => {
  it('uses the catalog name when listed', () => {
    expect(languageLabel('fr', languages)).toBe('Français');
  });

  it('falls back to the browser language name when not listed', () => {
    expect(languageLabel('de', languages)).toBe('Deutsch');
  });

  it('falls back to the browser language name for an empty list', () => {
    expect(languageLabel('en', [])).toBe('English');
  });

  it("uses the app's own name when the browser only knows the code", () => {
    // What Chrome answers for Tibetan.
    const of = vi.spyOn(Intl.DisplayNames.prototype, 'of').mockImplementation((code) => code);
    try {
      expect(languageLabel('bo', [])).toBe('བོད་སྐད་');
      expect(languageLabel('bo', [{ ...languages[0]!, code: 'bo', name: 'bo' }])).toBe('བོད་སྐད་');
      expect(languageLabel('xx', [])).toBe('xx');
    } finally {
      of.mockRestore();
    }
  });
});
