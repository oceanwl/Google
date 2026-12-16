export type AppMode =
  | 'home'
  | 'user'
  | 'calculator'
  | 'lock-screen'
  | 'search'
  | 'photos'
  | 'admin';

export type SettingTab =
  | 'lock-screen'
  | 'note'
  | 'calculator'
  | 'search'
  | 'photos'
  | 'main-page';

export interface PhotoItem {
  id: string;
  url: string;
  dateText: string;
  timeText: string;
  createdAt: number;
  label?: string;
}

export interface PhotoFolder {
  id: string;
  name: string;
  photos: PhotoItem[];
  forcedPhoto: PhotoItem | null;
}

export type SearchRedirectMode = 'search' | 'webhp' | 'custom';
export type SearchSafariBarMode = 'auto' | 'always' | 'off';

export interface SearchSettings {
  notificationTitle: string;
  notificationDelayMs: number;
  silentNotification: boolean;
  ntfyTopic: string;
  webhookUrl: string;
  redirectMode: SearchRedirectMode;
  customBaseUrl: string;
  safariBarMode: SearchSafariBarMode;
  regionLabel: string;
}

export interface SearchLogItem {
  id: string;
  query: string;
  timestamp: number;
  notified: boolean;
  relayed: boolean;
}

export interface CalculatorSettings {
  notifyEnabled: boolean;
  ntfyTopic: string;
  forceOnEquals: boolean;
  fixedSecretNumber?: number | null;
}

export interface LockScreenSettings {
  unlockMode: 'two-attempt' | 'one-attempt';
  fixedPasscode: string;
  silentNotif: boolean;
  notifDelayMs: number;
  webhookUrl: string;
  statusBarMode: 'auto' | 'show' | 'hide';
  islandMode: 'auto' | 'show' | 'hide';
  wallpaperPreset: 'starry' | 'ocean' | 'midnight' | 'custom';
  customWallpaper: string;
  recordedCode: string;
}



export interface NoteItem {
  id: string;
  title: string;
  content: string;
  updatedAt: number;
  customDateText?: string;
}

export interface NumberedListEntry {
  number: number;
  name: string;
  isTarget: boolean;
}

export interface NoteLineAnalysis {
  totalNonEmptyLines: number;
  isSpecial99List: boolean;
  targetNames: string[];
}

export interface ResolvedNoteView {
  note: NoteItem;
  isSpecial99List: boolean;
  entries: NumberedListEntry[];
}

export interface IndividualHotspotOffset {
  offsetX: number; // percentage shift
  offsetY: number; // percentage shift
  scaleX: number;  // scale factor (relative to 1.0)
  scaleY: number;  // scale factor (relative to 1.0)
}

export interface HotspotCalibration {
  offsetX: number; // global percentage shift (-40 to +40)
  offsetY: number; // global percentage shift (-40 to +40)
  scaleX: number;  // global scale (0.50 to 2.00)
  scaleY: number;  // global scale (0.50 to 2.00)
  hitboxPadding?: number; // global expansion/contraction (-10 to +25)
  individual?: Record<string, IndividualHotspotOffset>; // per-hotspot fine-tuning
}

export interface CalendarClockOverride {
  day: number;
  month: number;
}
