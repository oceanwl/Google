import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Calculator,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  FolderPlus,
  Globe,
  GripVertical,
  Hash,
  ImagePlus,
  Images,
  ListOrdered,
  Lock,
  Maximize2,
  Minus,
  Move,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  SquarePen,
  Trash2,
  X,
} from 'lucide-react';
import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  DEFAULT_APP_LIBRARY_SCREENSHOT_PATH,
  DEFAULT_SCREENSHOT_PATH,
  DEFAULT_WIDGET_SCREENSHOT_PATH,
} from '../data/defaultNotes';
import {DEFAULT_PHOTO_FOLDERS, STARTER_PHOTOS} from '../data/defaultPhotos';
import {
  HOME_HOTSPOTS,
  type HomeHotspot,
  type HotspotAction,
} from '../data/hotspots';
import type {
  AppMode,
  CalculatorSettings,
  HotspotCalibration,
  LockScreenSettings,
  NoteItem,
  NotificationRelaySettings,
  PhotoFolder,
  PhotoItem,
  SearchLogItem,
  SearchRedirectMode,
  SearchSafariBarMode,
  SearchSettings,
  SettingTab,
} from '../types';
import {
  optimizeImageForUpload,
  readImageAsOriginalDataUrl,
} from '../utils/imageOptimizer';
import {
  analyzeNoteLines,
  build99Template,
  getNonEmptyLines,
} from '../utils/listEngine';
import {
  detectTelegramChats,
  dispatchSilentNotification,
  getNotificationPermissionState,
  getTelegramServerStatus,
  requestNotificationPermission,
  type TelegramServerStatus,
} from '../utils/notifications';
import {
  DEFAULT_CALCULATOR_SETTINGS,
  DEFAULT_CALIBRATION,
  DEFAULT_LOCK_SCREEN_SETTINGS,
  DEFAULT_NOTIFICATION_RELAY_SETTINGS,
  DEFAULT_SEARCH_SETTINGS,
} from '../utils/storage';
import {CalendarIconOverlay} from './CalendarIconOverlay';
import {applyCalibration} from './HomeScreen';
import {PWAInstallButton} from './PWAInstallButton';

interface AdminNotesViewProps {
  notes: NoteItem[];
  folderTitle?: string;
  onUpdateFolderTitle?: (title: string) => void;
  timestampHeaderText?: string;
  onUpdateTimestampHeaderText?: (text: string) => void;
  notificationRelaySettings?: NotificationRelaySettings;
  onUpdateNotificationRelaySettings?: (
    patch: Partial<NotificationRelaySettings>,
  ) => void;
  calculatorSettings?: CalculatorSettings;
  onUpdateCalculatorSettings?: (settings: CalculatorSettings) => void;
  lockScreenSettings?: LockScreenSettings;
  onUpdateLockScreenSettings?: (settings: LockScreenSettings) => void;
  searchSettings?: SearchSettings;
  onUpdateSearchSettings?: (patch: Partial<SearchSettings>) => void;
  searchLog?: SearchLogItem[];
  onClearSearchLog?: () => void;
  onEnterMode?: (mode: AppMode) => void;
  screenshotUrl: string;
  widgetScreenshotUrl?: string;
  appLibraryScreenshotUrl?: string;
  calibration: HotspotCalibration;
  hotspots?: HomeHotspot[];
  onUpdateHotspots?: (hotspots: HomeHotspot[]) => void;
  onBackToHome: () => void;
  onCreateNote: () => string;
  onUpdateNote: (note: NoteItem) => void;
  onDeleteNote: (id: string) => void;
  onReorderNotes?: (notes: NoteItem[]) => void;
  onUploadScreenshot: (dataUrl: string) => Promise<void>;
  onResetScreenshot: () => Promise<void>;
  onUploadWidgetScreenshot?: (dataUrl: string) => Promise<void>;
  onResetWidgetScreenshot?: () => Promise<void>;
  onUploadAppLibraryScreenshot?: (dataUrl: string) => Promise<void>;
  onResetAppLibraryScreenshot?: () => Promise<void>;
  onUpdateCalibration: (cal: HotspotCalibration) => void;
  acClearsLockBadges?: boolean;
  onUpdateAcClearsLockBadges?: (enabled: boolean) => void;
  initialTab?: SettingTab;
  photoFolders?: PhotoFolder[];
  activePhotoFolderId?: string;
  onUpdatePhotoFolders?: (folders: PhotoFolder[]) => void;
  onSelectActivePhotoFolder?: (folderId: string) => void;
}

function formatDate(ts: number): string {
  return new Date(ts).toLocaleDateString([], {
    month: 'short',
    day: 'numeric',
  });
}

function formatActionShort(action: HotspotAction): string {
  if (action.type === 'digit') return action.digit;
  if (action.type === 'admin') return 'Setting';
  if (action.type === 'user') return 'Note';
  if (action.type === 'calculator') return 'Calc';
  if (action.type === 'lock-screen') return 'Lock';
  if (action.type === 'search') return 'Search';
  if (action.type === 'photos') return 'Photos';
  if (action.type === 'calendar') return 'Calendar';
  if (action.type === 'badge-first-2') return '1st 2';
  if (action.type === 'badge-last-2') return 'Last 2';
  if (action.type === 'badge-static') return action.text;
  return 'AC';
}

function serializeAction(action: HotspotAction): string {
  if (action.type === 'digit') return `digit:${action.digit}`;
  if (action.type === 'badge-static') return `badge-static:${action.text}`;
  return action.type;
}

function parseActionValue(val: string): HotspotAction {
  if (val.startsWith('digit:')) {
    return {type: 'digit', digit: val.slice(6)};
  }
  if (val.startsWith('badge-static:')) {
    return {type: 'badge-static', text: val.slice(13) || '4'};
  }
  if (val === 'admin') return {type: 'admin'};
  if (val === 'user') return {type: 'user'};
  if (val === 'calculator') return {type: 'calculator'};
  if (val === 'lock-screen') return {type: 'lock-screen'};
  if (val === 'search') return {type: 'search'};
  if (val === 'photos') return {type: 'photos'};
  if (val === 'calendar') return {type: 'calendar'};
  if (val === 'badge-first-2') return {type: 'badge-first-2'};
  if (val === 'badge-last-2') return {type: 'badge-last-2'};
  return {type: 'clear'};
}

function formatPhotoTimestamp(ts: number): {dateText: string; timeText: string} {
  const d = new Date(ts);
  const dateText = d.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
  const timeText = d
    .toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    })
    .toUpperCase();
  return {dateText, timeText};
}

