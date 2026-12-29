import React, {useEffect, useRef, useState} from 'react';
import {flushSync} from 'react-dom';
import {AdminNotesView} from './components/AdminNotesView';
import {CalculatorView} from './components/CalculatorView';
import {HomeScreen} from './components/HomeScreen';
import {LockScreenView} from './components/LockScreenView';
import {OfflineIndicator} from './components/OfflineIndicator';
import {PhotosView} from './components/PhotosView';
import {SearchView} from './components/SearchView';
import {UserNotesView} from './components/UserNotesView';
import {
  DEFAULT_APP_LIBRARY_SCREENSHOT_PATH,
  DEFAULT_LOCKSCREEN_WALLPAPER_PATH,
  DEFAULT_SCREENSHOT_PATH,
  DEFAULT_WIDGET_SCREENSHOT_PATH,
} from './data/defaultNotes';
import {DEFAULT_PHOTO_FOLDERS} from './data/defaultPhotos';
import type {HomeHotspot} from './data/hotspots';
import type {
  AppMode,
  CalculatorSettings,
  HotspotCalibration,
  LockScreenSettings,
  NoteItem,
  NotificationRelaySettings,
  NumberedListEntry,
  PhotoFolder,
  ResolvedNoteView,
  SearchLogItem,
  SearchSettings,
  SettingTab,
} from './types';
import {resolveNoteForUserMode} from './utils/listEngine';
import {
  loadAcClearsLockBadges,
  loadActivePhotoFolderId,
  loadAppLibraryScreenshot,
  loadCalibration,
  loadCalculatorSettings,
  loadFolderTitle,
  loadHomeScreenshot,
  loadHotspots,
  loadLockScreenSettings,
  loadNotes,
  loadNotificationRelaySettings,
  loadPhotoFolders,
  loadSearchLog,
  loadSearchSettings,
  loadTimestampHeaderText,
  loadWidgetScreenshot,
  resetAppLibraryScreenshot,
  resetHomeScreenshot,
  resetWidgetScreenshot,
  saveAcClearsLockBadges,
  saveActivePhotoFolderId,
  saveAppLibraryScreenshot,
  saveCalibration,
  saveCalculatorSettings,
  saveFolderTitle,
  saveHomeScreenshot,
  saveHotspots,
  saveLockScreenSettings,
  saveNotes,
  saveNotificationRelaySettings,
  savePhotoFolders,
  saveSearchLog,
  saveSearchSettings,
  saveTimestampHeaderText,
  saveWidgetScreenshot,
} from './utils/storage';

