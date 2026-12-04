import { z } from 'zod';
import type { SettingDef } from './settings.registry';

/**
 * Push-first channel setting (M08 US-M08-04 / US-M08-12, M16 US-M16-03). A vendor who uses the app gets the push first;
 * the WhatsApp copy follows after this many minutes if the push was not seen and the requirement is still open.
 * Urgent and critical requirements always send both at once, whatever the delay. 0 sends both at once for every
 * priority.
 */
export const PUSH_DEFS: SettingDef[] = [
  {
    key: 'channel.push.whatsappDelayMin',
    group: 'comms',
    description:
      'Push first: minutes to wait before the WhatsApp copy follows a push that was not seen (normal requirements; the requirement must still be open). Urgent and critical requirements send push and WhatsApp at once. 0 = both at once for all',
    schema: z.number().int().min(0).max(240),
    default: 5,
    scopes: ['GLOBAL'],
  },
];

export interface PushSettingValues {
  'channel.push.whatsappDelayMin': number;
}
