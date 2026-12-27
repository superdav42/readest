// SPDX-License-Identifier: AGPL-3.0-only
// Added 2026-11-23 for the Gutenberg AI fork of Readest; see MODIFICATIONS.md.
import type { SystemSettings } from '@/types/settings';

export type ListeningSettings = NonNullable<SystemSettings['listening']>;

export const readListeningSettings = (
  stored: SystemSettings['listening'],
): Required<ListeningSettings> => ({
  deleteWhenFinished: stored?.deleteWhenFinished ?? true,
});
