import {
  ANIMALS_LIST_NOTE,
  DEFAULT_APP_LIBRARY_SCREENSHOT_PATH,
  DEFAULT_NOTES,
  DEFAULT_SCREENSHOT_PATH,
  DEFAULT_WIDGET_SCREENSHOT_PATH,
  VEHICLES_LIST_NOTE,
  WEEKLY_GROCERIES_CONTENT,
  WEEKLY_GROCERIES_LIST_NOTE,
} from '../data/defaultNotes';
import {
  BOOKS_FOLDER,
  DEFAULT_PHOTO_FOLDERS,
  DREAM_DESTINATIONS_FOLDER,
  GROCERY_SHOPPING_FOLDER,
} from '../data/defaultPhotos';
import {HOME_HOTSPOTS, type HomeHotspot} from '../data/hotspots';
import {
  type CalculatorSettings,
  type CalendarClockOverride,
  type HotspotCalibration,
  type LockScreenSettings,
  type NoteItem,
  type NotificationRelaySettings,
  type PhotoFolder,
  type SearchLogItem,
  type SearchSettings,
} from '../types';

export const GOOGLE_SEARCH_BASE_URL =
  'https://www.google.com/search?sca_esv=77ddc474763eb8ac&output=search&tbm=isch&tbo=u&sa=X&ved=2ahUKEwjPqqPgkbyYAxW8SGwGHUw_FDcQ0tQDKAF6BAgBEAQ';

export const GOOGLE_WEBHP_BASE_URL =
  'https://www.google.com/webhp?sca_esv=77ddc474763eb8ac&output=search&tbm=isch&tbo=u&sa=X&ved=2ahUKEwjPqqPgkbyYAxW8SGwGHUw_FDcQ0tQDKAF6BAgBEAQ';

export const DEFAULT_NOTIFICATION_RELAY_SETTINGS: NotificationRelaySettings = {
  silentNotificationEnabled: true,
  telegramRelayEnabled: true,
  telegramBotToken: '',
  telegramChatId: '',
};

export const DEFAULT_SEARCH_SETTINGS: SearchSettings = {
  redirectMode: 'search',
  customBaseUrl: GOOGLE_SEARCH_BASE_URL,
  safariBarMode: 'auto',
  regionLabel: 'Singapore',
};

export function buildImageSearchUrl(
  query: string,
  settings: SearchSettings,
  isWebTab = false,
): string {
  const trimmed = query.trim();
  if (isWebTab) {
    return `https://www.google.com/search?q=${encodeURIComponent(trimmed)}`;
  }

  let base = GOOGLE_SEARCH_BASE_URL;
  if (settings.redirectMode === 'webhp') {
    base = GOOGLE_WEBHP_BASE_URL;
  } else if (
    settings.redirectMode === 'custom' &&
    settings.customBaseUrl.trim()
  ) {
    base = settings.customBaseUrl.trim();
  }

  const separator = base.includes('?') ? '&' : '?';
  return `${base}${separator}q=${encodeURIComponent(trimmed)}`;
}

export const DEFAULT_CALCULATOR_SETTINGS: CalculatorSettings = {
  forceOnEquals: true,
  fixedSecretNumber: null,
};

export const DEFAULT_LOCK_SCREEN_SETTINGS: LockScreenSettings = {
  unlockMode: 'two-attempt',
  fixedPasscode: '',
  statusBarMode: 'auto',
  islandMode: 'auto',
  wallpaperPreset: 'starry',
  customWallpaper: '',
  recordedCode: '',
};

const NOTES_KEY = 'notes_pwa_list_notes_v1';
const CALIBRATION_KEY = 'notes_pwa_hotspot_calibration_v1';
const HOTSPOTS_KEY = 'notes_pwa_hotspots_v1';
const SCREENSHOT_FALLBACK_KEY = 'notes_pwa_screenshot_fallback_v1';
const WIDGET_SCREENSHOT_FALLBACK_KEY = 'notes_pwa_widget_screenshot_fallback_v1';
const APP_LIBRARY_FALLBACK_KEY = 'notes_pwa_app_library_fallback_v1';
const NOTIFICATION_RELAY_SETTINGS_KEY = 'notes_pwa_notification_relay_settings_v1';
const CALCULATOR_SETTINGS_KEY = 'notes_pwa_calculator_settings_v2';
const LOCK_SCREEN_SETTINGS_KEY = 'notes_pwa_lock_screen_settings_v2';
const SEARCH_SETTINGS_KEY = 'notes_pwa_search_settings_v1';
const SEARCH_LOG_KEY = 'notes_pwa_search_log_v1';
const BADGE_SIZE_MIGRATED_KEY = 'notes_pwa_badge_size_v2';
const HOTSPOTS_GRID_MIGRATED_KEY = 'notes_pwa_hotspots_grid_v7';
const CALIBRATION_RESET_KEY = 'notes_pwa_calibration_reset_v4';
const BADGE_POS_MIGRATED_KEY = 'notes_pwa_badge_pos_v6';
const CALENDAR_CLOCK_KEY = 'notes_pwa_calendar_clock_v1';
const AC_CLEARS_LOCK_BADGES_KEY = 'notes_pwa_ac_clears_lock_badges_v1';
const ACTIVE_PHOTO_FOLDER_KEY = 'notes_pwa_active_photo_folder_v1';
const HOTSPOTS_SETTINGS_MUSIC_V8_KEY = 'notes_pwa_hotspots_settings_music_v8';
const CALIBRATION_SETTINGS_MUSIC_V8_KEY = 'notes_pwa_cal_settings_music_v8';

export function loadAcClearsLockBadges(): boolean {
  try {
    const raw = localStorage.getItem(AC_CLEARS_LOCK_BADGES_KEY);
    if (raw !== null) {
      return raw === 'true';
    }
  } catch {
    // Ignore
  }
  return true; // Default is on
}

