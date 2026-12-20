// SPDX-License-Identifier: AGPL-3.0-only
// Added 2026-12-20 for the Gutenberg AI fork of Readest; see MODIFICATIONS.md.
//
// Project Gutenberg catalogue titles kept MARC subfield codes ("The silent Baltic : $b or, Detained
// near Kiel"), and the library's catalog feed served them until it was cleaned (gutenberg-ai
// migration 0560). Same rule as the pipeline's fetch.clean_title.

const MARC_CODE = /\s*\$[a-z](?=[\s:;,]|$)/g;

/** True when a title still carries a MARC subfield code. */
export const hasMarcCode = (title: string): boolean => /\$[a-z](?=[\s:;,]|$)/.test(title);

/** The title without MARC subfield codes ("The silent Baltic: or, Detained near Kiel"). */
export const cleanMarcTitle = (title: string): string =>
  title
    .replace(MARC_CODE, '')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/[ \t]+([:;])/g, '$1')
    .trim();
