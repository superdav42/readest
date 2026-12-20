// SPDX-License-Identifier: AGPL-3.0-only
// Added 2026-12-20 for the Gutenberg AI fork of Readest; see MODIFICATIONS.md.
//
// Project Gutenberg catalogue titles kept the MARC subtitle code "$b" ("The silent Baltic : $b or,
// Detained near Kiel"), and the library's catalog feed served them until it was cleaned (gutenberg-ai
// migration 0560). Same rule as the pipeline's fetch.clean_title, limited to "$b", the only code
// those titles carry.

const MARC_SUBTITLE = /\s*\$b(?=[\s:;,$]|$)/;

/** True when a title still carries the MARC subtitle code. */
export const hasMarcCode = (title: string): boolean => MARC_SUBTITLE.test(title);

/**
 * The title without the MARC subtitle code ("The silent Baltic: or, Detained near Kiel"). A title
 * without one is returned unchanged.
 */
export const cleanMarcTitle = (title: string): string => {
  if (!hasMarcCode(title)) return title;
  return title
    .replace(new RegExp(MARC_SUBTITLE.source, 'g'), '')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/[ \t]+([:;])/g, '$1')
    .trim();
};
