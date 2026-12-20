// Modified 2026-12-19 for the Gutenberg AI fork of Readest; see MODIFICATIONS.md: every
// translated string names the deployment (brandText), except the credit to Readest itself.
import '@/i18n/i18n';
import { useCallback } from 'react';
import { useTranslation as _useTranslation } from 'react-i18next';
import { brandText } from '@/utils/brandText';

export type TranslationFunc = (key: string, options?: Record<string, number | string>) => string;

/** Strings about upstream Readest itself, which keep its name under any deployment name. */
const UPSTREAM_KEYS = new Set(['Based on Readest']);

/**
 * Brand the translated template only: caller values (a book titled "Readest Guide") are kept.
 * String values are passed as placeholders, branded around, then put back.
 */
const branded = (translate: (options: object) => string, options: object): string => {
  const values: string[] = [];
  const masked: Record<string, unknown> = {};
  for (const [name, value] of Object.entries(options as Record<string, unknown>)) {
    if (typeof value === 'string') {
      masked[name] = `\u0000${values.length}\u0000`;
      values.push(value);
    } else {
      masked[name] = value;
    }
  }
  return brandText(translate(masked)).replace(/\u0000(\d+)\u0000/g, (_m, i) => values[Number(i)]!);
};

export const useTranslation = (namespace: string = 'translation') => {
  const { t } = _useTranslation(namespace);

  return useCallback(
    (key: string, options: object = {}) => {
      const translate = (values: object) => t(key, { defaultValue: key, ...values }) as string;
      return UPSTREAM_KEYS.has(key) ? translate(options) : branded(translate, options);
    },
    [t],
  );
};
