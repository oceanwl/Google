export type HotspotAction =
  | {type: 'admin'}
  | {type: 'user'}
  | {type: 'calculator'}
  | {type: 'lock-screen'}
  | {type: 'search'}
  | {type: 'photos'}
  | {type: 'clear'}
  | {type: 'digit'; digit: string}
  | {type: 'badge-first-2'}
  | {type: 'badge-last-2'}
  | {type: 'badge-static'; text: string}
  | {type: 'calendar'};

export interface HomeHotspot {
  id: string;
  label: string;
  leftPct: number;
  topPct: number;
  widthPct: number;
  heightPct: number;
  action: HotspotAction;
}

/**
 * Pixel-calibrated against Screenshot_2026-12-25_at_9.45.46_AM_deb10cc4.png (1206x2622):
 * - 4x4+ app grid: 192x192px icons (15.92% x 7.32%)
 * - Calendar (Live Date overlay, top-left): 192x192px at x=91, y=270 (7.55%, 10.30%, 15.92%, 7.32%)
 * - Setting (Settings app, Row 6 Col 2, double-tap): 192x192px at x=368, y=1775 (30.51%, 67.70%, 15.92%, 7.32%)
 * - AC (Music app, Row 6 Col 4): 192x192px at x=924, y=1775 (76.62%, 67.70%, 15.92%, 7.32%)
 * - Lock Screen (Dock bottom-right): 192x192px at x=904, y=2320 (74.96%, 88.48%, 15.92%, 7.32%)
 * - Notification bubbles:
 *   - 1st bubble (1st 2 digits) on Mail dock top-right
 *   - 2nd bubble (last 2 digits) on Messages top-right
 *   - 4th bubble ("1") on LinkedIn top-right
 *   - 5th bubble ("9") on Facebook top-right
 */
export const HOME_HOTSPOTS: HomeHotspot[] = [
  {
    id: 'calendar',
    label: 'Calendar (Live Date)',
    leftPct: 7.55,
    topPct: 10.3,
    widthPct: 15.92,
    heightPct: 7.32,
    action: {type: 'calendar'},
  },
  {
    id: 'photos',
    label: 'Photos (Photos Mode)',
    leftPct: 7.55,
    topPct: 33.26,
    widthPct: 15.92,
    heightPct: 7.32,
    action: {type: 'photos'},
  },
  {
    id: 'linkedin',
    label: 'LinkedIn (1)',
    leftPct: 30.51,
    topPct: 33.26,
    widthPct: 15.92,
    heightPct: 7.32,
    action: {type: 'digit', digit: '1'},
  },
  {
    id: 'telegram',
    label: 'Telegram (2)',
    leftPct: 53.65,
    topPct: 33.26,
    widthPct: 15.92,
    heightPct: 7.32,
    action: {type: 'digit', digit: '2'},
  },
  {
    id: 'reddit',
    label: 'Reddit (3)',
    leftPct: 76.62,
    topPct: 33.26,
    widthPct: 15.92,
    heightPct: 7.32,
    action: {type: 'digit', digit: '3'},
  },
  {
    id: 'google',
    label: 'Google (Search)',
    leftPct: 7.55,
    topPct: 44.74,
    widthPct: 15.92,
    heightPct: 7.32,
    action: {type: 'search'},
  },
  {
    id: 'youtube',
    label: 'YouTube (4)',
    leftPct: 30.51,
    topPct: 44.74,
    widthPct: 15.92,
    heightPct: 7.32,
    action: {type: 'digit', digit: '4'},
  },
  {
    id: 'whatsapp',
    label: 'WhatsApp (5)',
    leftPct: 53.65,
    topPct: 44.74,
    widthPct: 15.92,
    heightPct: 7.32,
    action: {type: 'digit', digit: '5'},
  },
  {
    id: 'google-maps',
    label: 'Google Maps (6)',
    leftPct: 76.62,
    topPct: 44.74,
    widthPct: 15.92,
    heightPct: 7.32,
    action: {type: 'digit', digit: '6'},
  },
  {
    id: 'calculator',
    label: 'Calculator (User Mode)',
    leftPct: 7.55,
    topPct: 56.22,
    widthPct: 15.92,
    heightPct: 7.32,
    action: {type: 'calculator'},
  },
  {
    id: 'app-store',
    label: 'App Store (7)',
    leftPct: 30.51,
    topPct: 56.22,
    widthPct: 15.92,
    heightPct: 7.32,
    action: {type: 'digit', digit: '7'},
  },
  {
    id: 'camera',
    label: 'Camera (8)',
    leftPct: 53.65,
    topPct: 56.22,
    widthPct: 15.92,
    heightPct: 7.32,
    action: {type: 'digit', digit: '8'},
  },
  {
    id: 'facebook',
    label: 'Facebook (9)',
    leftPct: 76.62,
    topPct: 56.22,
    widthPct: 15.92,
    heightPct: 7.32,
    action: {type: 'digit', digit: '9'},
  },
  {
    id: 'notes',
    label: 'Notes (User Mode)',
    leftPct: 7.55,
    topPct: 67.7,
    widthPct: 15.92,
    heightPct: 7.32,
    action: {type: 'user'},
  },
  {
    id: 'settings',
    label: 'Settings (Admin - Double Tap)',
    leftPct: 30.51,
    topPct: 67.7,
    widthPct: 15.92,
    heightPct: 7.32,
    action: {type: 'admin'},
  },
  {
    id: 'instagram',
    label: 'Instagram (0)',
    leftPct: 53.65,
    topPct: 67.7,
    widthPct: 15.92,
    heightPct: 7.32,
    action: {type: 'digit', digit: '0'},
  },
  {
    id: 'music',
    label: 'Music (AC)',
    leftPct: 76.62,
    topPct: 67.7,
    widthPct: 15.92,
    heightPct: 7.32,
    action: {type: 'clear'},
  },
  {
    id: 'dock-lock',
    label: 'Lock Screen (User Mode)',
    leftPct: 74.96,
    topPct: 88.48,
    widthPct: 15.92,
    heightPct: 7.32,
    action: {type: 'lock-screen'},
  },
  {
    id: 'notif-bubble-1',
    label: 'Notif Bubble 1 (1st 2)',
    leftPct: 42.37,
    topPct: 87.19,
    widthPct: 7.57,
    heightPct: 3.05,
    action: {type: 'badge-first-2'},
  },
  {
    id: 'notif-bubble-2',
    label: 'Notif Bubble 2 (Last 2)',
    leftPct: 18.91,
    topPct: 20.48,
    widthPct: 7.57,
    heightPct: 3.05,
    action: {type: 'badge-last-2'},
  },
  {
    id: 'notif-bubble-4',
    label: 'Notif Bubble 4 (1)',
    leftPct: 42.79,
    topPct: 31.96,
    widthPct: 6.62,
    heightPct: 3.05,
    action: {type: 'badge-static', text: '1'},
  },
  {
    id: 'notif-bubble-5',
    label: 'Notif Bubble 5 (9)',
    leftPct: 88.89,
    topPct: 54.92,
    widthPct: 6.62,
    heightPct: 3.05,
    action: {type: 'badge-static', text: '9'},
  },
];