export const AdminNotesView: React.FC<AdminNotesViewProps> = ({
  notes,
  folderTitle = 'List',
  onUpdateFolderTitle,
  timestampHeaderText = '',
  onUpdateTimestampHeaderText,
  notificationRelaySettings = DEFAULT_NOTIFICATION_RELAY_SETTINGS,
  onUpdateNotificationRelaySettings,
  calculatorSettings = DEFAULT_CALCULATOR_SETTINGS,
  onUpdateCalculatorSettings,
  lockScreenSettings = DEFAULT_LOCK_SCREEN_SETTINGS,
  onUpdateLockScreenSettings,
  searchSettings = DEFAULT_SEARCH_SETTINGS,
  onUpdateSearchSettings,
  searchLog = [],
  onClearSearchLog,
  onEnterMode,
  screenshotUrl,
  calibration,
  hotspots = HOME_HOTSPOTS,
  onUpdateHotspots,
  onBackToHome,
  onCreateNote,
  onUpdateNote,
  onDeleteNote,
  onReorderNotes,
  onUploadScreenshot,
  onResetScreenshot,
  onUploadWidgetScreenshot,
  onResetWidgetScreenshot,
  onUploadAppLibraryScreenshot,
  onResetAppLibraryScreenshot,
  onUpdateCalibration,
  widgetScreenshotUrl = DEFAULT_WIDGET_SCREENSHOT_PATH,
  appLibraryScreenshotUrl = DEFAULT_APP_LIBRARY_SCREENSHOT_PATH,
  acClearsLockBadges = true,
  onUpdateAcClearsLockBadges,
  initialTab = 'main-page',
  photoFolders = DEFAULT_PHOTO_FOLDERS,
  activePhotoFolderId = DEFAULT_PHOTO_FOLDERS[0].id,
  onUpdatePhotoFolders,
  onSelectActivePhotoFolder,
}) => {
  const [activeTab, setActiveTab] = useState<SettingTab>(initialTab);
  const [isFunctionDropdownOpen, setIsFunctionDropdownOpen] = useState(false);
  const functionDropdownRef = useRef<HTMLDivElement | null>(null);
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [editingFolderId, setEditingFolderId] = useState<string>(
    activePhotoFolderId || photoFolders[0]?.id || '',
  );
  const [isUploadingPhotos, setIsUploadingPhotos] = useState(false);
  const [photoUploadMsg, setPhotoUploadMsg] = useState<string | null>(null);
  const folderPhotosInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (!isFunctionDropdownOpen) return;
    const handleClickOutside = (e: MouseEvent | TouchEvent) => {
      if (
        functionDropdownRef.current &&
        !functionDropdownRef.current.contains(e.target as Node)
      ) {
        setIsFunctionDropdownOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsFunctionDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('touchstart', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isFunctionDropdownOpen]);

  useEffect(() => {
    if (!photoFolders.some((f) => f.id === editingFolderId)) {
      setEditingFolderId(photoFolders[0]?.id || '');
    }
  }, [photoFolders, editingFolderId]);
  const [notifPerm, setNotifPerm] = useState(() =>
    getNotificationPermissionState(),
  );

  const [selectedZoneId, setSelectedZoneId] = useState<string>('all');
  const [showTargetPicker, setShowTargetPicker] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadSuccessMsg, setUploadSuccessMsg] = useState<string | null>(null);
  const [silentNotifTestMsg, setSilentNotifTestMsg] = useState<string | null>(
    null,
  );
  const [telegramRelayMsg, setTelegramRelayMsg] = useState<string | null>(null);
  const [isDetectingTelegram, setIsDetectingTelegram] = useState(false);
  const [telegramServerStatus, setTelegramServerStatus] =
    useState<TelegramServerStatus>({
      serverBotConfigured: false,
      serverChatConfigured: false,
    });
  const [isSavingImage, setIsSavingImage] = useState(false);
  const [isSavingWidgetImage, setIsSavingWidgetImage] = useState(false);
  const [widgetUploadError, setWidgetUploadError] = useState<string | null>(
    null,
  );
  const [widgetUploadSuccessMsg, setWidgetUploadSuccessMsg] = useState<
    string | null
  >(null);
  const [isSavingAppLibImage, setIsSavingAppLibImage] = useState(false);
  const [appLibUploadError, setAppLibUploadError] = useState<string | null>(null);
  const [appLibUploadSuccessMsg, setAppLibUploadSuccessMsg] = useState<
    string | null
  >(null);

  useEffect(() => {
    if (activeTab !== 'main-page') return;
    let active = true;
    void getTelegramServerStatus(true).then((status) => {
      if (active) setTelegramServerStatus(status);
    });
    return () => {
      active = false;
    };
  }, [activeTab]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const widgetFileInputRef = useRef<HTMLInputElement | null>(null);
  const appLibFileInputRef = useRef<HTMLInputElement | null>(null);
  const wallpaperInputRef = useRef<HTMLInputElement | null>(null);
  const calibrationRef = useRef(calibration);
  const selectedZoneIdRef = useRef(selectedZoneId);
  const holdTimeoutRef = useRef<number | null>(null);
  const holdIntervalRef = useRef<number | null>(null);
  const didRepeatRef = useRef(false);

  // Virtual Joystick & Vertical Size Slide Bar State
  const [knobOffset, setKnobOffset] = useState<{x: number; y: number}>({x: 0, y: 0});
  const joystickBaseRef = useRef<HTMLDivElement | null>(null);
  const isDraggingJoystickRef = useRef(false);
  const vectorRef = useRef<{x: number; y: number}>({x: 0, y: 0});
  const joystickLoopRef = useRef<number | null>(null);
  const sizeTrackRef = useRef<HTMLDivElement | null>(null);
  const isDraggingSizeRef = useRef(false);

  useEffect(() => {
    calibrationRef.current = calibration;
  }, [calibration]);

  useEffect(() => {
    selectedZoneIdRef.current = selectedZoneId;
  }, [selectedZoneId]);

  const stopDirectionHold = () => {
    if (holdTimeoutRef.current !== null) {
      window.clearTimeout(holdTimeoutRef.current);
      holdTimeoutRef.current = null;
    }
    if (holdIntervalRef.current !== null) {
      window.clearInterval(holdIntervalRef.current);
      holdIntervalRef.current = null;
    }
  };

  const stopJoystickLoop = () => {
    if (joystickLoopRef.current !== null) {
      window.clearInterval(joystickLoopRef.current);
      joystickLoopRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      stopDirectionHold();
      stopJoystickLoop();
    };
  }, []);

  const nudgeCalibration = (deltaX: number, deltaY: number) => {
    const cur = calibrationRef.current;
    const targetId = selectedZoneIdRef.current;
    const clamp = (val: number, min: number, max: number) =>
      Math.round(Math.min(max, Math.max(min, val)) * 100) / 100;

    let next: HotspotCalibration;
    if (targetId === 'all') {
      next = {
        ...cur,
        offsetX: clamp(cur.offsetX + deltaX, -40, 40),
        offsetY: clamp(cur.offsetY + deltaY, -40, 40),
      };
    } else {
      const existingIndiv = cur.individual?.[targetId] ?? {
        offsetX: 0,
        offsetY: 0,
        scaleX: 1,
        scaleY: 1,
      };
      next = {
        ...cur,
        individual: {
          ...(cur.individual ?? {}),
          [targetId]: {
            ...existingIndiv,
            offsetX: clamp(existingIndiv.offsetX + deltaX, -90, 90),
            offsetY: clamp(existingIndiv.offsetY + deltaY, -90, 90),
          },
        },
      };
    }

    calibrationRef.current = next;
    onUpdateCalibration(next);
  };

  const stepCalibration = (dir: 'up' | 'down' | 'left' | 'right') => {
    const step = 0.5;
    if (dir === 'up') nudgeCalibration(0, -step);
    else if (dir === 'down') nudgeCalibration(0, step);
    else if (dir === 'left') nudgeCalibration(-step, 0);
    else if (dir === 'right') nudgeCalibration(step, 0);
  };

  const startDirectionHold = (dir: 'up' | 'down' | 'left' | 'right') => {
    stopDirectionHold();
    didRepeatRef.current = false;
    stepCalibration(dir);
    holdTimeoutRef.current = window.setTimeout(() => {
      didRepeatRef.current = true;
      holdIntervalRef.current = window.setInterval(() => {
        stepCalibration(dir);
      }, 70);
    }, 300);
  };

  const setScaleCalibration = (newScale: number) => {
    const cur = calibrationRef.current;
    const targetId = selectedZoneIdRef.current;
    const clamp = (val: number, min: number, max: number) =>
      Math.round(Math.min(max, Math.max(min, val)) * 100) / 100;

    let next: HotspotCalibration;
    if (targetId === 'all') {
      const clamped = clamp(newScale, 0.5, 2.0);
      next = {
        ...cur,
        scaleX: clamped,
        scaleY: clamped,
      };
    } else {
      const existingIndiv = cur.individual?.[targetId] ?? {
        offsetX: 0,
        offsetY: 0,
        scaleX: 1,
        scaleY: 1,
      };
      const clamped = clamp(newScale, 0.25, 3.0);
      next = {
        ...cur,
        individual: {
          ...(cur.individual ?? {}),
          [targetId]: {
            ...existingIndiv,
            scaleX: clamped,
            scaleY: clamped,
          },
        },
      };
    }

    calibrationRef.current = next;
    onUpdateCalibration(next);
  };

  const updateJoystickVector = (clientX: number, clientY: number) => {
    if (!joystickBaseRef.current) return;
    const rect = joystickBaseRef.current.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    const dx = clientX - centerX;
    const dy = clientY - centerY;
    const dist = Math.hypot(dx, dy);
    const maxRadius = Math.max(10, rect.width * 0.28);
    const clampedDist = Math.min(dist, maxRadius);
    const angle = Math.atan2(dy, dx);
    const knobX = Math.cos(angle) * clampedDist;
    const knobY = Math.sin(angle) * clampedDist;
    setKnobOffset({x: knobX, y: knobY});
    vectorRef.current = {x: knobX / maxRadius, y: knobY / maxRadius};
  };

  const updateVerticalSizeFromClientY = (clientY: number) => {
    if (!sizeTrackRef.current) return;
    const rect = sizeTrackRef.current.getBoundingClientRect();
    if (rect.height <= 0) return;
    const minVal = selectedZoneIdRef.current === 'all' ? 0.5 : 0.25;
    const maxVal = selectedZoneIdRef.current === 'all' ? 2.0 : 3.0;
    const ratioFromBottom = Math.min(1, Math.max(0, (rect.bottom - clientY) / rect.height));
    setScaleCalibration(minVal + ratioFromBottom * (maxVal - minVal));
  };

  const handleSizePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    isDraggingSizeRef.current = true;
    updateVerticalSizeFromClientY(e.clientY);
  };

  const handleSizePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingSizeRef.current) return;
    updateVerticalSizeFromClientY(e.clientY);
  };

  const handleSizePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // safe
    }
    isDraggingSizeRef.current = false;
  };

  const handleJoystickPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    isDraggingJoystickRef.current = true;
    updateJoystickVector(e.clientX, e.clientY);

    stopJoystickLoop();
    joystickLoopRef.current = window.setInterval(() => {
      const {x, y} = vectorRef.current;
      const mag = Math.hypot(x, y);
      if (mag > 0.1) {
        const speed = (mag ** 1.3) * 0.75;
        const deltaX = (x / mag) * speed;
        const deltaY = (y / mag) * speed;
        nudgeCalibration(deltaX, deltaY);
      }
    }, 45);
  };

  const handleJoystickPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingJoystickRef.current) return;
    updateJoystickVector(e.clientX, e.clientY);
  };

  const handleJoystickPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // safe
    }
    isDraggingJoystickRef.current = false;
    vectorRef.current = {x: 0, y: 0};
    setKnobOffset({x: 0, y: 0});
    stopJoystickLoop();
  };

  const selectedHotspot = useMemo(
    () =>
      selectedZoneId === 'all'
        ? null
        : hotspots.find((h) => h.id === selectedZoneId) ?? null,
    [hotspots, selectedZoneId],
  );

  const currentCalibrationVals = useMemo(() => {
    if (selectedZoneId === 'all') {
      return {
        offsetX: calibration.offsetX,
        offsetY: calibration.offsetY,
        scaleX: calibration.scaleX,
        scaleY: calibration.scaleY,
      };
    }
    const indiv = calibration.individual?.[selectedZoneId];
    return (
      indiv ?? {
        offsetX: 0,
        offsetY: 0,
        scaleX: 1,
        scaleY: 1,
      }
    );
  }, [calibration, selectedZoneId]);

  const currentScale = useMemo(() => {
    return (
      Math.round(
        ((currentCalibrationVals.scaleX + currentCalibrationVals.scaleY) / 2) *
          100,
      ) / 100
    );
  }, [currentCalibrationVals]);

  const handleRenameZone = (zoneId: string, newLabel: string) => {
    if (!onUpdateHotspots) return;
    onUpdateHotspots(
      hotspots.map((h) => (h.id === zoneId ? {...h, label: newLabel} : h)),
    );
  };

  const handleChangeZoneAction = (zoneId: string, actionStr: string) => {
    if (!onUpdateHotspots) return;
    const action = parseActionValue(actionStr);
    onUpdateHotspots(
      hotspots.map((h) => (h.id === zoneId ? {...h, action} : h)),
    );
  };

  const handleDeleteZone = (zoneId: string) => {
    if (!onUpdateHotspots || hotspots.length <= 1) return;
    onUpdateHotspots(hotspots.filter((h) => h.id !== zoneId));
    if (calibration.individual?.[zoneId]) {
      const nextIndiv = {...calibration.individual};
      delete nextIndiv[zoneId];
      onUpdateCalibration({...calibration, individual: nextIndiv});
    }
    setSelectedZoneId('all');
  };

  const handleResetZoneOrAll = () => {
    if (selectedZoneId === 'all') {
      onUpdateCalibration(DEFAULT_CALIBRATION);
    } else {
      const nextIndiv = {...(calibration.individual ?? {})};
      delete nextIndiv[selectedZoneId];
      onUpdateCalibration({...calibration, individual: nextIndiv});
    }
  };

  const [draggedNoteId, setDraggedNoteId] = useState<string | null>(null);

  const filteredNotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return notes;
    return notes.filter((n) => {
      return (
        n.title.toLowerCase().includes(q) ||
        n.content.toLowerCase().includes(q)
      );
    });
  }, [notes, searchQuery]);

  const handleMoveNote = (noteId: string, direction: -1 | 1) => {
    const currentIndex = notes.findIndex((n) => n.id === noteId);
    if (currentIndex === -1) return;
    const targetIndex = currentIndex + direction;
    if (targetIndex < 0 || targetIndex >= notes.length) return;

    const newNotes = [...notes];
    const [moved] = newNotes.splice(currentIndex, 1);
    newNotes.splice(targetIndex, 0, moved);

    onReorderNotes?.(newNotes);
  };

  const handleDropOnNote = (targetNoteId: string) => {
    if (!draggedNoteId || draggedNoteId === targetNoteId) {
      setDraggedNoteId(null);
      return;
    }
    const fromIndex = notes.findIndex((n) => n.id === draggedNoteId);
    const toIndex = notes.findIndex((n) => n.id === targetNoteId);
    if (fromIndex === -1 || toIndex === -1) {
      setDraggedNoteId(null);
      return;
    }

    const newNotes = [...notes];
    const [moved] = newNotes.splice(fromIndex, 1);
    newNotes.splice(toIndex, 0, moved);

    setDraggedNoteId(null);
    onReorderNotes?.(newNotes);
  };

  const activeNote = useMemo(
    () => notes.find((n) => n.id === selectedNoteId) ?? null,
    [notes, selectedNoteId],
  );

  const activeAnalysis = useMemo(
    () => (activeNote ? analyzeNoteLines(activeNote.content) : null),
    [activeNote],
  );

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);
    setUploadSuccessMsg(null);

    if (!file.type.startsWith('image/')) {
      setUploadError('Please select a valid image file (PNG, JPG, or WebP).');
      return;
    }

    setIsSavingImage(true);
    try {
      const originalDataUrl = await readImageAsOriginalDataUrl(file);
      await onUploadScreenshot(originalDataUrl);
      setUploadSuccessMsg('Main screen picture updated! It now covers the whole screen.');
      setTimeout(() => setUploadSuccessMsg(null), 4000);
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Failed to save picture.',
      );
    } finally {
      setIsSavingImage(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleAppLibraryFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    if (!file || !onUploadAppLibraryScreenshot) return;
    setAppLibUploadError(null);
    setAppLibUploadSuccessMsg(null);

    if (!file.type.startsWith('image/')) {
      setAppLibUploadError(
        'Please select a valid image file (PNG, JPG, or WebP).',
      );
      return;
    }

    setIsSavingAppLibImage(true);
    try {
      const originalDataUrl = await readImageAsOriginalDataUrl(file);
      await onUploadAppLibraryScreenshot(originalDataUrl);
      setAppLibUploadSuccessMsg(
        'App Library picture updated at full original quality!',
      );
      setTimeout(() => setAppLibUploadSuccessMsg(null), 4000);
    } catch (err) {
      setAppLibUploadError(
        err instanceof Error ? err.message : 'Failed to save picture.',
      );
    } finally {
      setIsSavingAppLibImage(false);
      if (appLibFileInputRef.current) {
        appLibFileInputRef.current.value = '';
      }
    }
  };

  const handleWidgetFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    if (!file || !onUploadWidgetScreenshot) return;
    setWidgetUploadError(null);
    setWidgetUploadSuccessMsg(null);

    if (!file.type.startsWith('image/')) {
      setWidgetUploadError(
        'Please select a valid image file (PNG, JPG, or WebP).',
      );
      return;
    }

    setIsSavingWidgetImage(true);
    try {
      const originalDataUrl = await readImageAsOriginalDataUrl(file);
      await onUploadWidgetScreenshot(originalDataUrl);
      setWidgetUploadSuccessMsg(
        'Widget Page picture updated at full original quality!',
      );
      setTimeout(() => setWidgetUploadSuccessMsg(null), 4000);
    } catch (err) {
      setWidgetUploadError(
        err instanceof Error ? err.message : 'Failed to save picture.',
      );
    } finally {
      setIsSavingWidgetImage(false);
      if (widgetFileInputRef.current) {
        widgetFileInputRef.current.value = '';
      }
    }
  };

  const handleSetTargetLine = (note: NoteItem, targetIndex: number) => {
    const lines = getNonEmptyLines(note.content);
    const updated = lines.map((line, idx) => {
      const stripped = line
        .replace(/\s*#+\s*$/, '')
        .replace(/^#+\s+/, '')
        .replace(/\s+#(?=\s|$)/g, '')
        .trim();
      return idx === targetIndex ? `${stripped} #` : stripped;
    });

    onUpdateNote({
      ...note,
      content: updated.join('\n'),
      updatedAt: Date.now(),
    });
    setShowTargetPicker(false);
  };

  // NOTE EDITOR INSIDE LIST TAB
  if (activeNote && activeAnalysis) {
    const lines = getNonEmptyLines(activeNote.content);

    return (
      <div
        className="flex min-h-[var(--app-h,100dvh)] w-full flex-col bg-white text-neutral-900 animate-slide-in-left"
        style={{paddingTop: '2mm'}}
      >
        <header
          className="relative z-20 w-full box-border flex items-center justify-between border-b border-neutral-100 bg-transparent px-2 pb-2"
          style={{paddingTop: 'calc(env(safe-area-inset-top, 0px) + 8px)'}}
        >
          <button
            type="button"
            onClick={() => setSelectedNoteId(null)}
            className="flex min-h-[44px] items-center gap-0.5 px-2 text-[17px] font-medium text-blue-600 active:opacity-60"
          >
            <ChevronLeft className="h-6 w-6 -ml-1 stroke-[2.2]" />
            <span>Setting</span>
          </button>

          <div className="flex items-center gap-1 pr-1">
            {lines.length === 0 && (
              <button
                type="button"
                onClick={() =>
                  onUpdateNote({
                    ...activeNote,
                    content: build99Template(),
                    updatedAt: Date.now(),
                  })
                }
                className="flex min-h-[44px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-blue-600 hover:bg-blue-50 whitespace-nowrap shrink-0"
              >
                <ListOrdered className="h-4 w-4" />
                <span>Insert 99 Template</span>
              </button>
            )}

            {lines.length > 0 && (
              <button
                type="button"
                onClick={() => setShowTargetPicker(true)}
                className="flex min-h-[44px] items-center gap-1 rounded-lg px-2.5 text-xs font-medium text-neutral-700 hover:bg-neutral-100 whitespace-nowrap shrink-0"
              >
                <Hash className="h-3.5 w-3.5 text-blue-600" />
                <span>Pick #</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                onDeleteNote(activeNote.id);
                setSelectedNoteId(null);
              }}
              aria-label="Delete note"
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-neutral-400 hover:bg-red-50 hover:text-red-600 transition-colors"
            >
              <Trash2 className="h-5 w-5" />
            </button>
          </div>
        </header>

        <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-5 pb-12 pt-4">
          {/* Read-only Note Timestamp */}
          <p className="mb-3 text-center text-xs font-medium text-neutral-400">
            {new Date(activeNote.updatedAt).toLocaleString([], {
              month: 'long',
              day: 'numeric',
              year: 'numeric',
              hour: 'numeric',
              minute: '2-digit',
            })}
          </p>

          <input
            type="text"
            value={activeNote.title}
            onChange={(e) =>
              onUpdateNote({
                ...activeNote,
                title: e.target.value,
                updatedAt: Date.now(),
              })
            }
            placeholder="Note Title"
            className="w-full bg-transparent font-display text-[26px] font-bold tracking-tight text-neutral-900 placeholder:text-neutral-300 focus:outline-none"
          />

          {/* Unboxed status line for secret # rule */}
          <div className="mt-2 flex flex-wrap items-center gap-2 border-b border-neutral-100 pb-3 text-xs text-neutral-500">
            <span className="tabular-nums font-medium text-neutral-700">
              {activeAnalysis.totalNonEmptyLines}{' '}
              {activeAnalysis.totalNonEmptyLines === 1 ? 'item' : 'items'}
            </span>
            <span aria-hidden="true">·</span>
            {activeAnalysis.targetNames.length > 0 ? (
              <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Secret # active: {activeAnalysis.targetNames[0]}
              </span>
            ) : activeAnalysis.isSpecial99List ? (
              <span className="font-medium text-blue-700">
                Add # beside one name to assign the secret number
              </span>
            ) : (
              <span>
                Standard note (add # at the end of a line to activate secret numbering)
              </span>
            )}
          </div>

          <textarea
            value={activeNote.content}
            onChange={(e) =>
              onUpdateNote({
                ...activeNote,
                content: e.target.value,
                updatedAt: Date.now(),
              })
            }
            placeholder={
              'Enter one item per line...\nAdd # at the end of any line to activate secret numbering.'
            }
            className="mt-4 w-full flex-1 resize-none bg-transparent text-[16px] leading-[1.6] text-neutral-800 placeholder:text-neutral-300 focus:outline-none"
          />
        </main>

        {/* Quick Target # Picker Sheet */}
        {showTargetPicker && (
          <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4"
            onClick={() => setShowTargetPicker(false)}
          >
            <div
              className="flex max-h-[calc(var(--app-h,100dvh)*0.8)] w-full max-w-md flex-col rounded-t-3xl sm:rounded-2xl bg-white shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-neutral-100 px-5 py-4">
                <h3 className="font-display text-base font-semibold text-neutral-900">
                  Select Secret # Target Item
                </h3>
                <button
                  type="button"
                  onClick={() => setShowTargetPicker(false)}
                  aria-label="Close target picker"
                  className="flex h-10 w-10 items-center justify-center rounded-full text-neutral-500 hover:bg-neutral-100"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <ul className="flex-1 overflow-y-auto divide-y divide-neutral-100 px-3 py-2">
                {lines.map((line, idx) => {
                  const hasHash =
                    /\s*#(?:\s*\d+)?$/.test(line) ||
                    /^#\s+/.test(line) ||
                    /(?:^|\s)#(?:\s|\d|$)/.test(line);
                  return (
                    <li key={`${idx}-${line}`}>
                      <button
                        type="button"
                        onClick={() => handleSetTargetLine(activeNote, idx)}
                        className="flex min-h-[44px] w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm hover:bg-neutral-50"
                      >
                        <span className="flex items-center gap-2.5 truncate">
                          <span className="w-6 text-right text-xs text-neutral-400 tabular-nums">
                            {idx + 1}.
                          </span>
                          <span className="truncate text-neutral-900">
                            {line}
                          </span>
                        </span>
                        {hasHash && (
                          <span className="ml-2 shrink-0 text-xs font-semibold text-blue-600">
                            Target #
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
        )}
      </div>
    );
  }

  const tabs: {id: SettingTab; label: string}[] = [
    {id: 'main-page', label: 'Main Page'},
    {id: 'lock-screen', label: 'Lock Screen'},
    {id: 'note', label: 'Notes'},
    {id: 'calculator', label: 'Calculator'},
    {id: 'search', label: 'Search'},
    {id: 'photos', label: 'Photos'},
  ];

  // UNIFIED SETTING PAGE WITH FUNCTION DROPDOWN
  return (
    <div
      className="flex min-h-[var(--app-h,100dvh)] w-full flex-col bg-[#F0F4F8] text-neutral-900"
      style={{paddingTop: '2mm'}}
    >
      <header
        className="relative z-20 w-full box-border bg-transparent px-3 sm:px-5 pb-2.5"
        style={{paddingTop: 'calc(env(safe-area-inset-top, 0px) + 10px)'}}
      >
        <div className="mx-auto flex w-full max-w-4xl items-center justify-between px-1">
          <div className="flex items-center gap-3">
            <h1 className="font-display text-[34px] font-bold leading-tight tracking-tight text-neutral-900">
              Setting
            </h1>
            <button
              type="button"
              onClick={onBackToHome}
              aria-label="Back to Home"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white shadow-xs border border-blue-200/90 text-blue-600 hover:bg-blue-50 active:scale-95 transition-transform"
            >
              <ChevronLeft className="h-6 w-6 stroke-[2.3] -ml-0.5" />
            </button>
          </div>
          <PWAInstallButton variant="compact" />
        </div>
      </header>
      <main className="mx-auto w-full max-w-4xl flex-1 px-3 sm:px-5 pb-24">

        {/* Dropdown Selection for Different Setting Functions */}
        <div className="mt-3.5 px-0.5" ref={functionDropdownRef}>
          <label id="setting-function-label" className="sr-only">
            Select Setting Function
          </label>
          <div className="relative">
            <button
              type="button"
              id="setting-function-select"
              aria-haspopup="listbox"
              aria-expanded={isFunctionDropdownOpen}
              aria-labelledby="setting-function-label setting-function-select"
              onClick={() => setIsFunctionDropdownOpen((prev) => !prev)}
              className="flex w-full items-center justify-between rounded-2xl border border-neutral-200/90 bg-white py-3.5 pl-4 pr-4 text-[16px] font-semibold text-neutral-900 shadow-xs focus:border-blue-500 focus:ring-2 focus:ring-blue-100 focus:outline-none transition-all cursor-pointer text-left"
            >
              <span>{tabs.find((t) => t.id === activeTab)?.label ?? 'Main Page'}</span>
              <div
                className={`text-neutral-500 transition-transform duration-200 ${
                  isFunctionDropdownOpen ? 'rotate-180' : ''
                }`}
              >
                <ChevronDown className="h-5 w-5 stroke-[2.2]" />
              </div>
            </button>

            {isFunctionDropdownOpen && (
              <div
                role="listbox"
                aria-labelledby="setting-function-label"
                className="absolute left-0 right-0 top-full mt-2 z-50 overflow-hidden rounded-2xl border border-neutral-200/90 bg-white p-1.5 shadow-xl transition-all"
              >
                {tabs.map((tab) => {
                  const isSelected = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onClick={() => {
                        setActiveTab(tab.id);
                        setIsFunctionDropdownOpen(false);
                      }}
                      className={`flex w-full items-center px-3.5 py-3 rounded-xl text-[16px] transition-colors cursor-pointer text-left ${
                        isSelected
                          ? 'font-bold text-neutral-950 bg-neutral-100/90'
                          : 'font-normal text-neutral-700 hover:bg-neutral-50 hover:text-neutral-900'
                      }`}
                    >
                      <span className="flex-1">{tab.label}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* TAB 1: MAIN PAGE */}
        {activeTab === 'main-page' && (
          <div className="mt-4 space-y-5">
            {/* Hidden shared file input for camera/gallery photo selection */}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="hidden"
            />
            <input
              ref={widgetFileInputRef}
              type="file"
              accept="image/*"
              onChange={handleWidgetFileChange}
              className="hidden"
            />
            <input
              ref={appLibFileInputRef}
              type="file"
              accept="image/*"
              onChange={handleAppLibraryFileChange}
              className="hidden"
            />

            {/* Main Page: App Mapping Preview + Singular Direction Pad */}
            <section className="rounded-2xl bg-white p-3.5 sm:p-5 shadow-xs">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display flex items-center gap-1.5 text-[15px] sm:text-base font-semibold text-neutral-900">
                  <SlidersHorizontal className="h-4 w-4 text-blue-600" />
                  <span>Main Page</span>
                </h2>
                <div className="flex items-center gap-1.5">
                  {selectedZoneId !== 'all' && (
                    <button
                      type="button"
                      onClick={() => setSelectedZoneId('all')}
                      className="min-h-[34px] rounded-lg border border-neutral-200 bg-white px-2.5 text-xs font-medium text-neutral-700 hover:bg-neutral-50"
                    >
                      All Zones
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleResetZoneOrAll}
                    className="min-h-[34px] px-2 text-xs font-semibold text-blue-600 hover:underline"
                  >
                    {selectedZoneId === 'all' ? 'Reset All' : 'Reset Zone'}
                  </button>
                </div>
              </div>

              <div className="flex flex-row items-center justify-center gap-3 sm:gap-6 w-full">
                {/* App Mapping Preview (much larger than joystick and vertical slider) */}
                <div className="flex-1 min-w-0 max-w-[300px] sm:max-w-[340px] overflow-hidden rounded-2xl bg-black shadow-lg ring-1 ring-black/10">
                  <div className="relative aspect-[471/1024] w-full overflow-hidden">
                    <img
                      src={screenshotUrl}
                      alt="Uploaded Home Screen preview"
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-fill"
                    />
                    {hotspots.map((hotspot) => {
                      const style = applyCalibration(hotspot, calibration);
                      const isSelected = selectedZoneId === hotspot.id;
                      const isDimmed =
                        selectedZoneId !== 'all' && !isSelected;
                      const isBadge =
                        hotspot.action.type === 'badge-first-2' ||
                        hotspot.action.type === 'badge-last-2' ||
                        hotspot.action.type === 'badge-static';

                      if (hotspot.action.type === 'calendar') {
                        return (
                          <button
                            key={hotspot.id}
                            type="button"
                            onClick={() => setSelectedZoneId(hotspot.id)}
                            title={`Select ${hotspot.label}`}
                            style={style}
                            className={`absolute overflow-hidden rounded-[22%] transition ${
                              isSelected
                                ? 'z-30 ring-2 ring-emerald-400 shadow-lg'
                                : `z-20 ring-1 ring-sky-400/80 ${isDimmed ? 'opacity-40' : ''}`
                            }`}
                          >
                            <CalendarIconOverlay className="pointer-events-none" />
                          </button>
                        );
                      }

                      if (isBadge) {
                        const hasCode = /^\d{4}$/.test(
                          lockScreenSettings.recordedCode || '',
                        );
                        const badgeDigits =
                          hotspot.action.type === 'badge-first-2'
                            ? hasCode
                              ? lockScreenSettings.recordedCode.slice(0, 2)
                              : '12'
                            : hotspot.action.type === 'badge-last-2'
                              ? hasCode
                                ? lockScreenSettings.recordedCode.slice(2, 4)
                                : '34'
                              : hotspot.action.type === 'badge-static'
                                ? hotspot.action.text
                                : '';
                        const isSingleChar = badgeDigits.length <= 1;
                        return (
                          <button
                            key={hotspot.id}
                            type="button"
                            onClick={() => setSelectedZoneId(hotspot.id)}
                            title={`Select ${hotspot.label}`}
                            style={style}
                            className={`absolute flex items-center justify-center rounded-full text-white transition ${
                              isSelected
                                ? 'z-30 ring-2 ring-emerald-300 shadow-lg'
                                : `z-25 ring-1 ring-white/80 ${isDimmed ? 'opacity-40' : ''}`
                            }`}
                          >
                            {isSingleChar ? (
                              <svg
                                viewBox="0 0 28 28"
                                preserveAspectRatio="none"
                                className="block h-full w-full pointer-events-none"
                              >
                                <rect
                                  x="0"
                                  y="0"
                                  width="28"
                                  height="28"
                                  rx="14"
                                  fill="#EA4B46"
                                />
                                <text
                                  x="14"
                                  y="20.3"
                                  textAnchor="middle"
                                  fill="#FFFFFF"
                                  fontSize="18"
                                  fontWeight="500"
                                  fontFamily="-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'SF Pro Display', 'Helvetica Neue', sans-serif"
                                >
                                  {badgeDigits}
                                </text>
                              </svg>
                            ) : (
                              <svg
                                viewBox="0 0 30 26"
                                preserveAspectRatio="none"
                                className="block h-full w-full pointer-events-none"
                              >
                                <rect
                                  x="0"
                                  y="0"
                                  width="30"
                                  height="26"
                                  rx="13"
                                  fill="#EA4B46"
                                />
                                <text
                                  x="15"
                                  y="19.1"
                                  textAnchor="middle"
                                  fill="#FFFFFF"
                                  fontSize="17.2"
                                  fontWeight="500"
                                  letterSpacing="-0.2"
                                  fontFamily="-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'SF Pro Display', 'Helvetica Neue', sans-serif"
                                >
                                  {badgeDigits}
                                </text>
                              </svg>
                            )}
                          </button>
                        );
                      }

                      const isSpecial =
                        hotspot.action.type === 'admin' ||
                        hotspot.action.type === 'user' ||
                        hotspot.action.type === 'calculator' ||
                        hotspot.action.type === 'lock-screen' ||
                        hotspot.action.type === 'search' ||
                        hotspot.action.type === 'photos' ||
                        hotspot.action.type === 'clear';
                      return (
                        <button
                          key={hotspot.id}
                          type="button"
                          onClick={() => setSelectedZoneId(hotspot.id)}
                          title={`Select ${hotspot.label}`}
                          style={style}
                          className={`absolute flex items-center justify-center rounded-lg border text-[8px] sm:text-[10px] font-bold leading-none text-white transition ${
                            isSelected
                              ? 'z-20 border-emerald-300 bg-emerald-500/55 ring-2 ring-white shadow-lg'
                              : isSpecial
                                ? `border-blue-400 bg-blue-500/40 ${isDimmed ? 'opacity-40' : ''}`
                                : `border-sky-400 bg-sky-500/35 ${isDimmed ? 'opacity-40' : ''}`
                          }`}
                        >
                          <span className="rounded bg-black/75 px-1 py-0.5 text-center truncate max-w-full">
                            {hotspot.action.type === 'digit'
                              ? hotspot.action.digit
                              : hotspot.action.type === 'admin'
                                ? 'SETTING'
                                : hotspot.action.type === 'user'
                                  ? 'NOTE'
                                  : hotspot.action.type === 'calculator'
                                    ? 'CALC'
                                    : hotspot.action.type === 'lock-screen'
                                      ? 'LOCK'
                                      : hotspot.action.type === 'search'
                                        ? 'SEARCH'
                                        : hotspot.action.type === 'photos'
                                          ? 'PHOTOS'
                                          : 'AC'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Compact Controls Beside Screen Mapping: Joystick & Vertical Size Adjuster Below */}
                <div className="flex flex-col items-center gap-3.5 select-none w-[92px] sm:w-[114px] shrink-0">
                  {/* Active Target Zone Label */}
                  <div className="flex flex-col items-center text-center w-full gap-0.5">
                    <span className="text-[9px] font-bold uppercase tracking-wider text-blue-600">
                      Target
                    </span>
                    <p className="w-full truncate text-[11px] sm:text-xs font-bold text-neutral-800">
                      {selectedHotspot ? selectedHotspot.label : 'All Zones'}
                    </p>
                  </div>

                  {/* Virtual Analog Joystick with Larger Thumb Toggle */}
                  <div className="flex flex-col items-center gap-1 w-full">
                    <div
                      ref={joystickBaseRef}
                      onPointerDown={handleJoystickPointerDown}
                      onPointerMove={handleJoystickPointerMove}
                      onPointerUp={handleJoystickPointerUp}
                      onPointerCancel={handleJoystickPointerUp}
                      className="relative flex h-[72px] w-[72px] sm:h-[92px] sm:w-[92px] items-center justify-center rounded-full border-2 border-blue-200/90 bg-gradient-to-b from-blue-50/70 via-slate-50 to-blue-100/50 shadow-inner select-none touch-none cursor-pointer"
                    >
                      {/* Crosshair guide lines */}
                      <div className="pointer-events-none absolute h-full w-[1px] bg-blue-200/60" />
                      <div className="pointer-events-none absolute w-full h-[1px] bg-blue-200/60" />

                      {/* Outer concentric guide circle */}
                      <div className="pointer-events-none absolute h-12 w-12 sm:h-16 sm:w-16 rounded-full border border-dashed border-blue-300/40" />

                      {/* Inner deadzone circle */}
                      <div className="pointer-events-none absolute h-6 w-6 sm:h-8 sm:w-8 rounded-full border border-blue-300/50 bg-blue-100/30" />

                      {/* Direction Markers & Quick Nudge Buttons around perimeter */}
                      <button
                        type="button"
                        aria-label="Move up"
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          startDirectionHold('up');
                        }}
                        onPointerUp={stopDirectionHold}
                        onPointerLeave={stopDirectionHold}
                        onPointerCancel={stopDirectionHold}
                        className="absolute top-0.5 flex h-4 w-4 sm:h-5 sm:w-5 items-center justify-center rounded-full text-blue-600 hover:bg-blue-200/50 active:scale-90 transition"
                      >
                        <ArrowUp className="h-2.5 w-2.5 sm:h-3 sm:w-3 stroke-[2.5]" />
                      </button>

                      <button
                        type="button"
                        aria-label="Move down"
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          startDirectionHold('down');
                        }}
                        onPointerUp={stopDirectionHold}
                        onPointerLeave={stopDirectionHold}
                        onPointerCancel={stopDirectionHold}
                        className="absolute bottom-0.5 flex h-4 w-4 sm:h-5 sm:w-5 items-center justify-center rounded-full text-blue-600 hover:bg-blue-200/50 active:scale-90 transition"
                      >
                        <ArrowDown className="h-2.5 w-2.5 sm:h-3 sm:w-3 stroke-[2.5]" />
                      </button>

                      <button
                        type="button"
                        aria-label="Move left"
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          startDirectionHold('left');
                        }}
                        onPointerUp={stopDirectionHold}
                        onPointerLeave={stopDirectionHold}
                        onPointerCancel={stopDirectionHold}
                        className="absolute left-0.5 flex h-4 w-4 sm:h-5 sm:w-5 items-center justify-center rounded-full text-blue-600 hover:bg-blue-200/50 active:scale-90 transition"
                      >
                        <ArrowLeft className="h-2.5 w-2.5 sm:h-3 sm:w-3 stroke-[2.5]" />
                      </button>

                      <button
                        type="button"
                        aria-label="Move right"
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          startDirectionHold('right');
                        }}
                        onPointerUp={stopDirectionHold}
                        onPointerLeave={stopDirectionHold}
                        onPointerCancel={stopDirectionHold}
                        className="absolute right-0.5 flex h-4 w-4 sm:h-5 sm:w-5 items-center justify-center rounded-full text-blue-600 hover:bg-blue-200/50 active:scale-90 transition"
                      >
                        <ArrowRight className="h-2.5 w-2.5 sm:h-3 sm:w-3 stroke-[2.5]" />
                      </button>

                      {/* Joystick Thumb Stick */}
                      <div
                        style={{
                          transform: `translate(${knobOffset.x}px, ${knobOffset.y}px)`,
                          transition: isDraggingJoystickRef.current
                            ? 'none'
                            : 'transform 0.18s cubic-bezier(0.2, 0.9, 0.3, 1)',
                        }}
                        className="pointer-events-none relative z-10 flex h-9 w-9 sm:h-11 sm:w-11 items-center justify-center rounded-full bg-gradient-to-br from-blue-500 via-blue-600 to-blue-700 text-white shadow-md ring-2 ring-white/95"
                      >
                        <div className="flex h-6 w-6 sm:h-8 sm:w-8 items-center justify-center rounded-full border border-blue-400/40 bg-gradient-to-b from-blue-600 to-blue-800 shadow-inner">
                          <Move className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-blue-100" />
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Vertical Size Adjuster Below Joystick */}
                  {(() => {
                    const minScale = selectedZoneId === 'all' ? 0.5 : 0.25;
                    const maxScale = selectedZoneId === 'all' ? 2.0 : 3.0;
                    const scaleRatio = Math.min(
                      1,
                      Math.max(0, (currentScale - minScale) / (maxScale - minScale)),
                    );
                    return (
                      <div className="w-full flex flex-col items-center gap-2 rounded-2xl bg-neutral-50 p-2.5 border border-blue-100 shadow-xs">
                        <div className="flex flex-col items-center gap-0.5">
                          <span className="flex items-center gap-1 text-[10px] sm:text-xs font-semibold text-neutral-700">
                            <Maximize2 className="h-3 w-3 text-blue-600" />
                            <span>Size</span>
                          </span>
                          <span className="rounded-md bg-blue-50 px-1.5 py-0.5 text-[10px] font-bold text-blue-700 tabular-nums font-mono border border-blue-200/80">
                            {(currentScale * 100).toFixed(0)}%
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() => setScaleCalibration(currentScale + 0.05)}
                          aria-label="Increase size"
                          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-neutral-200 bg-white text-neutral-700 hover:bg-blue-50 hover:text-blue-600 active:scale-95 transition"
                        >
                          <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
                        </button>

                        <div
                          ref={sizeTrackRef}
                          role="slider"
                          tabIndex={0}
                          aria-label="Size adjustment vertical slide bar"
                          aria-orientation="vertical"
                          aria-valuemin={minScale}
                          aria-valuemax={maxScale}
                          aria-valuenow={currentScale}
                          onPointerDown={handleSizePointerDown}
                          onPointerMove={handleSizePointerMove}
                          onPointerUp={handleSizePointerUp}
                          onPointerCancel={handleSizePointerUp}
                          onKeyDown={(e) => {
                            if (e.key === 'ArrowUp' || e.key === 'ArrowRight') {
                              e.preventDefault();
                              setScaleCalibration(currentScale + 0.05);
                            } else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') {
                              e.preventDefault();
                              setScaleCalibration(currentScale - 0.05);
                            }
                          }}
                          className="relative flex h-32 sm:h-40 w-8 items-center justify-center touch-none select-none cursor-ns-resize focus:outline-none"
                        >
                          <div className="relative h-full w-2 rounded-full bg-blue-100 overflow-visible">
                            <div
                              className="absolute bottom-0 left-0 right-0 rounded-full bg-blue-600"
                              style={{height: `${scaleRatio * 100}%`}}
                            />
                            <div
                              className="absolute left-1/2 -translate-x-1/2 translate-y-1/2 h-4 w-4 rounded-full bg-blue-600 ring-2 ring-white shadow-md"
                              style={{bottom: `${scaleRatio * 100}%`}}
                            />
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => setScaleCalibration(currentScale - 0.05)}
                          aria-label="Decrease size"
                          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-neutral-200 bg-white text-neutral-700 hover:bg-blue-50 hover:text-blue-600 active:scale-95 transition"
                        >
                          <Minus className="h-3.5 w-3.5 stroke-[2.5]" />
                        </button>
                      </div>
                    );
                  })()}
                </div>
              </div>

              {/* Selected Touch Zone Rename & Function Controls right below the pad */}
              {selectedHotspot && onUpdateHotspots && (
                <div className="mt-3.5 border-t border-neutral-100 pt-3 flex flex-wrap items-center gap-2">
                  <div className="flex-1 min-w-[150px]">
                    <label className="block text-[11px] font-medium text-neutral-500 mb-1">
                      Rename Touch Zone
                    </label>
                    <input
                      type="text"
                      value={selectedHotspot.label}
                      onChange={(e) =>
                        handleRenameZone(selectedHotspot.id, e.target.value)
                      }
                      placeholder="Touch zone name"
                      className="w-full rounded-lg border border-neutral-200 bg-neutral-50 px-2.5 py-1.5 text-sm text-neutral-900 focus:border-blue-500 focus:outline-none"
                    />
                  </div>

                  <div className="min-w-[120px]">
                    <label className="block text-[11px] font-medium text-neutral-500 mb-1">
                      Action / Value
                    </label>
                    <select
                      aria-label="Touch zone action"
                      value={serializeAction(selectedHotspot.action)}
                      onChange={(e) =>
                        handleChangeZoneAction(selectedHotspot.id, e.target.value)
                      }
                      className="w-full rounded-lg border border-neutral-200 bg-neutral-50 px-2.5 py-1.5 text-sm text-neutral-900 focus:border-blue-500 focus:outline-none"
                    >
                      <option value="digit:0">Digit 0</option>
                      <option value="digit:1">Digit 1</option>
                      <option value="digit:2">Digit 2</option>
                      <option value="digit:3">Digit 3</option>
                      <option value="digit:4">Digit 4</option>
                      <option value="digit:5">Digit 5</option>
                      <option value="digit:6">Digit 6</option>
                      <option value="digit:7">Digit 7</option>
                      <option value="digit:8">Digit 8</option>
                      <option value="digit:9">Digit 9</option>
                      <option value="user">Note (User)</option>
                      <option value="calculator">Calculator (User)</option>
                      <option value="lock-screen">Lock Screen (User)</option>
                      <option value="search">Search / Safari (User)</option>
                      <option value="photos">Photos (User)</option>
                      <option value="calendar">Calendar (Live Date)</option>
                      <option value="admin">Setting</option>
                      <option value="clear">Clear (AC)</option>
                      <option value="badge-first-2">Notif Bubble 1 (1st 2)</option>
                      <option value="badge-last-2">Notif Bubble 2 (Last 2)</option>
                      <option value="badge-static:1">Notif Bubble (1)</option>
                      <option value="badge-static:4">Notif Bubble (4)</option>
                      <option value="badge-static:5">Notif Bubble (5)</option>
                      <option value="badge-static:9">Notif Bubble (9)</option>
                    </select>
                  </div>

                  {hotspots.length > 1 && (
                    <div className="self-end">
                      <button
                        type="button"
                        onClick={() => handleDeleteZone(selectedHotspot.id)}
                        aria-label={`Delete ${selectedHotspot.label}`}
                        className="flex h-[34px] items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 text-xs font-medium text-red-700 hover:bg-red-100"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Delete</span>
                      </button>
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* Main Screen Picture Card */}
            <section className="rounded-2xl bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="relative h-14 w-10 shrink-0 overflow-hidden rounded-lg bg-black shadow-xs">
                    <img
                      src={screenshotUrl}
                      alt="Main screen preview thumbnail"
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-[15px] font-semibold text-neutral-900 truncate">
                      Main Screen Picture
                    </h2>
                    <p className="text-xs text-neutral-500">
                      Covers whole screen completely
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={isSavingImage}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-neutral-900 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-neutral-800 disabled:opacity-50 whitespace-nowrap"
                  >
                    <ImagePlus className="h-4 w-4" />
                    <span>{isSavingImage ? 'Uploading...' : 'Upload Picture'}</span>
                  </button>
                </div>
              </div>

              {uploadSuccessMsg && (
                <div className="mt-3 flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                  <span>{uploadSuccessMsg}</span>
                </div>
              )}

              {uploadError && (
                <div className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                  {uploadError}
                </div>
              )}

              {screenshotUrl !== DEFAULT_SCREENSHOT_PATH && (
                <div className="mt-3 border-t border-neutral-100 pt-2.5 text-right text-xs">
                  <button
                    type="button"
                    onClick={async () => {
                      await onResetScreenshot();
                      setUploadSuccessMsg('Reset to default main screen screenshot.');
                      setTimeout(() => setUploadSuccessMsg(null), 3000);
                    }}
                    className="inline-flex items-center gap-1 font-medium text-neutral-500 hover:text-neutral-800"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Reset to Default</span>
                  </button>
                </div>
              )}
            </section>

            {/* Widget Page Picture Card */}
            <section className="rounded-2xl bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="relative h-14 w-10 shrink-0 overflow-hidden rounded-lg bg-black shadow-xs">
                    <img
                      src={widgetScreenshotUrl}
                      alt="Widget Page preview thumbnail"
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-[15px] font-semibold text-neutral-900 truncate">
                      Widget Page Picture
                    </h2>
                    <p className="text-xs text-neutral-500">
                      Static screenshot shown when sliding left from Main Screen
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={isSavingWidgetImage || !onUploadWidgetScreenshot}
                    onClick={() => widgetFileInputRef.current?.click()}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-neutral-900 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-neutral-800 disabled:opacity-50 whitespace-nowrap"
                  >
                    <ImagePlus className="h-4 w-4" />
                    <span>
                      {isSavingWidgetImage ? 'Uploading...' : 'Upload Picture'}
                    </span>
                  </button>
                </div>
              </div>

              {widgetUploadSuccessMsg && (
                <div className="mt-3 flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                  <span>{widgetUploadSuccessMsg}</span>
                </div>
              )}

              {widgetUploadError && (
                <div className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                  {widgetUploadError}
                </div>
              )}

              {widgetScreenshotUrl !== DEFAULT_WIDGET_SCREENSHOT_PATH &&
                onResetWidgetScreenshot && (
                  <div className="mt-3 border-t border-neutral-100 pt-2.5 text-right text-xs">
                    <button
                      type="button"
                      onClick={async () => {
                        await onResetWidgetScreenshot();
                        setWidgetUploadSuccessMsg(
                          'Reset to default Widget Page screenshot.',
                        );
                        setTimeout(() => setWidgetUploadSuccessMsg(null), 3000);
                      }}
                      className="inline-flex items-center gap-1 font-medium text-neutral-500 hover:text-neutral-800"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>Reset to Default</span>
                    </button>
                  </div>
                )}
            </section>

            {/* App Library Picture Card */}
            <section className="rounded-2xl bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="relative h-14 w-10 shrink-0 overflow-hidden rounded-lg bg-black shadow-xs">
                    <img
                      src={appLibraryScreenshotUrl}
                      alt="App Library preview thumbnail"
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-[15px] font-semibold text-neutral-900 truncate">
                      App Library Picture
                    </h2>
                    <p className="text-xs text-neutral-500">
                      Static screenshot shown when sliding right from Main Screen
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={isSavingAppLibImage || !onUploadAppLibraryScreenshot}
                    onClick={() => appLibFileInputRef.current?.click()}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-neutral-900 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-neutral-800 disabled:opacity-50 whitespace-nowrap"
                  >
                    <ImagePlus className="h-4 w-4" />
                    <span>
                      {isSavingAppLibImage ? 'Uploading...' : 'Upload Picture'}
                    </span>
                  </button>
                </div>
              </div>

              {appLibUploadSuccessMsg && (
                <div className="mt-3 flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                  <span>{appLibUploadSuccessMsg}</span>
                </div>
              )}

              {appLibUploadError && (
                <div className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                  {appLibUploadError}
                </div>
              )}

              {appLibraryScreenshotUrl !== DEFAULT_APP_LIBRARY_SCREENSHOT_PATH &&
                onResetAppLibraryScreenshot && (
                  <div className="mt-3 border-t border-neutral-100 pt-2.5 text-right text-xs">
                    <button
                      type="button"
                      onClick={async () => {
                        await onResetAppLibraryScreenshot();
                        setAppLibUploadSuccessMsg(
                          'Reset to default App Library screenshot.',
                        );
                        setTimeout(() => setAppLibUploadSuccessMsg(null), 3000);
                      }}
                      className="inline-flex items-center gap-1 font-medium text-neutral-500 hover:text-neutral-800"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>Reset to Default</span>
                    </button>
                  </div>
                )}
            </section>

            {/* AC Button Functionality Setting */}
            <section className="rounded-2xl bg-white p-4 sm:p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="pr-3">
                  <h2 className="text-[15px] font-semibold text-neutral-900">
                    Clear Lock Screen Notifications on AC
                  </h2>
                  <p className="mt-0.5 text-xs text-neutral-500">
                    When the Music (AC) button is pressed on the Main Screen, clear the 2 notification bubbles displaying the lock screen results.
                  </p>
                </div>
                <label className="relative inline-flex cursor-pointer items-center shrink-0">
                  <input
                    type="checkbox"
                    checked={acClearsLockBadges}
                    onChange={(e) => onUpdateAcClearsLockBadges?.(e.target.checked)}
                    className="peer sr-only"
                  />
                  <div className="h-6 w-11 rounded-full bg-neutral-200 peer-checked:bg-blue-600 after:absolute after:top-[2px] after:left-[2px] after:h-5 after:w-5 after:rounded-full after:bg-white after:transition-all peer-checked:after:translate-x-full" />
                </label>
              </div>
            </section>

            {/* Consolidated Notifications & Telegram Relay (Search, Calculator & Lock Screen) */}
            <section className="rounded-2xl bg-white p-4 sm:p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-4">
              <div>
                <h2 className="font-display text-base font-semibold text-neutral-900">
                  Notifications &amp; Telegram Relay
                </h2>
                <p className="mt-0.5 text-xs text-neutral-500">
                  Unified controls for Search, Calculator, and Lock Screen.
                </p>
              </div>

              <div className="divide-y divide-neutral-100">
                {/* Toggle 1: Silent Notification */}
                <div className="py-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="pr-3">
                      <p className="text-[15px] font-semibold text-neutral-900">
                        Silent Notification
                      </p>
                      <p className="mt-0.5 text-xs text-neutral-500">
                        Send silent alerts to Lock Screen across Search, Calculator, and Lock Screen.
                      </p>
                    </div>
                    <label className="relative inline-flex cursor-pointer items-center shrink-0">
                      <input
                        type="checkbox"
                        checked={notificationRelaySettings.silentNotificationEnabled}
                        onChange={async (e) => {
                          const checked = e.target.checked;
                          onUpdateNotificationRelaySettings?.({
                            silentNotificationEnabled: checked,
                          });
                          if (checked) {
                            await requestNotificationPermission();
                            setNotifPerm(getNotificationPermissionState());
                          }
                        }}
                        className="peer sr-only"
                      />
                      <div className="h-6 w-11 rounded-full bg-neutral-200 peer-checked:bg-blue-600 after:absolute after:top-[2px] after:left-[2px] after:h-5 after:w-5 after:rounded-full after:bg-white after:transition-all peer-checked:after:translate-x-full" />
                    </label>
                  </div>

                  <div className="flex items-center justify-between gap-3 pt-1">
                    <span className="text-xs text-neutral-500">
                      Permission:{' '}
                      <strong className="text-neutral-700">
                        {notifPerm === 'granted'
                          ? 'Granted'
                          : notifPerm === 'denied'
                            ? 'Denied (check device Settings)'
                            : notifPerm === 'unsupported'
                              ? 'Add to Home Screen on iOS'
                              : 'Not enabled'}
                      </strong>
                    </span>
                    <button
                      type="button"
                      onClick={async () => {
                        await requestNotificationPermission();
                        const perm = getNotificationPermissionState();
                        setNotifPerm(perm);
                        const res = await dispatchSilentNotification({
                          title: 'Google Images',
                          body: 'Test silent notification',
                          tag: 'main-setting-test-notif',
                          source: 'test',
                          override: {
                            ...notificationRelaySettings,
                            telegramRelayEnabled: false,
                          },
                        });
                        if (res.notified) {
                          setSilentNotifTestMsg(
                            'Silent notification sent to Lock Screen.',
                          );
                        } else if (!notificationRelaySettings.silentNotificationEnabled) {
                          setSilentNotifTestMsg(
                            'Silent Notification is turned off. Enable the switch above to preview.',
                          );
                        } else {
                          setSilentNotifTestMsg(
                            'Enable notification permission first (or install to iPhone Home Screen).',
                          );
                        }
                      }}
                      className="shrink-0 rounded-full bg-blue-50 px-3.5 py-1.5 text-xs font-semibold text-blue-600 hover:bg-blue-100"
                    >
                      Test Alert
                    </button>
                  </div>
                  {silentNotifTestMsg && (
                    <p className="rounded-xl bg-neutral-50 px-3 py-2 text-xs text-neutral-600">
                      {silentNotifTestMsg}
                    </p>
                  )}
                </div>

                {/* Toggle 2: Telegram Relay */}
                <div className="pt-3.5 pb-1 space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="pr-3">
                      <p className="text-[15px] font-semibold text-neutral-900">
                        Telegram Relay
                      </p>
                      <p className="mt-0.5 text-xs text-neutral-500">
                        Relay Search, Calculator, and Lock Screen alerts to a Telegram user or bot.
                      </p>
                    </div>
                    <label className="relative inline-flex cursor-pointer items-center shrink-0">
                      <input
                        type="checkbox"
                        checked={notificationRelaySettings.telegramRelayEnabled}
                        onChange={(e) =>
                          onUpdateNotificationRelaySettings?.({
                            telegramRelayEnabled: e.target.checked,
                          })
                        }
                        className="peer sr-only"
                      />
                      <div className="h-6 w-11 rounded-full bg-neutral-200 peer-checked:bg-blue-600 after:absolute after:top-[2px] after:left-[2px] after:h-5 after:w-5 after:rounded-full after:bg-white after:transition-all peer-checked:after:translate-x-full" />
                    </label>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-neutral-600 mb-1.5">
                      Telegram Bot Token (@BotFather)
                    </label>
                    <input
                      type="password"
                      value={notificationRelaySettings.telegramBotToken}
                      onChange={(e) =>
                        onUpdateNotificationRelaySettings?.({
                          telegramBotToken: e.target.value,
                        })
                      }
                      placeholder={
                        telegramServerStatus.serverBotConfigured
                          ? 'Configured on server (optional override)'
                          : '123456789:ABCdef...'
                      }
                      autoComplete="off"
                      className="w-full rounded-xl border border-neutral-200 bg-neutral-50 px-3 py-2 text-sm text-neutral-900 focus:border-blue-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-neutral-600 mb-1.5">
                      Telegram User / Chat ID or @username
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={notificationRelaySettings.telegramChatId}
                        onChange={(e) =>
                          onUpdateNotificationRelaySettings?.({
                            telegramChatId: e.target.value,
                          })
                        }
                        placeholder={
                          telegramServerStatus.serverChatConfigured
                            ? 'Configured on server (optional override)'
                            : 'e.g. 123456789 or @username'
                        }
                        autoComplete="off"
                        className="flex-1 min-w-0 rounded-xl border border-neutral-200 bg-neutral-50 px-3 py-2 text-sm text-neutral-900 focus:border-blue-500 focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={isDetectingTelegram}
                        onClick={async () => {
                          setIsDetectingTelegram(true);
                          setTelegramRelayMsg(null);
                          const detected = await detectTelegramChats(
                            notificationRelaySettings.telegramBotToken,
                          );
                          setIsDetectingTelegram(false);
                          if (detected.ok && detected.chatId) {
                            onUpdateNotificationRelaySettings?.({
                              telegramChatId: detected.chatId,
                              telegramRelayEnabled: true,
                            });
                            const firstLabel =
                              detected.chats?.[0]?.label || detected.chatId;
                            setTelegramRelayMsg(
                              `Detected Telegram chat: ${firstLabel}`,
                            );
                          } else {
                            setTelegramRelayMsg(
                              detected.error ||
                                'Open your bot in Telegram, press Start, then tap Detect ID.',
                            );
                          }
                        }}
                        className="shrink-0 rounded-xl border border-neutral-200 bg-white px-3 py-2 text-xs font-semibold text-blue-600 hover:bg-neutral-50 disabled:opacity-50"
                      >
                        {isDetectingTelegram ? 'Checking...' : 'Detect ID'}
                      </button>
                    </div>
                    <p className="mt-1 text-[11px] text-neutral-500">
                      Open your bot in Telegram and send <strong>/start</strong>, then tap <strong>Detect ID</strong>.
                    </p>
                  </div>

                  <div className="flex flex-col gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        const hasBot = Boolean(
                          notificationRelaySettings.telegramBotToken.trim() ||
                            telegramServerStatus.serverBotConfigured,
                        );
                        const hasChat = Boolean(
                          notificationRelaySettings.telegramChatId.trim() ||
                            telegramServerStatus.serverChatConfigured,
                        );
                        if (!hasBot || !hasChat) {
                          setTelegramRelayMsg(
                            'Enter your Telegram Bot Token and User/Chat ID first.',
                          );
                          return;
                        }
                        const res = await dispatchSilentNotification({
                          title: 'Main Page Test',
                          body: 'Telegram relay test message',
                          tag: 'main-setting-telegram-test',
                          source: 'test',
                          override: {
                            ...notificationRelaySettings,
                            silentNotificationEnabled: false,
                            telegramRelayEnabled: true,
                          },
                        });
                        if (res.telegramRelayed) {
                          setTelegramRelayMsg(
                            `Relayed to Telegram (${res.telegramRecipient || notificationRelaySettings.telegramChatId || 'server chat'}).`,
                          );
                        } else if (res.telegramError) {
                          setTelegramRelayMsg(res.telegramError);
                        } else {
                          setTelegramRelayMsg(
                            'Could not send Telegram test message. Check Bot Token and Chat ID.',
                          );
                        }
                      }}
                      className="self-start rounded-xl border border-neutral-200 bg-white px-3 py-2 text-xs font-medium text-neutral-700 hover:bg-neutral-50"
                    >
                      Test Telegram Relay
                    </button>
                    {telegramRelayMsg && (
                      <p className="rounded-xl bg-neutral-50 px-3 py-2 text-xs text-neutral-600">
                        {telegramRelayMsg}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </section>

            {/* Home Screen Key Map */}
            <section className="rounded-2xl bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-lg font-semibold text-neutral-900">
                  Home Screen Key Map
                </h2>
                {onUpdateHotspots && (
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateHotspots(HOME_HOTSPOTS);
                      setSelectedZoneId('all');
                    }}
                    className="text-xs font-medium text-blue-600 hover:underline"
                  >
                    Restore Default Zones
                  </button>
                )}
              </div>
              <p className="mt-1 text-sm text-neutral-600">
                Tap 2 digit apps in sequence, then tap Notes to enter User Mode. Double-tap Settings to open Setting, or tap Music for AC. Tap any zone below to rename or adjust it.
              </p>
              <div className="mt-4 grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-3">
                {hotspots.map((h) => (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => {
                      setSelectedZoneId(h.id);
                      window.scrollTo({top: 0, behavior: 'smooth'});
                    }}
                    className={`flex justify-between border-b border-neutral-100 py-1.5 text-left transition-colors hover:bg-neutral-50 rounded px-1 ${
                      selectedZoneId === h.id ? 'bg-blue-50/80 text-blue-700 font-semibold' : ''
                    }`}
                  >
                    <span className="truncate pr-2 text-neutral-600">
                      {h.label}
                    </span>
                    <span className="shrink-0 font-semibold tabular-nums">
                      {formatActionShort(h.action)}
                    </span>
                  </button>
                ))}
              </div>
            </section>
          </div>
        )}

        {/* TAB 2: NOTE (ALL NOTE EDITING TOOLS) */}
        {activeTab === 'note' && (
          <div className="mt-4 space-y-4">
            {/* Brief Description & Open Notes Function */}
            <section className="rounded-2xl bg-white p-5 shadow-xs border border-blue-100/90">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
                <div className="flex items-center gap-3.5">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-blue-50 text-blue-600 ring-1 ring-blue-100 shadow-xs">
                    <SquarePen className="h-6 w-6 stroke-[2.2]" />
                  </div>
                  <div>
                    <h2 className="font-display text-base font-bold text-neutral-900">
                      Notes &amp; List Settings
                    </h2>
                    <p className="text-xs text-neutral-500 mt-0.5 leading-relaxed">
                      Manage folder titles and dynamic 99-item secret numbered notes.
                    </p>
                  </div>
                </div>

                {onEnterMode && (
                  <button
                    type="button"
                    onClick={() => onEnterMode('user')}
                    className="inline-flex items-center justify-center gap-2 shrink-0 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white shadow-xs hover:bg-blue-700 active:scale-95 transition-all"
                  >
                    <SquarePen className="h-4 w-4" />
                    <span>Open Notes</span>
                  </button>
                )}
              </div>
            </section>

            {onUpdateFolderTitle && (
              <section className="rounded-2xl bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-neutral-500 mb-1.5">
                    Folder Name
                  </label>
                  <input
                    type="text"
                    value={folderTitle}
                    onChange={(e) => onUpdateFolderTitle(e.target.value)}
                    placeholder="List"
                    className="w-full rounded-xl border border-neutral-200 bg-neutral-50 px-3 py-2 text-[15px] font-medium text-neutral-900 focus:border-blue-500 focus:outline-none"
                  />
                </div>
              </section>
            )}

            {/* Search Input */}
            <div className="flex items-center gap-2 rounded-xl bg-[#E3E3EA]/90 px-3 py-2">
              <Search className="h-4 w-4 shrink-0 text-neutral-500" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search notes"
                className="w-full bg-transparent text-[16px] text-neutral-900 placeholder:text-neutral-500 focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="flex h-6 w-6 items-center justify-center rounded-full bg-neutral-400/60 text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {/* Header info with count and rearrange guide */}
            <div className="flex items-center justify-between px-1 text-xs text-neutral-500 font-medium">
              <span>Notes ({filteredNotes.length})</span>
              {!searchQuery && (
                <span className="text-neutral-400">Rearrange using ▲ ▼ or drag</span>
              )}
            </div>

            {/* Notes inside List Folder */}
            <section className="overflow-hidden rounded-2xl bg-white shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
              {filteredNotes.length === 0 ? (
                <div className="px-5 py-10 text-center text-sm text-neutral-500">
                  No notes in {folderTitle}. Tap the compose button below to create one.
                </div>
              ) : (
                <ul>
                  {filteredNotes.map((note, idx) => {
                    const analysis = analyzeNoteLines(note.content);
                    const firstLine =
                      getNonEmptyLines(note.content)[0] || 'No additional text';
                    const isLast = idx === filteredNotes.length - 1;
                    const isDragging = draggedNoteId === note.id;

                    return (
                      <li
                        key={note.id}
                        draggable={!searchQuery}
                        onDragStart={(e) => {
                          setDraggedNoteId(note.id);
                          e.dataTransfer.setData('text/plain', note.id);
                        }}
                        onDragOver={(e) => {
                          e.preventDefault();
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          handleDropOnNote(note.id);
                        }}
                        onDragEnd={() => setDraggedNoteId(null)}
                        className={`transition-colors ${
                          isDragging ? 'opacity-40 bg-blue-50/50' : ''
                        }`}
                      >
                        <div className="flex items-center">
                          {/* Order indicator & drag handle */}
                          <div
                            className="hidden sm:flex items-center justify-center pl-3 text-neutral-300 cursor-grab active:cursor-grabbing hover:text-neutral-500"
                            title="Drag to rearrange"
                          >
                            <GripVertical className="h-4 w-4" />
                          </div>

                          <button
                            type="button"
                            onClick={() => setSelectedNoteId(note.id)}
                            className="flex min-w-0 flex-1 min-h-[64px] flex-col justify-center px-3 sm:px-4 py-3 text-left transition-colors active:bg-neutral-100 hover:bg-neutral-50/80 cursor-pointer"
                          >
                            <div className="flex items-center gap-2">
                              <span className="truncate text-[16px] font-semibold text-neutral-900">
                                {note.title || 'New Note'}
                              </span>
                            </div>
                            <div className="mt-0.5 flex items-center gap-2 text-[14px] text-neutral-500">
                              <span className="shrink-0 tabular-nums text-neutral-600">
                                {formatDate(note.updatedAt)}
                              </span>
                              <span aria-hidden="true">·</span>
                              {analysis.isSpecial99List ? (
                                <span className="truncate text-blue-700 font-medium">
                                  {analysis.totalNonEmptyLines} items
                                  {analysis.targetNames[0]
                                    ? ` · # ${analysis.targetNames[0]}`
                                    : ''}
                                </span>
                              ) : (
                                <span className="truncate">{firstLine}</span>
                              )}
                            </div>
                          </button>

                          {/* Rearrange Up / Down Buttons & Delete */}
                          <div className="mr-2 flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              disabled={idx === 0 || Boolean(searchQuery.trim())}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleMoveNote(note.id, -1);
                              }}
                              aria-label={`Move ${note.title || 'note'} up`}
                              title="Move up"
                              className="flex h-9 w-9 items-center justify-center rounded-xl text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900 active:scale-95 disabled:opacity-20 disabled:pointer-events-none transition-all cursor-pointer"
                            >
                              <ChevronUp className="h-4 w-4 stroke-[2.2]" />
                            </button>
                            <button
                              type="button"
                              disabled={
                                idx === filteredNotes.length - 1 ||
                                Boolean(searchQuery.trim())
                              }
                              onClick={(e) => {
                                e.stopPropagation();
                                handleMoveNote(note.id, 1);
                              }}
                              aria-label={`Move ${note.title || 'note'} down`}
                              title="Move down"
                              className="flex h-9 w-9 items-center justify-center rounded-xl text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900 active:scale-95 disabled:opacity-20 disabled:pointer-events-none transition-all cursor-pointer"
                            >
                              <ChevronDown className="h-4 w-4 stroke-[2.2]" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteNote(note.id)}
                              aria-label={`Delete ${note.title || 'note'}`}
                              className="flex h-9 w-9 items-center justify-center rounded-xl text-neutral-300 hover:bg-red-50 hover:text-red-500 active:scale-95 transition-all cursor-pointer"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                        {!isLast && (
                          <div className="ml-4 border-b border-neutral-200/80" />
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>
        )}

        {/* TAB 3: CALCULATOR */}
        {activeTab === 'calculator' && (
          <div className="mt-4 space-y-4">
            {/* Brief Description & Open Calculator Function */}
            <section className="rounded-2xl bg-white p-5 shadow-xs border border-blue-100/90">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
                <div className="flex items-center gap-3.5">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-blue-50 text-blue-600 ring-1 ring-blue-100 shadow-xs">
                    <Calculator className="h-6 w-6 stroke-[2.2]" />
                  </div>
                  <div>
                    <h2 className="font-display text-base font-bold text-neutral-900">
                      Calculator Settings
                    </h2>
                    <p className="text-xs text-neutral-500 mt-0.5 leading-relaxed">
                      Configure secret number forcing and equals behavior.
                    </p>
                  </div>
                </div>

                {onEnterMode && (
                  <button
                    type="button"
                    onClick={() => onEnterMode('calculator')}
                    className="inline-flex items-center justify-center gap-2 shrink-0 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white shadow-xs hover:bg-blue-700 active:scale-95 transition-all"
                  >
                    <Calculator className="h-4 w-4" />
                    <span>Open Calculator</span>
                  </button>
                )}
              </div>
            </section>

            <section className="rounded-2xl bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-4">
              <div className="divide-y divide-neutral-100">
                {/* Force on Equals */}
                <div className="flex items-center justify-between py-3">
                  <div className="pr-4">
                    <p className="text-sm font-medium text-neutral-900">
                      Force Home Secret Number on &ldquo;=&rdquo;
                    </p>
                    <p className="text-xs text-neutral-500">
                      Auto-arms 2 digits keyed on Main Page (or arm inside Calculator via AC &rarr; digits &rarr; Clock).
                    </p>
                  </div>
                  <label className="relative inline-flex cursor-pointer items-center shrink-0">
                    <input
                      type="checkbox"
                      checked={calculatorSettings.forceOnEquals}
                      onChange={(e) =>
                        onUpdateCalculatorSettings?.({
                          ...calculatorSettings,
                          forceOnEquals: e.target.checked,
                        })
                      }
                      className="peer sr-only"
                    />
                    <div className="h-6 w-11 rounded-full bg-neutral-200 peer-checked:bg-blue-600 after:absolute after:top-[2px] after:left-[2px] after:h-5 after:w-5 after:rounded-full after:bg-white after:transition-all peer-checked:after:translate-x-full" />
                  </label>
                </div>

                {/* Test Override Secret Number */}
                <div className="py-3">
                  <label className="block text-xs font-semibold text-neutral-600 mb-1.5">
                    Test Fixed Secret Number (Override)
                  </label>
                  <input
                    type="number"
                    value={calculatorSettings.fixedSecretNumber ?? ''}
                    onChange={(e) => {
                      const val = e.target.value.trim();
                      onUpdateCalculatorSettings?.({
                        ...calculatorSettings,
                        fixedSecretNumber: val ? parseInt(val, 10) : null,
                      });
                    }}
                    placeholder="Leave empty to use 2 digits keyed on Home Screen"
                    className="w-full rounded-xl border border-neutral-200 bg-neutral-50 px-3 py-2 text-sm text-neutral-900 focus:border-blue-500 focus:outline-none"
                  />
                </div>
              </div>

              <p className="rounded-xl bg-neutral-50 p-3 text-xs leading-relaxed text-neutral-500">
                Tip: In Calculator, tap the top-right icon or bottom home indicator bar (or swipe up from it) to return to the Main Page.
              </p>
            </section>
          </div>
        )}

        {/* TAB 4: LOCK SCREEN */}
        {activeTab === 'lock-screen' && (
          <div className="mt-4 space-y-4">
            {/* Hidden custom wallpaper input */}
            <input
              ref={wallpaperInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                try {
                  const optimized = await optimizeImageForUpload(file);
                  onUpdateLockScreenSettings?.({
                    ...lockScreenSettings,
                    customWallpaper: optimized,
                    wallpaperPreset: 'custom',
                  });
                } catch {
                  // Ignore invalid image
                } finally {
                  if (wallpaperInputRef.current) {
                    wallpaperInputRef.current.value = '';
                  }
                }
              }}
            />

            {/* Brief Description & Open Lock Screen Function */}
            <section className="rounded-2xl bg-white p-5 shadow-xs border border-blue-100/90">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
                <div className="flex items-center gap-3.5">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-blue-50 text-blue-600 ring-1 ring-blue-100 shadow-xs">
                    <Lock className="h-6 w-6 stroke-[2.2]" />
                  </div>
                  <div>
                    <h2 className="font-display text-base font-bold text-neutral-900">
                      Lock Screen Settings
                    </h2>
                    <p className="text-xs text-neutral-500 mt-0.5 leading-relaxed">
                      Configure 2-attempt passcode capture, custom wallpapers, and unlock behavior to return to the Main Page.
                    </p>
                  </div>
                </div>

                {onEnterMode && (
                  <button
                    type="button"
                    onClick={() => onEnterMode('lock-screen')}
                    className="inline-flex items-center justify-center gap-2 shrink-0 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white shadow-xs hover:bg-blue-700 active:scale-95 transition-all"
                  >
                    <Lock className="h-4 w-4" />
                    <span>Open Lock Screen</span>
                  </button>
                )}
              </div>
            </section>

            <section className="rounded-2xl bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-4">

              <div className="divide-y divide-neutral-100">
                {/* Recorded 1st Code Peek & Clear */}
                <div className="flex items-center justify-between py-3">
                  <div className="pr-4">
                    <p className="text-sm font-medium text-neutral-900">
                      Last Recorded 1st Passcode
                    </p>
                    <p className="text-xs text-neutral-500">
                      Captured from 1st 4-digit passcode entry
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-lg bg-neutral-100 px-2.5 py-1 font-mono text-sm font-bold tracking-widest text-emerald-700">
                      {lockScreenSettings.recordedCode || 'None'}
                    </span>
                    {lockScreenSettings.recordedCode && (
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateLockScreenSettings?.({
                            ...lockScreenSettings,
                            recordedCode: '',
                          })
                        }
                        className="rounded-lg bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-600 hover:bg-red-100"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>

                {/* Unlock Mode */}
                <div className="flex items-center justify-between py-3 gap-3">
                  <div>
                    <p className="text-sm font-medium text-neutral-900">
                      Passcode Unlock Behavior
                    </p>
                    <p className="text-xs text-neutral-500">
                      2-Attempt records 1st code &amp; shakes, then unlocks on 2nd entry
                    </p>
                  </div>
                  <select
                    value={lockScreenSettings.unlockMode}
                    onChange={(e) =>
                      onUpdateLockScreenSettings?.({
                        ...lockScreenSettings,
                        unlockMode: e.target.value as
                          | 'two-attempt'
                          | 'one-attempt',
                      })
                    }
                    className="shrink-0 rounded-lg border border-neutral-200 bg-neutral-50 px-2.5 py-1.5 text-xs font-medium text-neutral-800 focus:border-blue-500 focus:outline-none"
                  >
                    <option value="two-attempt">2-Attempt (Record 1st)</option>
                    <option value="one-attempt">1-Attempt (Instant)</option>
                  </select>
                </div>

                {/* Optional Fixed 4-Digit PIN */}
                <div className="py-3">
                  <label className="block text-xs font-semibold text-neutral-600 mb-1.5">
                    Required Unlock PIN (Optional 4 digits)
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={4}
                    value={lockScreenSettings.fixedPasscode}
                    onChange={(e) =>
                      onUpdateLockScreenSettings?.({
                        ...lockScreenSettings,
                        fixedPasscode: e.target.value.replace(/\D/g, '').slice(0, 4),
                      })
                    }
                    placeholder="Leave blank so any 4 digits unlock"
                    className="w-full rounded-xl border border-neutral-200 bg-neutral-50 px-3 py-2 text-sm text-neutral-900 focus:border-blue-500 focus:outline-none"
                  />
                </div>

                {/* Wallpaper Preset & Custom Wallpaper */}
                <div className="flex items-center justify-between py-3 gap-3">
                  <div>
                    <p className="text-sm font-medium text-neutral-900">
                      Lock Screen Wallpaper
                    </p>
                    <p className="text-xs text-neutral-500">
                      Starry Night, Deep Ocean, Midnight, or Custom Photo
                    </p>
                  </div>
                  <select
                    value={lockScreenSettings.wallpaperPreset}
                    onChange={(e) =>
                      onUpdateLockScreenSettings?.({
                        ...lockScreenSettings,
                        wallpaperPreset: e.target.value as
                          | 'starry'
                          | 'ocean'
                          | 'midnight'
                          | 'custom',
                      })
                    }
                    className="shrink-0 rounded-lg border border-neutral-200 bg-neutral-50 px-2.5 py-1.5 text-xs font-medium text-neutral-800 focus:border-blue-500 focus:outline-none"
                  >
                    <option value="starry">Starry Night</option>
                    <option value="ocean">Deep Ocean</option>
                    <option value="midnight">Midnight</option>
                    <option value="custom">Custom Photo</option>
                  </select>
                </div>

                {lockScreenSettings.wallpaperPreset === 'custom' && (
                  <div className="flex items-center justify-between py-3">
                    <div>
                      <p className="text-sm font-medium text-neutral-900">
                        Custom Wallpaper Photo
                      </p>
                      <p className="text-xs text-neutral-500">
                        {lockScreenSettings.customWallpaper
                          ? 'Custom photo saved locally'
                          : 'Choose a photo from your device'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => wallpaperInputRef.current?.click()}
                      className="rounded-full bg-blue-50 px-3.5 py-1.5 text-xs font-semibold text-blue-600 hover:bg-blue-100"
                    >
                      Choose
                    </button>
                  </div>
                )}

                {/* Status Bar & Dynamic Island */}
                <div className="py-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-neutral-600 mb-1.5">
                      Lock Screen Status Bar
                    </label>
                    <select
                      value={lockScreenSettings.statusBarMode}
                      onChange={(e) =>
                        onUpdateLockScreenSettings?.({
                          ...lockScreenSettings,
                          statusBarMode: e.target.value as
                            | 'auto'
                            | 'show'
                            | 'hide',
                        })
                      }
                      className="w-full rounded-xl border border-neutral-200 bg-neutral-50 px-3 py-2 text-sm text-neutral-900 focus:border-blue-500 focus:outline-none"
                    >
                      <option value="auto">Auto (Hide in Standalone)</option>
                      <option value="show">Always Show</option>
                      <option value="hide">Always Hide</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-neutral-600 mb-1.5">
                      Dynamic Island Pill
                    </label>
                    <select
                      value={lockScreenSettings.islandMode}
                      onChange={(e) =>
                        onUpdateLockScreenSettings?.({
                          ...lockScreenSettings,
                          islandMode: e.target.value as 'auto' | 'show' | 'hide',
                        })
                      }
                      className="w-full rounded-xl border border-neutral-200 bg-neutral-50 px-3 py-2 text-sm text-neutral-900 focus:border-blue-500 focus:outline-none"
                    >
                      <option value="auto">Auto (Hide in Standalone)</option>
                      <option value="show">Always Show</option>
                      <option value="hide">Always Hide</option>
                    </select>
                  </div>
                </div>
              </div>
            </section>
          </div>
        )}

        {/* TAB 5: SEARCH */}
        {activeTab === 'search' && (
          <div className="mt-4 space-y-4">
            {/* Brief Description & Open Search Function */}
            <section className="rounded-2xl bg-white p-5 shadow-xs border border-blue-100/90">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
                <div className="flex items-center gap-3.5">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-blue-50 text-blue-600 ring-1 ring-blue-100 shadow-xs">
                    <Globe className="h-6 w-6 stroke-[2.2]" />
                  </div>
                  <div>
                    <h2 className="font-display text-base font-bold text-neutral-900">
                      Search Settings
                    </h2>
                    <p className="text-xs text-neutral-500 mt-0.5 leading-relaxed">
                      Configure Google redirect endpoints, Safari toolbar, and view recent queries.
                    </p>
                  </div>
                </div>

                {onEnterMode && (
                  <button
                    type="button"
                    onClick={() => onEnterMode('search')}
                    className="inline-flex items-center justify-center gap-2 shrink-0 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white shadow-xs hover:bg-blue-700 active:scale-95 transition-all"
                  >
                    <Globe className="h-4 w-4" />
                    <span>Open Search</span>
                  </button>
                )}
              </div>
            </section>

            <section className="rounded-2xl bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-4">

              <div className="divide-y divide-neutral-100">
                {/* Redirect Endpoint */}
                <div className="py-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-medium text-neutral-900">
                        Redirect Endpoint
                      </p>
                      <p className="text-xs text-neutral-500">
                        Target URL opened when submitting a query
                      </p>
                    </div>
                    <select
                      value={searchSettings.redirectMode}
                      onChange={(e) =>
                        onUpdateSearchSettings?.({
                          redirectMode: e.target.value as SearchRedirectMode,
                        })
                      }
                      className="shrink-0 rounded-lg border border-neutral-200 bg-neutral-50 px-2.5 py-1.5 text-xs font-medium text-neutral-800 focus:border-blue-500 focus:outline-none"
                    >
                      <option value="search">Results</option>
                      <option value="webhp">Webhp URL</option>
                      <option value="custom">Custom</option>
                    </select>
                  </div>
                  {searchSettings.redirectMode === 'custom' && (
                    <input
                      type="url"
                      value={searchSettings.customBaseUrl}
                      onChange={(e) =>
                        onUpdateSearchSettings?.({
                          customBaseUrl: e.target.value,
                        })
                      }
                      placeholder="https://www.google.com/search?tbm=isch"
                      className="w-full rounded-xl border border-neutral-200 bg-neutral-50 px-3 py-2 text-xs text-neutral-900 focus:border-blue-500 focus:outline-none"
                    />
                  )}
                </div>

                {/* Safari Bottom Toolbar & Region */}
                <div className="py-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-neutral-600 mb-1.5">
                      Bottom Safari Toolbar
                    </label>
                    <select
                      value={searchSettings.safariBarMode}
                      onChange={(e) =>
                        onUpdateSearchSettings?.({
                          safariBarMode: e.target.value as SearchSafariBarMode,
                        })
                      }
                      className="w-full rounded-xl border border-neutral-200 bg-neutral-50 px-3 py-2 text-sm text-neutral-900 focus:border-blue-500 focus:outline-none"
                    >
                      <option value="auto">Auto (PWA)</option>
                      <option value="always">Always On</option>
                      <option value="off">Off</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-neutral-600 mb-1.5">
                      Footer Region Label
                    </label>
                    <input
                      type="text"
                      value={searchSettings.regionLabel}
                      onChange={(e) =>
                        onUpdateSearchSettings?.({regionLabel: e.target.value})
                      }
                      placeholder="Singapore"
                      className="w-full rounded-xl border border-neutral-200 bg-neutral-50 px-3 py-2 text-sm text-neutral-900 focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                </div>
              </div>
            </section>

            {/* Recent Search Log */}
            <section className="rounded-2xl bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-semibold text-neutral-900">
                  Recent Search Log ({searchLog.length})
                </h3>
                {searchLog.length > 0 && onClearSearchLog && (
                  <button
                    type="button"
                    onClick={onClearSearchLog}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-red-600 hover:underline"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Clear</span>
                  </button>
                )}
              </div>

              {searchLog.length === 0 ? (
                <p className="text-xs text-neutral-500">
                  No searches logged yet.
                </p>
              ) : (
                <ul className="divide-y divide-neutral-100 rounded-xl border border-neutral-200/80">
                  {searchLog.map((item) => (
                    <li key={item.id} className="px-3.5 py-2.5">
                      <div className="text-sm font-medium text-neutral-900 break-words">
                        {item.query}
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-neutral-500 tabular-nums">
                        <span>
                          {new Date(item.timestamp).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                            second: '2-digit',
                          })}
                        </span>
                        <span aria-hidden="true">&middot;</span>
                        <span>
                          {item.notified ? 'Local notified' : 'Local skipped'}
                        </span>
                        {item.relayed && (
                          <>
                            <span aria-hidden="true">&middot;</span>
                            <span>Relayed</span>
                          </>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        )}

        {/* TAB 6: PHOTOS */}
        {activeTab === 'photos' && (() => {
          const editingFolder =
            photoFolders.find((f) => f.id === editingFolderId) ?? photoFolders[0];

          const handleCreateFolder = () => {
            if (!onUpdatePhotoFolders) return;
            const id = `folder-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
            const newFolder: PhotoFolder = {
              id,
              name: `Folder ${photoFolders.length + 1}`,
              photos: [],
              forcedPhoto: null,
            };
            const next = [...photoFolders, newFolder];
            onUpdatePhotoFolders(next);
            setEditingFolderId(id);
            onSelectActivePhotoFolder?.(id);
          };

          const handleDeleteFolder = (folderId: string) => {
            if (!onUpdatePhotoFolders || photoFolders.length <= 1) return;
            const next = photoFolders.filter((f) => f.id !== folderId);
            onUpdatePhotoFolders(next);
            const fallbackId = next[0]?.id || '';
            setEditingFolderId(fallbackId);
            if (activePhotoFolderId === folderId && fallbackId) {
              onSelectActivePhotoFolder?.(fallbackId);
            }
          };

          const handleRenameFolder = (folderId: string, name: string) => {
            if (!onUpdatePhotoFolders) return;
            onUpdatePhotoFolders(
              photoFolders.map((f) => (f.id === folderId ? {...f, name} : f)),
            );
          };

          const handleUploadFolderPhotos = async (
            e: React.ChangeEvent<HTMLInputElement>,
          ) => {
            const files = e.target.files;
            if (!files || files.length === 0 || !editingFolder || !onUpdatePhotoFolders) {
              return;
            }
            setIsUploadingPhotos(true);
            setPhotoUploadMsg(null);
            try {
              const newItems: PhotoItem[] = [];
              for (let i = 0; i < files.length; i++) {
                const file = files[i];
                if (!file.type.startsWith('image/')) continue;
                const url = await readImageAsOriginalDataUrl(file);
                const ts = file.lastModified || Date.now();
                const {dateText, timeText} = formatPhotoTimestamp(ts);
                newItems.push({
                  id: `photo-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
                  url,
                  dateText,
                  timeText,
                  createdAt: ts,
                  label: file.name.replace(/\.[^.]+$/, ''),
                });
              }
              if (newItems.length > 0) {
                onUpdatePhotoFolders(
                  photoFolders.map((f) =>
                    f.id === editingFolder.id
                      ? {...f, photos: [...f.photos, ...newItems]}
                      : f,
                  ),
                );
                setPhotoUploadMsg(
                  `Added ${newItems.length} ${newItems.length === 1 ? 'photo' : 'photos'} to "${editingFolder.name}".`,
                );
                setTimeout(() => setPhotoUploadMsg(null), 3500);
              }
            } finally {
              setIsUploadingPhotos(false);
              if (folderPhotosInputRef.current) {
                folderPhotosInputRef.current.value = '';
              }
            }
          };

          const handleToggleForcedPhoto = (photo: PhotoItem) => {
            if (!editingFolder || !onUpdatePhotoFolders) return;
            const isAlreadyForced = editingFolder.forcedPhoto?.id === photo.id;
            onUpdatePhotoFolders(
              photoFolders.map((f) =>
                f.id === editingFolder.id
                  ? {...f, forcedPhoto: isAlreadyForced ? null : photo}
                  : f,
              ),
            );
            setPhotoUploadMsg(
              isAlreadyForced
                ? `Cleared forced image for "${editingFolder.name}".`
                : `Selected forced image for "${editingFolder.name}".`,
            );
            setTimeout(() => setPhotoUploadMsg(null), 3000);
          };

          const handleRemovePhoto = (photoId: string) => {
            if (!editingFolder || !onUpdatePhotoFolders) return;
            onUpdatePhotoFolders(
              photoFolders.map((f) =>
                f.id === editingFolder.id
                  ? {
                      ...f,
                      photos: f.photos.filter((p) => p.id !== photoId),
                      forcedPhoto:
                        f.forcedPhoto?.id === photoId ? null : f.forcedPhoto,
                    }
                  : f,
              ),
            );
          };

          const handleAddStarterSamples = () => {
            if (!editingFolder || !onUpdatePhotoFolders) return;
            const existingIds = new Set(editingFolder.photos.map((p) => p.id));
            const toAdd = STARTER_PHOTOS.filter((p) => !existingIds.has(p.id));
            if (toAdd.length === 0) return;
            onUpdatePhotoFolders(
              photoFolders.map((f) =>
                f.id === editingFolder.id
                  ? {...f, photos: [...f.photos, ...toAdd]}
                  : f,
              ),
            );
          };

          // Ensure any legacy separately-uploaded forcedPhoto appears seamlessly in the unified gallery
          const displayPhotos: PhotoItem[] = editingFolder
            ? editingFolder.forcedPhoto &&
              !editingFolder.photos.some(
                (p) => p.id === editingFolder.forcedPhoto?.id,
              )
              ? [editingFolder.forcedPhoto, ...editingFolder.photos]
              : editingFolder.photos
            : [];

          return (
            <div className="mt-4 space-y-4">
              <input
                ref={folderPhotosInputRef}
                type="file"
                accept="image/*"
                multiple
                onChange={handleUploadFolderPhotos}
                className="hidden"
              />

              {/* Brief Description & Open Photos Function */}
              <section className="rounded-2xl bg-white p-5 shadow-xs border border-blue-100/90">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
                  <div className="flex items-center gap-3.5">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-blue-50 text-blue-600 ring-1 ring-blue-100 shadow-xs">
                      <Images className="h-6 w-6 stroke-[2.2]" />
                    </div>
                    <div>
                      <h2 className="font-display text-base font-bold text-neutral-900">
                        Photos Settings
                      </h2>
                      <p className="text-xs text-neutral-500 mt-0.5 leading-relaxed">
                        Create folders, upload album images, and select 1 forced image per folder triggered on the next scroll after pressing the Heart button.
                      </p>
                    </div>
                  </div>

                  {onEnterMode && (
                    <button
                      type="button"
                      onClick={() => onEnterMode('photos')}
                      className="inline-flex items-center justify-center gap-2 shrink-0 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white shadow-xs hover:bg-blue-700 active:scale-95 transition-all"
                    >
                      <Images className="h-4 w-4" />
                      <span>Open Photos</span>
                    </button>
                  )}
                </div>
              </section>

              {/* Folder Dropdown Selector & Creation */}
              <section className="rounded-2xl bg-white p-4 sm:p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="photos-folder-select"
                    className="font-display text-sm font-semibold text-neutral-900"
                  >
                    Select Folder ({photoFolders.length})
                  </label>
                  <button
                    type="button"
                    onClick={handleCreateFolder}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-600 hover:bg-blue-100 active:scale-95 transition-all"
                  >
                    <FolderPlus className="h-4 w-4" />
                    <span>New Folder</span>
                  </button>
                </div>

                <div className="relative">
                  <select
                    id="photos-folder-select"
                    value={editingFolder?.id ?? ''}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setEditingFolderId(nextId);
                      onSelectActivePhotoFolder?.(nextId);
                    }}
                    className="w-full appearance-none rounded-xl border border-neutral-200 bg-neutral-50 py-3 pl-3.5 pr-10 text-[15px] font-semibold text-neutral-900 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 focus:outline-none transition-all cursor-pointer"
                  >
                    {photoFolders.map((folder) => (
                      <option key={folder.id} value={folder.id}>
                        {folder.name || 'Untitled'} ({folder.photos.length}{' '}
                        {folder.photos.length === 1 ? 'image' : 'images'})
                        {folder.forcedPhoto ? ' · Forced set' : ''}
                      </option>
                    ))}
                  </select>
                  <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-3.5 text-neutral-500">
                    <ChevronDown className="h-4 w-4 stroke-[2.2]" />
                  </div>
                </div>

                {editingFolder && (
                  <div className="flex items-end gap-2.5 pt-1 border-t border-neutral-100">
                    <div className="flex-1 min-w-0">
                      <label className="block text-xs font-semibold text-neutral-600 mb-1.5">
                        Folder Name
                      </label>
                      <input
                        type="text"
                        value={editingFolder.name}
                        onChange={(e) =>
                          handleRenameFolder(editingFolder.id, e.target.value)
                        }
                        placeholder="Folder Name"
                        className="w-full rounded-xl border border-neutral-200 bg-neutral-50 px-3 py-2 text-[15px] font-medium text-neutral-900 focus:border-blue-500 focus:outline-none"
                      />
                    </div>

                    {photoFolders.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleDeleteFolder(editingFolder.id)}
                        className="inline-flex h-[42px] shrink-0 items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3 text-xs font-semibold text-red-600 hover:bg-red-100"
                      >
                        <Trash2 className="h-4 w-4" />
                        <span>Delete Folder</span>
                      </button>
                    )}
                  </div>
                )}
              </section>

              {/* Unified Images & Forced Image Selection Gallery */}
              {editingFolder && (
                <section className="rounded-2xl bg-white p-4 sm:p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-display text-sm font-semibold text-neutral-900">
                        Images in &ldquo;{editingFolder.name}&rdquo; ({displayPhotos.length})
                      </h3>
                      <p className="text-xs text-neutral-500">
                        Tap any uploaded image below to select or clear it as the Forced Image.
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleAddStarterSamples}
                        className="min-h-[38px] rounded-xl border border-neutral-200 bg-white px-3 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-50"
                      >
                        Add Samples
                      </button>
                      <button
                        type="button"
                        disabled={isUploadingPhotos}
                        onClick={() => folderPhotosInputRef.current?.click()}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-blue-700 disabled:opacity-50"
                      >
                        <Plus className="h-4 w-4" />
                        <span>
                          {isUploadingPhotos ? 'Uploading...' : 'Upload Images'}
                        </span>
                      </button>
                    </div>
                  </div>

                  {photoUploadMsg && (
                    <div className="flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                      <span>{photoUploadMsg}</span>
                    </div>
                  )}

                  {displayPhotos.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-neutral-200 py-8 text-center text-xs text-neutral-500">
                      No images in this folder yet. Upload images or add starter samples.
                    </div>
                  ) : (
                    <div className="grid grid-cols-4 sm:grid-cols-5 md:grid-cols-6 gap-2.5">
                      {displayPhotos.map((photo) => {
                        const isForced = editingFolder.forcedPhoto?.id === photo.id;
                        return (
                          <div
                            key={photo.id}
                            className={`group relative aspect-square overflow-hidden rounded-xl bg-neutral-100 transition-all ${
                              isForced
                                ? 'ring-2 ring-blue-600 ring-offset-2'
                                : 'ring-1 ring-black/[0.06] hover:ring-blue-400'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => handleToggleForcedPhoto(photo)}
                              aria-pressed={isForced}
                              aria-label={
                                isForced
                                  ? `Deselect ${photo.label || 'photo'} as forced image`
                                  : `Select ${photo.label || 'photo'} as forced image`
                              }
                              className="block h-full w-full focus:outline-none"
                            >
                              <img
                                src={photo.url}
                                alt={photo.label || 'Folder photo'}
                                className="h-full w-full object-cover"
                              />
                              {isForced && (
                                <span className="absolute bottom-1.5 left-1.5 rounded-md bg-blue-600 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white shadow-xs">
                                  Forced
                                </span>
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleRemovePhoto(photo.id);
                              }}
                              aria-label="Remove photo"
                              className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-black/65 text-white shadow-xs hover:bg-red-600 transition-colors"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>
              )}
            </div>
          );
        })()}
      </main>

      {activeTab === 'note' && (
        <footer className="fixed bottom-0 left-0 right-0 z-30 border-t border-blue-200/60 bg-[#F0F4F8]/95 backdrop-blur-md safe-pb">
          <div className="mx-auto flex h-12 max-w-4xl items-center justify-between px-4">
            <div className="w-11" />
            <span className="text-xs font-normal text-neutral-600 tabular-nums">
              {filteredNotes.length}{' '}
              {filteredNotes.length === 1 ? 'Note' : 'Notes'}
            </span>
            <button
              type="button"
              onClick={() => {
                const id = onCreateNote();
                setSelectedNoteId(id);
              }}
              aria-label="New note"
              className="flex min-h-[44px] min-w-[44px] items-center justify-end text-blue-600 active:opacity-60"
            >
              <SquarePen className="h-5 w-5" />
            </button>
          </div>
        </footer>
      )}

    </div>
  );
};