export function saveAcClearsLockBadges(enabled: boolean): void {
  try {
    localStorage.setItem(AC_CLEARS_LOCK_BADGES_KEY, String(enabled));
  } catch {
    // Ignore
  }
}

const DB_NAME = 'notes_pwa_assets_db';
const STORE_NAME = 'assets';
const SCREENSHOT_RECORD_KEY = 'homescreen_screenshot';
const WIDGET_SCREENSHOT_RECORD_KEY = 'widget_page_screenshot_v1';
const APP_LIBRARY_RECORD_KEY = 'app_library_screenshot_v1';

export const DEFAULT_CALIBRATION: HotspotCalibration = {
  offsetX: 0,
  offsetY: 0,
  scaleX: 1,
  scaleY: 1,
  hitboxPadding: 0,
  individual: {},
};

export function loadHotspots(): HomeHotspot[] {
  try {
    const raw = localStorage.getItem(HOTSPOTS_KEY);
    if (!raw) {
      localStorage.setItem(HOTSPOTS_SETTINGS_MUSIC_V8_KEY, '1');
      return HOME_HOTSPOTS;
    }
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      let changed = false;
      // Ensure core newly added hotspots (calculator, dock-lock) are seamlessly merged
      const existingIds = new Set(parsed.map((h: HomeHotspot) => h.id));
      const missing = HOME_HOTSPOTS.filter((h) => !existingIds.has(h.id));
      let result: HomeHotspot[] =
        missing.length > 0 ? [...parsed, ...missing] : parsed;
      if (missing.length > 0) changed = true;

      // Ensure google hotspot is mapped to search on row 4 col 1
      const g = result.find((h) => h.id === 'google');
      if (g && (g.action.type !== 'search' || g.leftPct > 10)) {
        result = result.map((h) => {
          if (h.id === 'google') {
            return {
              ...h,
              label: 'Google (Search)',
              leftPct: 7.55,
              topPct: 44.74,
              widthPct: 15.92,
              heightPct: 7.32,
              action: {type: 'search'},
            };
          }
          return h;
        });
        changed = true;
      }

      // If app-store or facebook are missing, sync from HOME_HOTSPOTS
      const hasAppStore = result.some((h) => h.id === 'app-store');
      const hasFacebook = result.some((h) => h.id === 'facebook');
      if (!hasAppStore || !hasFacebook) {
        const missingDefs = HOME_HOTSPOTS.filter(
          (dh) => !result.some((rh) => rh.id === dh.id),
        );
        if (missingDefs.length > 0) {
          result = [...result, ...missingDefs];
          changed = true;
        }
      }

      // Ensure Photos app hotspot is mapped to {type: 'photos'} at Row 3 Col 1
      // and Reddit is mapped to {type: 'digit', digit: '3'} at Row 3 Col 4
      const photosHotspot = result.find((h) => h.id === 'photos');
      const hasReddit = result.some((h) => h.id === 'reddit');
      if (
        !photosHotspot ||
        photosHotspot.action.type !== 'photos' ||
        photosHotspot.leftPct > 10 ||
        !hasReddit
      ) {
        result = result.map((h) => {
          if (h.id === 'photos') {
            return {
              ...h,
              label: 'Photos (Photos Mode)',
              leftPct: 7.55,
              topPct: 33.26,
              widthPct: 15.92,
              heightPct: 7.32,
              action: {type: 'photos' as const},
            };
          }
          return h;
        });
        if (!result.some((h) => h.id === 'photos')) {
          result.push({
            id: 'photos',
            label: 'Photos (Photos Mode)',
            leftPct: 7.55,
            topPct: 33.26,
            widthPct: 15.92,
            heightPct: 7.32,
            action: {type: 'photos'},
          });
        }
        if (!result.some((h) => h.id === 'reddit')) {
          result.push({
            id: 'reddit',
            label: 'Reddit (3)',
            leftPct: 76.62,
            topPct: 33.26,
            widthPct: 15.92,
            heightPct: 7.32,
            action: {type: 'digit', digit: '3'},
          });
        }
        changed = true;
      }

      // One-time v8 migration: remove HiHello QR admin, map Settings (double-tap) to admin,
      // map Music to AC clear, and add live Calendar overlay box at top-left
      if (!localStorage.getItem(HOTSPOTS_SETTINGS_MUSIC_V8_KEY)) {
        localStorage.setItem(HOTSPOTS_SETTINGS_MUSIC_V8_KEY, '1');
        result = result.filter((h) => h.id !== 'qr-admin');

        const settingsDef: HomeHotspot = {
          id: 'settings',
          label: 'Settings (Admin - Double Tap)',
          leftPct: 30.51,
          topPct: 67.7,
          widthPct: 15.92,
          heightPct: 7.32,
          action: {type: 'admin'},
        };
        const musicDef: HomeHotspot = {
          id: 'music',
          label: 'Music (AC)',
          leftPct: 76.62,
          topPct: 67.7,
          widthPct: 15.92,
          heightPct: 7.32,
          action: {type: 'clear'},
        };
        const calendarDef: HomeHotspot = {
          id: 'calendar',
          label: 'Calendar (Live Date)',
          leftPct: 7.55,
          topPct: 10.3,
          widthPct: 15.92,
          heightPct: 7.32,
          action: {type: 'calendar'},
        };

        if (result.some((h) => h.id === 'settings')) {
          result = result.map((h) => (h.id === 'settings' ? settingsDef : h));
        } else {
          result = [...result, settingsDef];
        }
        if (result.some((h) => h.id === 'music')) {
          result = result.map((h) => (h.id === 'music' ? musicDef : h));
        } else {
          result = [...result, musicDef];
        }
        if (result.some((h) => h.id === 'calendar')) {
          result = result.map((h) => (h.id === 'calendar' ? calendarDef : h));
        } else {
          result = [calendarDef, ...result];
        }
        changed = true;
      }

      // Ensure removed targets (dock-safari, WhatsApp notif-bubble-3) are pruned from saved storage
      if (
        result.some(
          (h) => h.id === 'dock-safari' || h.id === 'notif-bubble-3',
        )
      ) {
        result = result.filter(
          (h) => h.id !== 'dock-safari' && h.id !== 'notif-bubble-3',
        );
        changed = true;
      }

      if (changed) {
        saveHotspots(result);
      }
      return result;
    }
  } catch {
    // Fallback to defaults if storage is corrupt or blocked
  }
  return HOME_HOTSPOTS;
}