export default function App() {
  const [mode, setMode] = useState<AppMode>('home');
  const [exitingMode, setExitingMode] = useState<
    'lock-screen' | 'user' | 'calculator' | 'search' | 'photos' | null
  >(null);
  const [adminInitialTab, setAdminInitialTab] =
    useState<SettingTab>('main-page');
  const [homeFadingOut, setHomeFadingOut] = useState(false);
  const [skipEnterForApp, setSkipEnterForApp] = useState(false);
  const [viewKey, setViewKey] = useState(0);
  const exitTimerRef = useRef<number | null>(null);
  const homeFadeTimerRef = useRef<number | null>(null);
  const pendingExternalSearchReturnRef = useRef(false);
  const [notes, setNotes] = useState<NoteItem[]>(() => loadNotes());
  const [folderTitle, setFolderTitle] = useState<string>(() => loadFolderTitle());
  const [timestampHeaderText, setTimestampHeaderText] = useState<string>(() =>
    loadTimestampHeaderText(),
  );
  const [notificationRelaySettings, setNotificationRelaySettings] =
    useState<NotificationRelaySettings>(() => loadNotificationRelaySettings());
  const [calculatorSettings, setCalculatorSettings] =
    useState<CalculatorSettings>(() => loadCalculatorSettings());
  const [lockScreenSettings, setLockScreenSettings] =
    useState<LockScreenSettings>(() => loadLockScreenSettings());
  const [searchSettings, setSearchSettings] = useState<SearchSettings>(() =>
    loadSearchSettings(),
  );
  const [searchLog, setSearchLog] = useState<SearchLogItem[]>(() =>
    loadSearchLog(),
  );
  const [activeSecretNumber, setActiveSecretNumber] = useState<number | null>(null);
  const [screenshotUrl, setScreenshotUrl] = useState<string>(
    DEFAULT_SCREENSHOT_PATH,
  );
  const [widgetScreenshotUrl, setWidgetScreenshotUrl] = useState<string>(
    DEFAULT_WIDGET_SCREENSHOT_PATH,
  );
  const [appLibraryScreenshotUrl, setAppLibraryScreenshotUrl] =
    useState<string>(DEFAULT_APP_LIBRARY_SCREENSHOT_PATH);
  const [calibration, setCalibration] = useState<HotspotCalibration>(() =>
    loadCalibration(),
  );
  const [hotspots, setHotspots] = useState<HomeHotspot[]>(() => loadHotspots());
  const [acClearsLockBadges, setAcClearsLockBadges] = useState<boolean>(() =>
    loadAcClearsLockBadges(),
  );
  const [photoFolders, setPhotoFolders] = useState<PhotoFolder[]>(
    DEFAULT_PHOTO_FOLDERS,
  );
  const [activePhotoFolderId, setActivePhotoFolderId] = useState<string>(() =>
    loadActivePhotoFolderId(),
  );
  const [userResolvedNotes, setUserResolvedNotes] = useState<
    ResolvedNoteView[]
  >([]);

  const [lockedRotationDeg, setLockedRotationDeg] = useState<number | null>(null);
  const [isPhotosFullscreen, setIsPhotosFullscreen] = useState(false);

  // Detect standalone PWA mode and prevent iOS window/keyboard scroll leaving a bottom black chin
  useEffect(() => {
    const syncStandaloneClass = () => {
      const nav = window.navigator as Navigator & {standalone?: boolean};
      const isStandalone =
        nav.standalone === true ||
        window.matchMedia('(display-mode: standalone)').matches ||
        window.matchMedia('(display-mode: fullscreen)').matches;
      document.documentElement.classList.toggle('standalone-pwa', isStandalone);
    };

    syncStandaloneClass();
    const mq = window.matchMedia('(display-mode: standalone)');
    mq.addEventListener?.('change', syncStandaloneClass);
    return () => {
      mq.removeEventListener?.('change', syncStandaloneClass);
    };
  }, []);

  useEffect(() => {
    const timers: number[] = [];

    const resetWindowScroll = (forceNudge = false) => {
      if (mode === 'admin') return;
      const vv = window.visualViewport;
      const hasOffset =
        window.scrollX !== 0 ||
        window.scrollY !== 0 ||
        document.documentElement.scrollTop !== 0 ||
        document.body.scrollTop !== 0 ||
        (vv ? Math.abs(vv.offsetTop) > 0.5 || Math.abs(vv.pageTop) > 0.5 : false);

      if (forceNudge && hasOffset) {
        document.documentElement.style.overflow = '';
        document.body.style.overflow = '';
      }

      window.scrollTo(0, 0);
      if (document.documentElement.scrollTop !== 0) {
        document.documentElement.scrollTop = 0;
      }
      if (document.documentElement.scrollLeft !== 0) {
        document.documentElement.scrollLeft = 0;
      }
      if (document.body.scrollTop !== 0) {
        document.body.scrollTop = 0;
      }
      if (document.body.scrollLeft !== 0) {
        document.body.scrollLeft = 0;
      }
      const rootEl = document.getElementById('root');
      if (rootEl) {
        if (rootEl.scrollTop !== 0) rootEl.scrollTop = 0;
        if (rootEl.scrollLeft !== 0) rootEl.scrollLeft = 0;
      }

      if (forceNudge && hasOffset) {
        document.documentElement.style.overflow = 'hidden';
        document.body.style.overflow = 'hidden';
        window.scrollTo(0, 0);
      }
    };

    const scheduleReset = (forceNudge = false) => {
      const runIfNotEditing = () => {
        const activeTag = document.activeElement?.tagName;
        if (activeTag === 'INPUT' || activeTag === 'TEXTAREA') return;
        resetWindowScroll(forceNudge);
      };
      runIfNotEditing();
      window.requestAnimationFrame(runIfNotEditing);
      timers.push(window.setTimeout(runIfNotEditing, 60));
      timers.push(window.setTimeout(runIfNotEditing, 180));
      timers.push(window.setTimeout(runIfNotEditing, 360));
    };

    const handleScroll = () => {
      resetWindowScroll(false);
    };

    const handleFocusOut = () => {
      scheduleReset(true);
    };

    const handleViewportChange = () => {
      const activeTag = document.activeElement?.tagName;
      if (activeTag !== 'INPUT' && activeTag !== 'TEXTAREA') {
        resetWindowScroll(true);
      }
    };

    const handleVisibilityOrShow = () => {
      if (document.visibilityState !== 'hidden') {
        scheduleReset(true);
      }
    };

    const handleWindowFocus = () => {
      const activeTag = document.activeElement?.tagName;
      if (activeTag !== 'INPUT' && activeTag !== 'TEXTAREA') {
        scheduleReset(true);
      }
    };

    scheduleReset(true);
    window.addEventListener('scroll', handleScroll, {passive: true});
    window.addEventListener('focusout', handleFocusOut);
    window.addEventListener('focus', handleWindowFocus);
    window.addEventListener('resize', handleViewportChange);
    window.addEventListener('pageshow', handleVisibilityOrShow);
    document.addEventListener('visibilitychange', handleVisibilityOrShow);
    window.visualViewport?.addEventListener('resize', handleViewportChange);
    window.visualViewport?.addEventListener('scroll', handleViewportChange);

    return () => {
      timers.forEach((id) => window.clearTimeout(id));
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('focusout', handleFocusOut);
      window.removeEventListener('focus', handleWindowFocus);
      window.removeEventListener('resize', handleViewportChange);
      window.removeEventListener('pageshow', handleVisibilityOrShow);
      document.removeEventListener('visibilitychange', handleVisibilityOrShow);
      window.visualViewport?.removeEventListener('resize', handleViewportChange);
      window.visualViewport?.removeEventListener('scroll', handleViewportChange);
    };
  }, [mode]);

  // Update status bar styling and document overflow lock across all pages
  useEffect(() => {
    let bg = '#F2F2F7';
    if (mode === 'home') bg = '#072462';
    else if (mode === 'admin') bg = '#F0F4F8';
    else if (mode === 'calculator') bg = '#000000';
    else if (mode === 'search') bg = '#ffffff';
    else if (mode === 'photos') bg = isPhotosFullscreen ? '#000000' : '#ffffff';
    else if (mode === 'lock-screen') {
      bg =
        lockScreenSettings.wallpaperPreset === 'ocean'
          ? '#0a2a5e'
          : lockScreenSettings.wallpaperPreset === 'midnight'
            ? '#090b10'
            : '#020818';
    }

    document.body.style.backgroundColor = bg;
    document.documentElement.style.backgroundColor = bg;

    const lockScroll = mode !== 'admin';
    document.documentElement.style.overflow = lockScroll ? 'hidden' : '';
    document.body.style.overflow = lockScroll ? 'hidden' : '';
    if (lockScroll) {
      window.scrollTo(0, 0);
    }

    const statusBarMeta = document.querySelector(
      'meta[name="apple-mobile-web-app-status-bar-style"]',
    );
    if (statusBarMeta) {
      statusBarMeta.setAttribute('content', 'black-translucent');
    }
  }, [isPhotosFullscreen, lockScreenSettings.wallpaperPreset, mode]);

  useEffect(() => {
    let active = true;
    let photoTimer: number | undefined;
    loadHomeScreenshot().then((url) => {
      if (active) setScreenshotUrl(url);
      // Defer secondary preloading until after main background loads
      photoTimer = window.setTimeout(() => {
        if (!active) return;
        const lockWallpaperUrl =
          lockScreenSettings.wallpaperPreset === 'custom' &&
          lockScreenSettings.customWallpaper
            ? lockScreenSettings.customWallpaper
            : lockScreenSettings.wallpaperPreset === 'starry'
              ? DEFAULT_LOCKSCREEN_WALLPAPER_PATH
              : null;
        if (lockWallpaperUrl && typeof Image !== 'undefined') {
          const img = new Image();
          img.decoding = 'async';
          img.src = lockWallpaperUrl;
          if (typeof img.decode === 'function') {
            img.decode().catch(() => {});
          }
        }
        loadWidgetScreenshot().then((widgetUrl) => {
          if (!active) return;
          setWidgetScreenshotUrl(widgetUrl);
          if (typeof Image !== 'undefined') {
            const img = new Image();
            img.decoding = 'async';
            img.src = widgetUrl;
            if (typeof img.decode === 'function') {
              img.decode().catch(() => {});
            }
          }
        });
        loadAppLibraryScreenshot().then((appLibUrl) => {
          if (!active) return;
          setAppLibraryScreenshotUrl(appLibUrl);
          if (typeof Image !== 'undefined') {
            const img = new Image();
            img.decoding = 'async';
            img.src = appLibUrl;
            if (typeof img.decode === 'function') {
              img.decode().catch(() => {});
            }
          }
        });
        loadPhotoFolders().then((folders) => {
          if (active) setPhotoFolders(folders);
        });
      }, 120);
    });
    return () => {
      active = false;
      if (photoTimer !== undefined) window.clearTimeout(photoTimer);
    };
  }, []);

  // Enforce portrait orientation and silently counter-rotate if mobile browser rotates
  useEffect(() => {
    const updateOrientationLock = () => {
      try {
        if (screen.orientation && typeof screen.orientation.lock === 'function') {
          screen.orientation.lock('portrait').catch(() => {});
        }
      } catch {
        // Safe to ignore in unsupported environments
      }

      const isTouchOnly = window.matchMedia(
        '(hover: none) and (pointer: coarse)',
      ).matches;
      const isLandscape = window.innerWidth > window.innerHeight;
      if (!isTouchOnly || !isLandscape) {
        setLockedRotationDeg(null);
        return;
      }

      const legacyOrientation = (
        window as unknown as {orientation?: number}
      ).orientation;
      const angle =
        typeof screen.orientation?.angle === 'number'
          ? screen.orientation.angle
          : typeof legacyOrientation === 'number'
            ? legacyOrientation
            : 90;

      if (angle === 270 || angle === -90) {
        setLockedRotationDeg(90);
      } else {
        setLockedRotationDeg(-90);
      }
    };

    updateOrientationLock();
    window.addEventListener('resize', updateOrientationLock);
    window.addEventListener('orientationchange', updateOrientationLock);
    screen.orientation?.addEventListener?.('change', updateOrientationLock);
    return () => {
      window.removeEventListener('resize', updateOrientationLock);
      window.removeEventListener('orientationchange', updateOrientationLock);
      screen.orientation?.removeEventListener?.('change', updateOrientationLock);
    };
  }, []);

  useEffect(() => {
    const EXTERNAL_RETURN_KEY = 'pwa_external_search_return_v1';

    try {
      sessionStorage.removeItem(EXTERNAL_RETURN_KEY);
    } catch {
      // Ignore
    }

    const hasPendingExternalReturn = () => {
      if (pendingExternalSearchReturnRef.current) return true;
      try {
        return sessionStorage.getItem(EXTERNAL_RETURN_KEY) === '1';
      } catch {
        return false;
      }
    };

    const snapToHome = (clearFlag: boolean) => {
      if (clearFlag) {
        pendingExternalSearchReturnRef.current = false;
        try {
          sessionStorage.removeItem(EXTERNAL_RETURN_KEY);
        } catch {
          // Ignore
        }
      }
      if (exitTimerRef.current !== null) {
        window.clearTimeout(exitTimerRef.current);
        exitTimerRef.current = null;
      }
      if (homeFadeTimerRef.current !== null) {
        window.clearTimeout(homeFadeTimerRef.current);
        homeFadeTimerRef.current = null;
      }
      flushSync(() => {
        setExitingMode(null);
        setHomeFadingOut(false);
        setSkipEnterForApp(false);
        setMode('home');
      });
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      window.scrollTo(0, 0);
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;
    };

    const handleLeave = () => {
      if (hasPendingExternalReturn()) {
        snapToHome(false);
      }
    };

    const handleReturn = () => {
      if (hasPendingExternalReturn()) {
        snapToHome(true);
      }
    };

    window.addEventListener('pagehide', handleLeave);
    window.addEventListener('pageshow', handleReturn);
    window.addEventListener('popstate', handleReturn);

    return () => {
      window.removeEventListener('pagehide', handleLeave);
      window.removeEventListener('pageshow', handleReturn);
      window.removeEventListener('popstate', handleReturn);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (exitTimerRef.current !== null) {
        window.clearTimeout(exitTimerRef.current);
      }
      if (homeFadeTimerRef.current !== null) {
        window.clearTimeout(homeFadeTimerRef.current);
      }
    };
  }, []);

  const handleMarkExternalSearchNavigate = () => {
    pendingExternalSearchReturnRef.current = true;
    try {
      sessionStorage.setItem('pwa_external_search_return_v1', '1');
    } catch {
      // Ignore
    }
  };

  const transitionToMode = (nextMode: AppMode) => {
    pendingExternalSearchReturnRef.current = false;
    try {
      sessionStorage.removeItem('pwa_external_search_return_v1');
    } catch {
      // Ignore
    }
    if (nextMode !== 'admin') {
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      window.scrollTo(0, 0);
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;
    }
    if (nextMode !== 'photos') {
      setIsPhotosFullscreen(false);
    }
    if (exitTimerRef.current !== null) {
      window.clearTimeout(exitTimerRef.current);
      exitTimerRef.current = null;
    }
    if (homeFadeTimerRef.current !== null) {
      window.clearTimeout(homeFadeTimerRef.current);
      homeFadeTimerRef.current = null;
    }

    if (mode === 'lock-screen' && nextMode === 'home') {
      setHomeFadingOut(false);
      setExitingMode('lock-screen');
      setMode('home');
      exitTimerRef.current = window.setTimeout(() => {
        setExitingMode(null);
        exitTimerRef.current = null;
      }, 900);
      return;
    }

    if (
      (mode === 'user' ||
        mode === 'calculator' ||
        mode === 'search' ||
        mode === 'photos') &&
      nextMode === 'home'
    ) {
      const prevMode = mode;
      setHomeFadingOut(false);
      setExitingMode(prevMode);
      setMode('home');
      exitTimerRef.current = window.setTimeout(() => {
        setExitingMode(null);
        exitTimerRef.current = null;
      }, 560);
      return;
    }

    setExitingMode(null);
    const fromHomeToApp =
      mode === 'home' &&
      (nextMode === 'calculator' ||
        nextMode === 'user' ||
        nextMode === 'search' ||
        nextMode === 'photos');

    if (fromHomeToApp) {
      setSkipEnterForApp(true);
      setHomeFadingOut(true);
      homeFadeTimerRef.current = window.setTimeout(() => {
        setHomeFadingOut(false);
        homeFadeTimerRef.current = null;
      }, 600);
    } else {
      setSkipEnterForApp(false);
      setHomeFadingOut(false);
    }

    if (
      nextMode === 'user' ||
      nextMode === 'calculator' ||
      nextMode === 'lock-screen' ||
      nextMode === 'search' ||
      nextMode === 'photos'
    ) {
      setViewKey((k) => k + 1);
    }
    setMode(nextMode);
  };

  const persistNotes = (next: NoteItem[]) => {
    setNotes(next);
    saveNotes(next);
  };

  const handleUpdateFolderTitle = (title: string) => {
    const sanitized = title.trim() || 'List';
    setFolderTitle(sanitized);
    saveFolderTitle(sanitized);
  };

  const handleEnterUser = (secretNumber: number | null) => {
    setActiveSecretNumber(secretNumber);
    const resolved = notes.map((note) =>
      resolveNoteForUserMode(note, secretNumber),
    );
    setUserResolvedNotes(resolved);
    transitionToMode('user');
  };

  const handleEnterCalculator = (secretNumber: number | null) => {
    setActiveSecretNumber(secretNumber);
    transitionToMode('calculator');
  };

  const handleEnterLockScreen = (secretNumber: number | null) => {
    setActiveSecretNumber(secretNumber);
    transitionToMode('lock-screen');
  };

  const handleEnterSearch = (secretNumber: number | null) => {
    setActiveSecretNumber(secretNumber);
    transitionToMode('search');
  };

  const handleEnterPhotos = (secretNumber: number | null) => {
    setActiveSecretNumber(secretNumber);
    transitionToMode('photos');
  };

  const handleUpdateNotificationRelaySettings = (
    patch: Partial<NotificationRelaySettings>,
  ) => {
    setNotificationRelaySettings((prev) => {
      const next = {...prev, ...patch};
      saveNotificationRelaySettings(next);
      return next;
    });
  };

  const handleUpdateCalculatorSettings = (settings: CalculatorSettings) => {
    setCalculatorSettings(settings);
    saveCalculatorSettings(settings);
  };

  const handleUpdateLockScreenSettings = (settings: LockScreenSettings) => {
    setLockScreenSettings(settings);
    saveLockScreenSettings(settings);
  };

  const handleUpdateSearchSettings = (patch: Partial<SearchSettings>) => {
    setSearchSettings((prev) => {
      const next = {...prev, ...patch};
      saveSearchSettings(next);
      return next;
    });
  };

  const handleAddSearchLog = (item: SearchLogItem) => {
    setSearchLog((prev) => {
      const next = [item, ...prev].slice(0, 30);
      saveSearchLog(next);
      return next;
    });
  };

  const handleClearSearchLog = () => {
    setSearchLog([]);
    saveSearchLog([]);
  };

  const handleRecordPasscode = (code: string) => {
    const updated = {...lockScreenSettings, recordedCode: code};
    setLockScreenSettings(updated);
    saveLockScreenSettings(updated);
  };

  const handleCreateNote = (): string => {
    const id = `note-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const newNote: NoteItem = {
      id,
      title: '',
      content: '',
      updatedAt: Date.now(),
    };
    const next = [newNote, ...notes];
    persistNotes(next);
    setUserResolvedNotes((prev) => [
      resolveNoteForUserMode(newNote, activeSecretNumber),
      ...prev,
    ]);
    return id;
  };

  const handleUpdateNote = (
    updated: NoteItem,
    updatedEntries?: NumberedListEntry[],
  ) => {
    const next = notes.map((n) => (n.id === updated.id ? updated : n));
    persistNotes(next);
    setUserResolvedNotes((prev) =>
      prev.map((item) => {
        if (item.note.id !== updated.id) return item;
        if (updatedEntries) {
          return {
            note: updated,
            isSpecial99List: true,
            entries: updatedEntries,
          };
        }
        if (item.isSpecial99List && updated.content === item.note.content) {
          return {
            ...item,
            note: updated,
          };
        }
        return resolveNoteForUserMode(updated, activeSecretNumber);
      }),
    );
  };

  // User Mode edits are temporary only; never overwrite permanently saved notes
  const handleUpdateUserNote = (
    updated: NoteItem,
    updatedEntries?: NumberedListEntry[],
  ) => {
    setUserResolvedNotes((prev) =>
      prev.map((item) => {
        if (item.note.id !== updated.id) return item;
        if (updatedEntries) {
          return {
            note: updated,
            isSpecial99List: true,
            entries: updatedEntries,
          };
        }
        if (item.isSpecial99List && updated.content === item.note.content) {
          return {
            ...item,
            note: updated,
          };
        }
        return {
          ...item,
          note: updated,
        };
      }),
    );
  };

  const handleDeleteNote = (id: string) => {
    const next = notes.filter((n) => n.id !== id);
    persistNotes(next);
    setUserResolvedNotes((prev) => prev.filter((item) => item.note.id !== id));
  };

  const handleReorderNotes = (reordered: NoteItem[]) => {
    persistNotes(reordered);
    setUserResolvedNotes((prev) => {
      const map = new Map(prev.map((item) => [item.note.id, item]));
      const nextResolved: ResolvedNoteView[] = [];
      for (const n of reordered) {
        const existing = map.get(n.id);
        if (existing) {
          nextResolved.push(existing);
        } else {
          nextResolved.push(resolveNoteForUserMode(n, activeSecretNumber));
        }
      }
      return nextResolved;
    });
  };

  const handleUploadScreenshot = async (dataUrl: string) => {
    await saveHomeScreenshot(dataUrl);
    setScreenshotUrl(dataUrl);
  };

  const handleResetScreenshot = async () => {
    const defaultUrl = await resetHomeScreenshot();
    setScreenshotUrl(defaultUrl);
  };

  const handleUploadAppLibraryScreenshot = async (dataUrl: string) => {
    await saveAppLibraryScreenshot(dataUrl);
    setAppLibraryScreenshotUrl(dataUrl);
  };

  const handleResetAppLibraryScreenshot = async () => {
    const defaultUrl = await resetAppLibraryScreenshot();
    setAppLibraryScreenshotUrl(defaultUrl);
  };

  const handleUploadWidgetScreenshot = async (dataUrl: string) => {
    await saveWidgetScreenshot(dataUrl);
    setWidgetScreenshotUrl(dataUrl);
  };

  const handleResetWidgetScreenshot = async () => {
    const defaultUrl = await resetWidgetScreenshot();
    setWidgetScreenshotUrl(defaultUrl);
  };

  const handleUpdateCalibration = (cal: HotspotCalibration) => {
    setCalibration(cal);
    saveCalibration(cal);
  };

  const handleUpdateHotspots = (next: HomeHotspot[]) => {
    setHotspots(next);
    saveHotspots(next);
  };

  const handleUpdateTimestampHeaderText = (text: string) => {
    setTimestampHeaderText(text);
    saveTimestampHeaderText(text);
  };

  const handleUpdateAcClearsLockBadges = (enabled: boolean) => {
    setAcClearsLockBadges(enabled);
    saveAcClearsLockBadges(enabled);
  };

  const handleClearLockScreenBadges = () => {
    handleRecordPasscode('');
  };

  const handleUpdatePhotoFolders = (nextFolders: PhotoFolder[]) => {
    setPhotoFolders(nextFolders);
    void savePhotoFolders(nextFolders);
  };

  const handleSelectActivePhotoFolder = (folderId: string) => {
    setActivePhotoFolderId(folderId);
    saveActivePhotoFolderId(folderId);
  };

  const handleDeletePhotoFromFolder = (folderId: string, photoId: string) => {
    const next = photoFolders.map((f) =>
      f.id === folderId
        ? {...f, photos: f.photos.filter((p) => p.id !== photoId)}
        : f,
    );
    handleUpdatePhotoFolders(next);
  };

  const showHome = mode !== 'admin';
  const showUser = mode === 'user' || exitingMode === 'user';
  const showCalculator = mode === 'calculator' || exitingMode === 'calculator';
  const showLockScreen = mode === 'lock-screen' || exitingMode === 'lock-screen';
  const showSearch = mode === 'search' || exitingMode === 'search';
  const showPhotos = mode === 'photos' || exitingMode === 'photos';

  const portraitLockStyle: React.CSSProperties | undefined =
    lockedRotationDeg !== null
      ? ({
          position: 'fixed',
          top: '50%',
          left: '50%',
          width: '100dvh',
          height: '100vw',
          transform: `translate(-50%, -50%) rotate(${lockedRotationDeg}deg)`,
          transformOrigin: 'center center',
          overflowY: 'auto',
          overflowX: 'hidden',
          '--app-w': '100dvh',
          '--app-h': '100vw',
        } as React.CSSProperties)
      : undefined;

  return (
    <div
      style={portraitLockStyle}
      className={lockedRotationDeg === null ? 'min-h-full w-full' : undefined}
    >
      {showHome && (
        <HomeScreen
          screenshotUrl={screenshotUrl}
          widgetScreenshotUrl={widgetScreenshotUrl}
          appLibraryScreenshotUrl={appLibraryScreenshotUrl}
          calibration={calibration}
          hotspots={hotspots}
          recordedPasscode={lockScreenSettings.recordedCode}
          acClearsLockBadges={acClearsLockBadges}
          onClearLockScreenBadges={handleClearLockScreenBadges}
          isBackground={mode !== 'home'}
          isFadingOut={homeFadingOut}
          onEnterAdmin={() => {
            setAdminInitialTab('main-page');
            transitionToMode('admin');
          }}
          onEnterUser={handleEnterUser}
          onEnterCalculator={handleEnterCalculator}
          onEnterLockScreen={handleEnterLockScreen}
          onEnterSearch={handleEnterSearch}
          onEnterPhotos={handleEnterPhotos}
        />
      )}

      {showUser && (
        <UserNotesView
          key={`user-${viewKey}`}
          folderTitle={folderTitle}
          onUpdateFolderTitle={handleUpdateFolderTitle}
          timestampHeaderText={timestampHeaderText}
          onUpdateTimestampHeaderText={handleUpdateTimestampHeaderText}
          resolvedNotes={userResolvedNotes}
          isExiting={exitingMode === 'user'}
          skipEnterAnimation={skipEnterForApp}
          onBackToHome={() => transitionToMode('home')}
          onUpdateNote={handleUpdateUserNote}
          onCreateNormalNote={handleCreateNote}
        />
      )}

      {showCalculator && (
        <CalculatorView
          key={`calc-${viewKey}`}
          secretNumber={activeSecretNumber}
          settings={calculatorSettings}
          notificationRelaySettings={notificationRelaySettings}
          isExiting={exitingMode === 'calculator'}
          skipEnterAnimation={skipEnterForApp}
          onBackToHome={() => transitionToMode('home')}
        />
      )}

      {showLockScreen && (
        <LockScreenView
          key={`lock-${viewKey}`}
          secretNumber={activeSecretNumber}
          settings={lockScreenSettings}
          notificationRelaySettings={notificationRelaySettings}
          onRecordPasscode={handleRecordPasscode}
          isExiting={exitingMode === 'lock-screen'}
          onUnlockToMain={() => transitionToMode('home')}
          onEnterAdmin={() => transitionToMode('admin')}
        />
      )}

      {showSearch && (
        <SearchView
          key={`search-${viewKey}`}
          settings={searchSettings}
          notificationRelaySettings={notificationRelaySettings}
          onUpdateSettings={handleUpdateSearchSettings}
          searchLog={searchLog}
          onAddLog={handleAddSearchLog}
          onClearLog={handleClearSearchLog}
          isExiting={exitingMode === 'search'}
          skipEnterAnimation={skipEnterForApp}
          onExternalSearchNavigate={handleMarkExternalSearchNavigate}
          onBackToHome={() => transitionToMode('home')}
        />
      )}

      {showPhotos && (
        <PhotosView
          key={`photos-${viewKey}`}
          folders={photoFolders}
          activeFolderId={activePhotoFolderId}
          onSelectFolder={handleSelectActivePhotoFolder}
          onDeletePhoto={handleDeletePhotoFromFolder}
          isExiting={exitingMode === 'photos'}
          skipEnterAnimation={skipEnterForApp}
          onFullscreenChange={setIsPhotosFullscreen}
          onBackToHome={() => transitionToMode('home')}
          onOpenSetting={() => {
            setAdminInitialTab('photos');
            transitionToMode('admin');
          }}
        />
      )}

      {mode === 'admin' && (
        <AdminNotesView
          notes={notes}
          folderTitle={folderTitle}
          onUpdateFolderTitle={handleUpdateFolderTitle}
          timestampHeaderText={timestampHeaderText}
          onUpdateTimestampHeaderText={handleUpdateTimestampHeaderText}
          notificationRelaySettings={notificationRelaySettings}
          onUpdateNotificationRelaySettings={
            handleUpdateNotificationRelaySettings
          }
          calculatorSettings={calculatorSettings}
          onUpdateCalculatorSettings={handleUpdateCalculatorSettings}
          lockScreenSettings={lockScreenSettings}
          onUpdateLockScreenSettings={handleUpdateLockScreenSettings}
          searchSettings={searchSettings}
          onUpdateSearchSettings={handleUpdateSearchSettings}
          searchLog={searchLog}
          onClearSearchLog={handleClearSearchLog}
          onEnterMode={(targetMode) => transitionToMode(targetMode)}
          screenshotUrl={screenshotUrl}
          widgetScreenshotUrl={widgetScreenshotUrl}
          appLibraryScreenshotUrl={appLibraryScreenshotUrl}
          calibration={calibration}
          hotspots={hotspots}
          onUpdateHotspots={handleUpdateHotspots}
          acClearsLockBadges={acClearsLockBadges}
          onUpdateAcClearsLockBadges={handleUpdateAcClearsLockBadges}
          initialTab={adminInitialTab}
          photoFolders={photoFolders}
          activePhotoFolderId={activePhotoFolderId}
          onUpdatePhotoFolders={handleUpdatePhotoFolders}
          onSelectActivePhotoFolder={handleSelectActivePhotoFolder}
          onBackToHome={() => transitionToMode('home')}
          onCreateNote={handleCreateNote}
          onUpdateNote={handleUpdateNote}
          onDeleteNote={handleDeleteNote}
          onReorderNotes={handleReorderNotes}
          onUploadScreenshot={handleUploadScreenshot}
          onResetScreenshot={handleResetScreenshot}
          onUploadWidgetScreenshot={handleUploadWidgetScreenshot}
          onResetWidgetScreenshot={handleResetWidgetScreenshot}
          onUploadAppLibraryScreenshot={handleUploadAppLibraryScreenshot}
          onResetAppLibraryScreenshot={handleResetAppLibraryScreenshot}
          onUpdateCalibration={handleUpdateCalibration}
        />
      )}

      <OfflineIndicator />
    </div>
  );
}
