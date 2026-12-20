// Modified 2026-12-19 for the Gutenberg AI fork of Readest; see MODIFICATIONS.md: every
// translated string names the deployment (brandText), except the credit to Readest itself.
import '@/i18n/i18n';
import { useCallback } from 'react';
import { useTranslation as _useTranslation } from 'react-i18next';
import { brandText } from '@/utils/brandText';

export type TranslationFunc = (key: string, options?: Record<string, number | string>) => string;

/** Strings about upstream Readest itself, which keep its name under any deployment name. */
const UPSTREAM_KEYS = new Set(['Based on Readest']);

export const useTranslation = (namespace: string = 'translation') => {
  const { t } = _useTranslation(namespace);

  return useCallback(
    (key: string, options = {}) => {
      const text = t(key, { defaultValue: key, ...options });
      return UPSTREAM_KEYS.has(key) ? text : brandText(text);
    },
    [t],
  );
};