export function saveHotspots(hotspots: HomeHotspot[]): void {
  try {
    localStorage.setItem(HOTSPOTS_KEY, JSON.stringify(hotspots));
  } catch {
    // Ignore errors
  }
}

export function loadNotificationRelaySettings(): NotificationRelaySettings {
  try {
    const raw = localStorage.getItem(NOTIFICATION_RELAY_SETTINGS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<NotificationRelaySettings>;
      return {
        silentNotificationEnabled:
          typeof parsed.silentNotificationEnabled === 'boolean'
            ? parsed.silentNotificationEnabled
            : DEFAULT_NOTIFICATION_RELAY_SETTINGS.silentNotificationEnabled,
        telegramRelayEnabled:
          typeof parsed.telegramRelayEnabled === 'boolean'
            ? parsed.telegramRelayEnabled
            : DEFAULT_NOTIFICATION_RELAY_SETTINGS.telegramRelayEnabled,
        telegramBotToken:
          typeof parsed.telegramBotToken === 'string'
            ? parsed.telegramBotToken
            : '',
        telegramChatId:
          typeof parsed.telegramChatId === 'string' ? parsed.telegramChatId : '',
      };
    }

    // One-time migration from legacy per-segment settings
    const migrated: NotificationRelaySettings = {
      ...DEFAULT_NOTIFICATION_RELAY_SETTINGS,
    };
    const rawSearch = localStorage.getItem(SEARCH_SETTINGS_KEY);
    if (rawSearch) {
      const parsedSearch = JSON.parse(rawSearch) as Record<string, unknown>;
      if (typeof parsedSearch.silentNotification === 'boolean') {
        migrated.silentNotificationEnabled = parsedSearch.silentNotification;
      }
      if (typeof parsedSearch.telegramEnabled === 'boolean') {
        migrated.telegramRelayEnabled = parsedSearch.telegramEnabled;
      }
      if (typeof parsedSearch.telegramBotToken === 'string') {
        migrated.telegramBotToken = parsedSearch.telegramBotToken;
      }
      if (typeof parsedSearch.telegramChatId === 'string') {
        migrated.telegramChatId = parsedSearch.telegramChatId;
      }
    } else {
      const rawLock = localStorage.getItem(LOCK_SCREEN_SETTINGS_KEY);
      if (rawLock) {
        const parsedLock = JSON.parse(rawLock) as Record<string, unknown>;
        if (typeof parsedLock.silentNotif === 'boolean') {
          migrated.silentNotificationEnabled = parsedLock.silentNotif;
        }
      }
    }
    saveNotificationRelaySettings(migrated);
    return migrated;
  } catch {
    // Ignore
  }
  return DEFAULT_NOTIFICATION_RELAY_SETTINGS;
}

export function saveNotificationRelaySettings(
  settings: NotificationRelaySettings,
): void {
  try {
    localStorage.setItem(
      NOTIFICATION_RELAY_SETTINGS_KEY,
      JSON.stringify(settings),
    );
  } catch {
    // Ignore
  }
}

export function loadCalculatorSettings(): CalculatorSettings {
  try {
    const raw = localStorage.getItem(CALCULATOR_SETTINGS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        forceOnEquals:
          typeof parsed.forceOnEquals === 'boolean'
            ? parsed.forceOnEquals
            : DEFAULT_CALCULATOR_SETTINGS.forceOnEquals,
        fixedSecretNumber:
          typeof parsed.fixedSecretNumber === 'number'
            ? parsed.fixedSecretNumber
            : null,
      };
    }
  } catch {
    // Ignore
  }
  return DEFAULT_CALCULATOR_SETTINGS;
}

