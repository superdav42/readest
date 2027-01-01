// SPDX-License-Identifier: AGPL-3.0-only
// Added 2027-01-01 for the Gutenberg AI fork of Readest; see MODIFICATIONS.md.
import { TRANSLATED_LANGS } from '@/services/constants';

/**
 * Name of a language, written in `uiLang`. A browser without a name for it answers with the code
 * itself (Chrome does for Tibetan): then the app's own name for that language, else the code.
 */
export const languageName = (code: string, uiLang: string): string => {
  let name: string | undefined;
  try {
    name = new Intl.DisplayNames([uiLang], { type: 'language' }).of(code);
  } catch {
    // Not a language code the browser accepts.
  }
  if (name && name !== code) return name;
  return (TRANSLATED_LANGS as Record<string, string>)[code] ?? code;
};