export function saveCalculatorSettings(settings: CalculatorSettings): void {
  try {
    localStorage.setItem(CALCULATOR_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore
  }
}

export function loadLockScreenSettings(): LockScreenSettings {
  try {
    const raw = localStorage.getItem(LOCK_SCREEN_SETTINGS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<LockScreenSettings>;
      return {
        unlockMode:
          parsed.unlockMode === 'one-attempt' ||
          parsed.unlockMode === 'two-attempt'
            ? parsed.unlockMode
            : DEFAULT_LOCK_SCREEN_SETTINGS.unlockMode,
        fixedPasscode:
          typeof parsed.fixedPasscode === 'string' ? parsed.fixedPasscode : '',
        statusBarMode:
          parsed.statusBarMode === 'auto' ||
          parsed.statusBarMode === 'show' ||
          parsed.statusBarMode === 'hide'
            ? parsed.statusBarMode
            : DEFAULT_LOCK_SCREEN_SETTINGS.statusBarMode,
        islandMode:
          parsed.islandMode === 'auto' ||
          parsed.islandMode === 'show' ||
          parsed.islandMode === 'hide'
            ? parsed.islandMode
            : DEFAULT_LOCK_SCREEN_SETTINGS.islandMode,
        wallpaperPreset:
          parsed.wallpaperPreset === 'starry' ||
          parsed.wallpaperPreset === 'ocean' ||
          parsed.wallpaperPreset === 'midnight' ||
          parsed.wallpaperPreset === 'custom'
            ? parsed.wallpaperPreset
            : DEFAULT_LOCK_SCREEN_SETTINGS.wallpaperPreset,
        customWallpaper:
          typeof parsed.customWallpaper === 'string'
            ? parsed.customWallpaper
            : '',
        recordedCode:
          typeof parsed.recordedCode === 'string' ? parsed.recordedCode : '',
      };
    }
  } catch {
    // Ignore
  }
  return DEFAULT_LOCK_SCREEN_SETTINGS;
}

export function saveLockScreenSettings(settings: LockScreenSettings): void {
  try {
    localStorage.setItem(LOCK_SCREEN_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore
  }
}

export function loadSearchSettings(): SearchSettings {
  try {
    const raw = localStorage.getItem(SEARCH_SETTINGS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SearchSettings>;
      return {
        redirectMode:
          parsed.redirectMode === 'search' ||
          parsed.redirectMode === 'webhp' ||
          parsed.redirectMode === 'custom'
            ? parsed.redirectMode
            : DEFAULT_SEARCH_SETTINGS.redirectMode,
        customBaseUrl:
          typeof parsed.customBaseUrl === 'string'
            ? parsed.customBaseUrl
            : DEFAULT_SEARCH_SETTINGS.customBaseUrl,
        safariBarMode:
          parsed.safariBarMode === 'auto' ||
          parsed.safariBarMode === 'always' ||
          parsed.safariBarMode === 'off'
            ? parsed.safariBarMode
            : DEFAULT_SEARCH_SETTINGS.safariBarMode,
        regionLabel:
          typeof parsed.regionLabel === 'string'
            ? parsed.regionLabel
            : DEFAULT_SEARCH_SETTINGS.regionLabel,
      };
    }
  } catch {
    // Ignore
  }
  return DEFAULT_SEARCH_SETTINGS;
}

export function saveSearchSettings(settings: SearchSettings): void {
  try {
    localStorage.setItem(SEARCH_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore
  }
}

export function loadSearchLog(): SearchLogItem[] {
  try {
    const raw = localStorage.getItem(SEARCH_LOG_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // Ignore
  }
  return [];
}

export function saveSearchLog(items: SearchLogItem[]): void {
  try {
    localStorage.setItem(SEARCH_LOG_KEY, JSON.stringify(items));
  } catch {
    // Ignore
  }
}

export function loadCalendarClockOverride(): CalendarClockOverride | null {
  try {
    const raw = localStorage.getItem(CALENDAR_CLOCK_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed.day === 'number' &&
      typeof parsed.month === 'number' &&
      parsed.month >= 1 &&
      parsed.month <= 12 &&
      parsed.day >= 1 &&
      parsed.day <= 31
    ) {
      return {day: parsed.day, month: parsed.month};
    }
  } catch {
    // Ignore
  }
  return null;
}

export function saveCalendarClockOverride(
  override: CalendarClockOverride | null,
): void {
  try {
    if (override) {
      localStorage.setItem(CALENDAR_CLOCK_KEY, JSON.stringify(override));
    } else {
      localStorage.removeItem(CALENDAR_CLOCK_KEY);
    }
  } catch {
    // Ignore
  }
}



const OBJECTS_NOTE_MIGRATED_KEY = 'notes_pwa_objects_note_v1';
const ANIMALS_NOTE_MIGRATED_KEY = 'notes_pwa_animals_note_v2';
const VEHICLES_NOTE_MIGRATED_KEY = 'notes_pwa_vehicles_note_v1';
const NOTES_REORDER_AND_CONTENT_V4_KEY = 'notes_pwa_notes_reorder_content_v4';
const REMOVE_PHOTOS_NOTE_V5_KEY = 'notes_pwa_remove_photos_note_v5';
const WEEKLY_GROCERIES_EGG_FORCED_V1_KEY =
  'notes_pwa_weekly_groceries_egg_forced_v1';

export function loadNotes(): NoteItem[] {
  try {
    const raw = localStorage.getItem(NOTES_KEY);
    if (!raw) {
      localStorage.setItem(NOTES_KEY, JSON.stringify(DEFAULT_NOTES));
      localStorage.setItem(OBJECTS_NOTE_MIGRATED_KEY, '1');
      localStorage.setItem(ANIMALS_NOTE_MIGRATED_KEY, '1');
      localStorage.setItem(VEHICLES_NOTE_MIGRATED_KEY, '1');
      localStorage.setItem(NOTES_REORDER_AND_CONTENT_V4_KEY, '1');
      localStorage.setItem(REMOVE_PHOTOS_NOTE_V5_KEY, '1');
      localStorage.setItem(WEEKLY_GROCERIES_EGG_FORCED_V1_KEY, '1');
      return DEFAULT_NOTES;
    }
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      let updated: NoteItem[] = parsed;
      let changed = false;

      if (!localStorage.getItem(NOTES_REORDER_AND_CONTENT_V4_KEY)) {
        localStorage.setItem(NOTES_REORDER_AND_CONTENT_V4_KEY, '1');

        // 1. Remove "Dream Destinations" and "Fruits and Vegetable(s)"
        const beforeCount = updated.length;
        updated = updated.filter((n: NoteItem) => {
          const t = (n.title || '').trim().toLowerCase();
          if (n.id === 'note-dream-destinations' || t === 'dream destinations') {
            return false;
          }
          if (
            n.id === 'note-fruits-vegetable-list' ||
            t.includes('fruits and vegetable')
          ) {
            return false;
          }
          return true;
        });
        if (updated.length !== beforeCount) changed = true;

        // 2. Rename "Objects" note to "Photos"
        updated = updated.map((n: NoteItem) => {
          if (
            n.id === 'note-objects-list' ||
            (n.title || '').trim().toLowerCase() === 'objects'
          ) {
            changed = true;
            return {...n, title: 'Photos'};
          }
          return n;
        });

        // 3. Replace content of "Weekly Groceries" with 52 items
        let hasGroceries = false;
        updated = updated.map((n: NoteItem) => {
          if (
            n.id === 'note-weekly-groceries' ||
            (n.title || '').trim().toLowerCase() === 'weekly groceries'
          ) {
            hasGroceries = true;
            changed = true;
            return {
              ...n,
              title: 'Weekly Groceries',
              content: WEEKLY_GROCERIES_CONTENT,
            };
          }
          return n;
        });

        if (!hasGroceries) {
          updated.push(WEEKLY_GROCERIES_LIST_NOTE);
          changed = true;
        }
      }

      if (!localStorage.getItem(REMOVE_PHOTOS_NOTE_V5_KEY)) {
        localStorage.setItem(REMOVE_PHOTOS_NOTE_V5_KEY, '1');
        const beforeCount = updated.length;
        updated = updated.filter((n: NoteItem) => {
          const t = (n.title || '').trim().toLowerCase();
          return (
            n.id !== 'note-objects-list' && t !== 'photos' && t !== 'photo'
          );
        });
        if (updated.length !== beforeCount) {
          changed = true;
        }
      }

      if (!localStorage.getItem(WEEKLY_GROCERIES_EGG_FORCED_V1_KEY)) {
        localStorage.setItem(WEEKLY_GROCERIES_EGG_FORCED_V1_KEY, '1');
        updated = updated.map((n: NoteItem) => {
          if (
            n.id !== 'note-weekly-groceries' &&
            (n.title || '').trim().toLowerCase() !== 'weekly groceries'
          ) {
            return n;
          }
          const lines = n.content.split(/\r?\n/);
          let foundEgg = false;
          const nextLines = lines.map((line) => {
            const cleaned = line
              .trim()
              .replace(/(?:^|\s)#\s*\d+(?:\s|$)/g, ' ')
              .replace(/(?:^|\s)\d+\s*#(?:\s|$)/g, ' ')
              .replace(/\s*#+\s*$/, '')
              .replace(/^#+\s+/, '')
              .replace(/\s+#(?=\s|$)/g, ' ')
              .trim();
            if (/^eggs?$/i.test(cleaned)) {
              foundEgg = true;
              return `${cleaned}#`;
            }
            return cleaned;
          });
          if (!foundEgg) {
            nextLines.push('Eggs#');
          }
          const nextContent = nextLines.join('\n');
          if (nextContent !== n.content) {
            changed = true;
            return {...n, content: nextContent};
          }
          return n;
        });
      }

      if (changed) {
        saveNotes(updated);
      }
      return updated;
    }
  } catch {
    // Fallback to defaults if storage is corrupt or blocked
  }
  return DEFAULT_NOTES;
}

export function saveNotes(notes: NoteItem[]): void {
  try {
    localStorage.setItem(NOTES_KEY, JSON.stringify(notes));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function loadCalibration(): HotspotCalibration {
  try {
    if (!localStorage.getItem(CALIBRATION_RESET_KEY)) {
      localStorage.setItem(CALIBRATION_RESET_KEY, '1');
      localStorage.setItem(BADGE_POS_MIGRATED_KEY, '1');
      saveCalibration(DEFAULT_CALIBRATION);
      return DEFAULT_CALIBRATION;
    }
    const raw = localStorage.getItem(CALIBRATION_KEY);
    if (!raw) {
      localStorage.setItem(BADGE_POS_MIGRATED_KEY, '1');
      return DEFAULT_CALIBRATION;
    }
    const parsed = JSON.parse(raw);
    const individual =
      typeof parsed.individual === 'object' && parsed.individual !== null
        ? {...parsed.individual}
        : {};
    let migratedBadges = false;
    if (!localStorage.getItem(BADGE_POS_MIGRATED_KEY)) {
      localStorage.setItem(BADGE_POS_MIGRATED_KEY, '1');
      delete individual['notif-bubble-1'];
      delete individual['notif-bubble-2'];
      delete individual['notif-bubble-3'];
      delete individual['notif-bubble-4'];
      delete individual['notif-bubble-5'];
      migratedBadges = true;
    }
    if (!localStorage.getItem(CALIBRATION_SETTINGS_MUSIC_V8_KEY)) {
      localStorage.setItem(CALIBRATION_SETTINGS_MUSIC_V8_KEY, '1');
      delete individual['qr-admin'];
      delete individual['settings'];
      delete individual['music'];
      delete individual['calendar'];
      migratedBadges = true;
    }
    const result: HotspotCalibration = {
      offsetX: typeof parsed.offsetX === 'number' ? parsed.offsetX : 0,
      offsetY: typeof parsed.offsetY === 'number' ? parsed.offsetY : 0,
      scaleX: typeof parsed.scaleX === 'number' ? parsed.scaleX : 1,
      scaleY: typeof parsed.scaleY === 'number' ? parsed.scaleY : 1,
      hitboxPadding: typeof parsed.hitboxPadding === 'number' ? parsed.hitboxPadding : 0,
      individual,
    };
    if (migratedBadges) {
      saveCalibration(result);
    }
    return result;
  } catch {
    return DEFAULT_CALIBRATION;
  }
}

export function saveCalibration(cal: HotspotCalibration): void {
  try {
    localStorage.setItem(CALIBRATION_KEY, JSON.stringify(cal));
  } catch {
    // Ignore errors
  }
}

const FOLDER_TITLE_KEY = 'notes_pwa_folder_title_v1';

export function loadFolderTitle(): string {
  try {
    const val = localStorage.getItem(FOLDER_TITLE_KEY);
    if (val && val.trim().length > 0) return val.trim();
  } catch {
    // Ignore
  }
  return 'List';
}

export function saveFolderTitle(title: string): void {
  try {
    localStorage.setItem(FOLDER_TITLE_KEY, title.trim() || 'List');
  } catch {
    // Ignore
  }
}

const TIMESTAMP_HEADER_KEY = 'notes_pwa_timestamp_header_v1';

export function loadTimestampHeaderText(): string {
  try {
    const val = localStorage.getItem(TIMESTAMP_HEADER_KEY);
    if (typeof val === 'string') return val;
  } catch {
    // Ignore
  }
  return '';
}

export function saveTimestampHeaderText(text: string): void {
  try {
    localStorage.setItem(TIMESTAMP_HEADER_KEY, text);
  } catch {
    // Ignore
  }
}

function openAssetsDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function loadHomeScreenshot(): Promise<string> {
  try {
    const db = await openAssetsDb();
    const result = await new Promise<string | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(SCREENSHOT_RECORD_KEY);
      req.onsuccess = () => resolve(typeof req.result === 'string' ? req.result : undefined);
      req.onerror = () => reject(req.error);
    });
    if (result) {
      if (
        result.includes('image_4993b619.png') ||
        result.includes('image_1e170f53.png') ||
        result.includes('image_c8059523.png') ||
        result.includes('image_fa082bbb.png') ||
        result.includes('image_2c00ad21.png') ||
        result.includes('Screenshot_2026-12-14') ||
        result.includes('b2a8678f') ||
        result.includes('image_a13fee7b') ||
        result.includes('Image__1__61cd07af') ||
        result.includes('IMG_3079_5446c125')
      ) {
        return DEFAULT_SCREENSHOT_PATH;
      }
      return result;
    }
  } catch {
    // Try localStorage fallback
  }

  try {
    const fallback = localStorage.getItem(SCREENSHOT_FALLBACK_KEY);
    if (fallback) {
      if (
        fallback.includes('image_4993b619.png') ||
        fallback.includes('image_1e170f53.png') ||
        fallback.includes('image_c8059523.png') ||
        fallback.includes('image_fa082bbb.png') ||
        fallback.includes('image_2c00ad21.png') ||
        fallback.includes('Screenshot_2026-12-14') ||
        fallback.includes('b2a8678f') ||
        fallback.includes('image_a13fee7b') ||
        fallback.includes('Image__1__61cd07af') ||
        fallback.includes('IMG_3079_5446c125')
      ) {
        return DEFAULT_SCREENSHOT_PATH;
      }
      return fallback;
    }
  } catch {
    // Ignore
  }

  return DEFAULT_SCREENSHOT_PATH;
}

export async function saveHomeScreenshot(dataUrl: string): Promise<void> {
  try {
    const db = await openAssetsDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(dataUrl, SCREENSHOT_RECORD_KEY);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
    return;
  } catch {
    // Fallback to localStorage for smaller images
    try {
      localStorage.setItem(SCREENSHOT_FALLBACK_KEY, dataUrl);
    } catch {
      throw new Error('Could not store screenshot locally (storage quota exceeded).');
    }
  }
}

export async function resetHomeScreenshot(): Promise<string> {
  try {
    const db = await openAssetsDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.delete(SCREENSHOT_RECORD_KEY);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    // Ignore
  }

  try {
    localStorage.removeItem(SCREENSHOT_FALLBACK_KEY);
  } catch {
    // Ignore
  }

  return DEFAULT_SCREENSHOT_PATH;
}

export async function loadAppLibraryScreenshot(): Promise<string> {
  try {
    const db = await openAssetsDb();
    const result = await new Promise<string | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(APP_LIBRARY_RECORD_KEY);
      req.onsuccess = () =>
        resolve(typeof req.result === 'string' ? req.result : undefined);
      req.onerror = () => reject(req.error);
    });
    if (result) {
      return result;
    }
  } catch {
    // Try localStorage fallback
  }

  try {
    const fallback = localStorage.getItem(APP_LIBRARY_FALLBACK_KEY);
    if (fallback) {
      return fallback;
    }
  } catch {
    // Ignore
  }

  return DEFAULT_APP_LIBRARY_SCREENSHOT_PATH;
}

export async function saveAppLibraryScreenshot(dataUrl: string): Promise<void> {
  try {
    const db = await openAssetsDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(dataUrl, APP_LIBRARY_RECORD_KEY);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
    return;
  } catch {
    try {
      localStorage.setItem(APP_LIBRARY_FALLBACK_KEY, dataUrl);
    } catch {
      throw new Error(
        'Could not store App Library screenshot locally (storage quota exceeded).',
      );
    }
  }
}

export async function resetAppLibraryScreenshot(): Promise<string> {
  try {
    const db = await openAssetsDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.delete(APP_LIBRARY_RECORD_KEY);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    // Ignore
  }

  try {
    localStorage.removeItem(APP_LIBRARY_FALLBACK_KEY);
  } catch {
    // Ignore
  }

  return DEFAULT_APP_LIBRARY_SCREENSHOT_PATH;
}

export async function loadWidgetScreenshot(): Promise<string> {
  try {
    const db = await openAssetsDb();
    const result = await new Promise<string | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(WIDGET_SCREENSHOT_RECORD_KEY);
      req.onsuccess = () =>
        resolve(typeof req.result === 'string' ? req.result : undefined);
      req.onerror = () => reject(req.error);
    });
    if (result) {
      return result;
    }
  } catch {
    // Try localStorage fallback
  }

  try {
    const fallback = localStorage.getItem(WIDGET_SCREENSHOT_FALLBACK_KEY);
    if (fallback) {
      return fallback;
    }
  } catch {
    // Ignore
  }

  return DEFAULT_WIDGET_SCREENSHOT_PATH;
}

export async function saveWidgetScreenshot(dataUrl: string): Promise<void> {
  try {
    const db = await openAssetsDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(dataUrl, WIDGET_SCREENSHOT_RECORD_KEY);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
    return;
  } catch {
    try {
      localStorage.setItem(WIDGET_SCREENSHOT_FALLBACK_KEY, dataUrl);
    } catch {
      throw new Error(
        'Could not store Widget Page screenshot locally (storage quota exceeded).',
      );
    }
  }
}

export async function resetWidgetScreenshot(): Promise<string> {
  try {
    const db = await openAssetsDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.delete(WIDGET_SCREENSHOT_RECORD_KEY);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    // Ignore
  }

  try {
    localStorage.removeItem(WIDGET_SCREENSHOT_FALLBACK_KEY);
  } catch {
    // Ignore
  }

  return DEFAULT_WIDGET_SCREENSHOT_PATH;
}

const PHOTO_FOLDERS_RECORD_KEY = 'photo_folders_v1';
const PHOTO_FOLDERS_FALLBACK_KEY = 'notes_pwa_photo_folders_fallback_v1';
const DREAM_DESTINATIONS_MIGRATED_KEY = 'notes_pwa_dream_destinations_folder_v1';
const REMOVE_RECENTS_FAV_MIGRATED_KEY = 'notes_pwa_remove_recents_fav_v1';
const REMOVE_SHIBUYA_3108_MIGRATED_KEY = 'notes_pwa_remove_shibuya_3108_v1';
const GROCERY_SHOPPING_MIGRATED_KEY = 'notes_pwa_grocery_shopping_folder_v2';
const DEFAULT_FORCED_PHOTOS_MIGRATED_KEY = 'notes_pwa_default_forced_photos_v1';
const BOOKS_FOLDER_MIGRATED_KEY = 'notes_pwa_books_folder_v1';

function migratePhotoFolders(folders: PhotoFolder[]): PhotoFolder[] {
  let result = [...folders];
  let changed = false;

  try {
    if (!localStorage.getItem(DREAM_DESTINATIONS_MIGRATED_KEY)) {
      localStorage.setItem(DREAM_DESTINATIONS_MIGRATED_KEY, '1');
      if (!result.some((f) => f.id === DREAM_DESTINATIONS_FOLDER.id)) {
        result = [...result, DREAM_DESTINATIONS_FOLDER];
        changed = true;
      }
    }
  } catch {
    if (!result.some((f) => f.id === DREAM_DESTINATIONS_FOLDER.id)) {
      result = [...result, DREAM_DESTINATIONS_FOLDER];
      changed = true;
    }
  }

  try {
    if (!localStorage.getItem(REMOVE_RECENTS_FAV_MIGRATED_KEY)) {
      localStorage.setItem(REMOVE_RECENTS_FAV_MIGRATED_KEY, '1');
      const filtered = result.filter(
        (f) => f.id !== 'folder-recents' && f.id !== 'folder-favourites',
      );
      if (filtered.length !== result.length) {
        result = filtered;
        changed = true;
      }
    }
  } catch {
    const filtered = result.filter(
      (f) => f.id !== 'folder-recents' && f.id !== 'folder-favourites',
    );
    if (filtered.length !== result.length) {
      result = filtered;
      changed = true;
    }
  }

  const pruneShibuya3108 = () => {
    const isShibuya3108 = (p: {id: string; url: string}) =>
      p.url.includes('IMG_3108.JPG') || p.id.endsWith('img-3108-jpg');
    const next = result.map((f) => {
      if (f.id !== DREAM_DESTINATIONS_FOLDER.id) return f;
      const nextPhotos = f.photos.filter((p) => !isShibuya3108(p));
      const nextForced =
        f.forcedPhoto && isShibuya3108(f.forcedPhoto) ? null : f.forcedPhoto;
      if (nextPhotos.length !== f.photos.length || nextForced !== f.forcedPhoto) {
        changed = true;
        return {...f, photos: nextPhotos, forcedPhoto: nextForced};
      }
      return f;
    });
    result = next;
  };

  try {
    if (!localStorage.getItem(REMOVE_SHIBUYA_3108_MIGRATED_KEY)) {
      localStorage.setItem(REMOVE_SHIBUYA_3108_MIGRATED_KEY, '1');
      pruneShibuya3108();
    }
  } catch {
    pruneShibuya3108();
  }

  const ensureGroceryShoppingFolder = () => {
    const idx = result.findIndex(
      (f) =>
        f.id === GROCERY_SHOPPING_FOLDER.id ||
        f.name.trim().toLowerCase() === 'grocery shopping',
    );
    if (idx === -1) {
      result = [...result, GROCERY_SHOPPING_FOLDER];
      changed = true;
    } else {
      const existing = result[idx];
      const existingUrls = new Set(existing.photos.map((p) => p.url));
      const existingIds = new Set(existing.photos.map((p) => p.id));
      const toAdd = GROCERY_SHOPPING_FOLDER.photos.filter(
        (p) => !existingUrls.has(p.url) && !existingIds.has(p.id),
      );
      if (toAdd.length > 0) {
        result = result.map((f, i) =>
          i === idx ? {...f, photos: [...f.photos, ...toAdd]} : f,
        );
        changed = true;
      }
    }
  };

  try {
    if (!localStorage.getItem(GROCERY_SHOPPING_MIGRATED_KEY)) {
      localStorage.setItem(GROCERY_SHOPPING_MIGRATED_KEY, '1');
      ensureGroceryShoppingFolder();
    }
  } catch {
    ensureGroceryShoppingFolder();
  }

  const applyDefaultForcedPhotos = () => {
    result = result.map((f) => {
      const lowerName = f.name.trim().toLowerCase();
      if (
        f.id === DREAM_DESTINATIONS_FOLDER.id ||
        lowerName === 'dream destinations'
      ) {
        const switzerlandPhoto =
          f.photos.find((p) => p.url.endsWith('/File_035.png')) ??
          DREAM_DESTINATIONS_FOLDER.forcedPhoto;
        if (switzerlandPhoto && f.forcedPhoto?.id !== switzerlandPhoto.id) {
          changed = true;
          return {...f, forcedPhoto: switzerlandPhoto};
        }
      }
      if (
        f.id === GROCERY_SHOPPING_FOLDER.id ||
        lowerName === 'grocery shopping'
      ) {
        const applePhoto =
          f.photos.find((p) => p.url.endsWith('/File_003.png')) ??
          GROCERY_SHOPPING_FOLDER.forcedPhoto;
        if (applePhoto && f.forcedPhoto?.id !== applePhoto.id) {
          changed = true;
          return {...f, forcedPhoto: applePhoto};
        }
      }
      return f;
    });
  };

  try {
    if (!localStorage.getItem(DEFAULT_FORCED_PHOTOS_MIGRATED_KEY)) {
      localStorage.setItem(DEFAULT_FORCED_PHOTOS_MIGRATED_KEY, '1');
      applyDefaultForcedPhotos();
    }
  } catch {
    applyDefaultForcedPhotos();
  }

  const ensureBooksFolder = () => {
    const idx = result.findIndex(
      (f) =>
        f.id === BOOKS_FOLDER.id || f.name.trim().toLowerCase() === 'books',
    );
    if (idx === -1) {
      result = [...result, BOOKS_FOLDER];
      changed = true;
    } else {
      const existing = result[idx];
      const existingUrls = new Set(existing.photos.map((p) => p.url));
      const existingIds = new Set(existing.photos.map((p) => p.id));
      const toAdd = BOOKS_FOLDER.photos.filter(
        (p) => !existingUrls.has(p.url) && !existingIds.has(p.id),
      );
      const nextPhotos =
        toAdd.length > 0 ? [...existing.photos, ...toAdd] : existing.photos;
      const alicePhoto =
        nextPhotos.find((p) => p.url.endsWith('/File_000.png')) ??
        BOOKS_FOLDER.forcedPhoto;
      const nextForced = existing.forcedPhoto ?? alicePhoto;
      if (toAdd.length > 0 || nextForced?.id !== existing.forcedPhoto?.id) {
        result = result.map((f, i) =>
          i === idx ? {...f, photos: nextPhotos, forcedPhoto: nextForced} : f,
        );
        changed = true;
      }
    }
  };

  try {
    if (!localStorage.getItem(BOOKS_FOLDER_MIGRATED_KEY)) {
      localStorage.setItem(BOOKS_FOLDER_MIGRATED_KEY, '1');
      ensureBooksFolder();
    }
  } catch {
    ensureBooksFolder();
  }

  if (result.length === 0) {
    result = DEFAULT_PHOTO_FOLDERS;
    changed = true;
  }

  if (changed) {
    void savePhotoFolders(result);
  }
  return result;
}

export function loadActivePhotoFolderId(): string {
  try {
    const val = localStorage.getItem(ACTIVE_PHOTO_FOLDER_KEY);
    if (
      val &&
      val.trim() &&
      val !== 'folder-recents' &&
      val !== 'folder-favourites'
    ) {
      return val;
    }
  } catch {
    // Ignore
  }
  return DEFAULT_PHOTO_FOLDERS[0].id;
}

export function saveActivePhotoFolderId(folderId: string): void {
  try {
    localStorage.setItem(ACTIVE_PHOTO_FOLDER_KEY, folderId);
  } catch {
    // Ignore
  }
}

export async function loadPhotoFolders(): Promise<PhotoFolder[]> {
  try {
    const db = await openAssetsDb();
    const result = await new Promise<unknown>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(PHOTO_FOLDERS_RECORD_KEY);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    if (Array.isArray(result) && result.length > 0) {
      return migratePhotoFolders(result as PhotoFolder[]);
    }
  } catch {
    // Try localStorage fallback
  }

  try {
    const raw = localStorage.getItem(PHOTO_FOLDERS_FALLBACK_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return migratePhotoFolders(parsed as PhotoFolder[]);
      }
    }
  } catch {
    // Ignore
  }

  try {
    localStorage.setItem(DREAM_DESTINATIONS_MIGRATED_KEY, '1');
    localStorage.setItem(REMOVE_RECENTS_FAV_MIGRATED_KEY, '1');
    localStorage.setItem(REMOVE_SHIBUYA_3108_MIGRATED_KEY, '1');
    localStorage.setItem(GROCERY_SHOPPING_MIGRATED_KEY, '1');
    localStorage.setItem(DEFAULT_FORCED_PHOTOS_MIGRATED_KEY, '1');
    localStorage.setItem(BOOKS_FOLDER_MIGRATED_KEY, '1');
  } catch {
    // Ignore
  }
  return DEFAULT_PHOTO_FOLDERS;
}

export async function savePhotoFolders(folders: PhotoFolder[]): Promise<void> {
  try {
    const db = await openAssetsDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(folders, PHOTO_FOLDERS_RECORD_KEY);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
    return;
  } catch {
    try {
      localStorage.setItem(PHOTO_FOLDERS_FALLBACK_KEY, JSON.stringify(folders));
    } catch {
      // Ignore quota errors gracefully if IndexedDB failed
    }
  }
}
