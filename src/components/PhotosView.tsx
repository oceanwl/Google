import {
  ChevronLeft,
  Heart,
  Image as ImageIcon,
  Info,
  MoreHorizontal,
  Share,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import React, {useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState} from 'react';
import type {PhotoFolder, PhotoItem} from '../types';

interface PhotosViewProps {
  folders: PhotoFolder[];
  activeFolderId: string;
  onSelectFolder: (folderId: string) => void;
  onDeletePhoto: (folderId: string, photoId: string) => void;
  onBackToHome: () => void;
  onOpenSetting: () => void;
  isExiting?: boolean;
  skipEnterAnimation?: boolean;
  onFullscreenChange?: (fullscreen: boolean) => void;
}

const THUMB_WIDTH = 18;
const THUMB_HEIGHT = 30;
const THUMB_GAP = 2;
const THUMB_STEP = THUMB_WIDTH + THUMB_GAP;
const ACTIVE_SIDE_MARGIN = 7;
const SWIPE_SEPARATOR_WIDTH = 26.5; // 7mm white separator (increased by 5mm from 2mm)

const GLASS_CONTROL_CLASS =
  'bg-white/92 backdrop-blur-xl border border-neutral-300/80 shadow-[0_3px_12px_rgba(0,0,0,0.07),0_1px_3px_rgba(0,0,0,0.04),inset_0_1px_0_rgba(255,255,255,0.95)]';

type PhotoLoadStage = 'current' | 'others' | 'ready';
type ImgFetchPriority = 'high' | 'low' | 'auto';
type PriorityImageElement = HTMLImageElement & {fetchPriority?: ImgFetchPriority};

// Tracks high-quality photo URLs already downloaded during this session
const preloadedPhotoUrls = new Set<string>();

function preloadHighQualityPhoto(
  url: string,
  priority: ImgFetchPriority,
  decodeBitmap: boolean,
  timeoutMs = 8000,
): Promise<void> {
  if (!url || typeof Image === 'undefined' || preloadedPhotoUrls.has(url)) {
    return Promise.resolve();
  }

  return new Promise((resolve) => {
    let settled = false;
    const img = new Image() as PriorityImageElement;
    img.decoding = 'async';
    img.fetchPriority = priority;

    const finish = (markLoaded: boolean) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      img.onload = null;
      img.onerror = null;
      if (markLoaded) {
        preloadedPhotoUrls.add(url);
      }
      resolve();
    };

    const timer = window.setTimeout(() => finish(false), timeoutMs);

    img.onload = () => {
      if (decodeBitmap && typeof img.decode === 'function') {
        img
          .decode()
          .catch(() => {})
          .finally(() => finish(true));
      } else {
        finish(true);
      }
    };

    img.onerror = () => finish(false);
    img.src = url;
  });
}

async function preloadPhotoQueue(
  urls: string[],
  concurrency: number,
  priority: ImgFetchPriority,
  isCancelled: () => boolean,
  decodeFirstCount = 0,
): Promise<void> {
  const pending: string[] = [];
  const seen = new Set<string>();
  for (const url of urls) {
    if (!url || seen.has(url) || preloadedPhotoUrls.has(url)) continue;
    seen.add(url);
    pending.push(url);
  }
  if (pending.length === 0 || isCancelled()) return;

  let cursor = 0;
  const workerCount = Math.min(Math.max(1, concurrency), pending.length);

  const worker = async () => {
    while (!isCancelled()) {
      const idx = cursor++;
      if (idx >= pending.length) return;
      await preloadHighQualityPhoto(pending[idx], priority, idx < decodeFirstCount);
    }
  };

  await Promise.all(Array.from({length: workerCount}, () => worker()));
}

function collectCurrentFolderUrls(
  folder: PhotoFolder | undefined,
  currentSlot: number,
): string[] {
  if (!folder) return [];
  const forcedPhoto = folder.forcedPhoto ?? null;
  const visiblePhotos = forcedPhoto
    ? folder.photos.filter((p) => p.id !== forcedPhoto.id)
    : folder.photos;

  const urls: string[] = [];
  const seen = new Set<string>();
  const add = (url: string | undefined) => {
    if (!url || seen.has(url)) return;
    seen.add(url);
    urls.push(url);
  };

  const getVisibleAt = (slot: number) => {
    if (visiblePhotos.length === 0) return undefined;
    const normalized = ((slot % visiblePhotos.length) + visiblePhotos.length) % visiblePhotos.length;
    return visiblePhotos[normalized]?.url;
  };

  // Active photo first, then forced photo, then immediate neighbors, then rest of folder
  add(getVisibleAt(currentSlot));
  add(forcedPhoto?.url);
  for (let dist = 1; dist <= 3; dist++) {
    add(getVisibleAt(currentSlot + dist));
    add(getVisibleAt(currentSlot - dist));
  }
  for (const photo of visiblePhotos) {
    add(photo.url);
  }
  return urls;
}

function collectOtherFoldersUrls(
  folders: PhotoFolder[],
  activeFolderId: string | undefined,
  excludeUrls: Set<string>,
): string[] {
  const urls: string[] = [];
  const seen = new Set<string>(excludeUrls);
  const add = (url: string | undefined) => {
    if (!url || seen.has(url)) return;
    seen.add(url);
    urls.push(url);
  };

  for (const folder of folders) {
    if (folder.id === activeFolderId) continue;
    add(folder.forcedPhoto?.url);
    for (const photo of folder.photos) {
      add(photo.url);
    }
  }
  return urls;
}

export const PhotosView: React.FC<PhotosViewProps> = ({
  folders,
  activeFolderId,
  onSelectFolder,
  onDeletePhoto,
  onBackToHome,
  onOpenSetting,
  isExiting = false,
  skipEnterAnimation = false,
  onFullscreenChange,
}) => {
  const activeFolder = useMemo(
    () => folders.find((f) => f.id === activeFolderId) ?? folders[0],
    [folders, activeFolderId],
  );

  const forcedPhoto = activeFolder?.forcedPhoto ?? null;
  const photos = useMemo(() => {
    const rawPhotos = activeFolder?.photos ?? [];
    if (!forcedPhoto) return rawPhotos;
    return rawPhotos.filter((p) => p.id !== forcedPhoto.id);
  }, [activeFolder?.photos, forcedPhoto]);

  const [showFolderMenu, setShowFolderMenu] = useState(false);
  const [showInfoSheet, setShowInfoSheet] = useState(false);
  const [isForcedArmed, setIsForcedArmed] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [folderTransition, setFolderTransition] = useState<'idle' | 'out' | 'in'>('idle');
  const [loadStage, setLoadStage] = useState<PhotoLoadStage>('current');
  const featuresReady = loadStage === 'ready';
  const lastFullscreenToggleRef = useRef<number>(0);
  const rootTapRef = useRef<{pointerId: number; x: number; y: number} | null>(null);

  // Continuous virtual slot position (ref-driven for 60/120fps) & integer anchor state
  const [anchorSlot, setAnchorSlot] = useState<number>(0);
  const anchorSlotRef = useRef<number>(0);
  const [injectedSlots, setInjectedSlots] = useState<Record<number, PhotoItem>>({});
  const scrollPosRef = useRef<number>(0);
  const velocityRef = useRef<number>(0);
  const snapTargetRef = useRef<number | null>(null);
  const isDraggingRef = useRef<boolean>(false);
  const isPhotoDraggingRef = useRef<boolean>(false);
  const lastHapticSlotRef = useRef<number>(0);
  const forcedArmedRef = useRef<boolean>(false);
  const forcedTargetSlotRef = useRef<number | null>(null);
  const hasScrolledInGestureRef = useRef<boolean>(false);

  const dragStartXRef = useRef<number>(0);
  const dragStartPosRef = useRef<number>(0);
  const dragDistanceRef = useRef<number>(0);
  const samplesRef = useRef<{x: number; t: number}[]>([]);

  // Direct GPU DOM element registries for zero-re-render swipe & scroll transforms
  const carouselSlideRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const thumbItemRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const photoBoxWidthRef = useRef<number>(390);
  const lastTickTimeRef = useRef<number | null>(null);
  const swipeCarouselModeRef = useRef<boolean>(false);

  // Photo surface swipe & viewport measurement
  const mainViewportRef = useRef<HTMLDivElement | null>(null);
  const [mainViewportSize, setMainViewportSize] = useState<{width: number; height: number}>({
    width: 390,
    height: 600,
  });
  const photoStartXRef = useRef<number>(0);
  const photoStartYRef = useRef<number>(0);
  const photoStartTimeRef = useRef<number>(0);
  const photoStartSlotRef = useRef<number>(0);
  const photoMovedRef = useRef<boolean>(false);
  const photoSamplesRef = useRef<{x: number; t: number}[]>([]);

  const rafRef = useRef<number | null>(null);
  const wheelEndTimerRef = useRef<number | null>(null);
  const switchTimerOutRef = useRef<number | null>(null);
  const switchTimerInRef = useRef<number | null>(null);

  const forcedPhotoRef = useRef<PhotoItem | null>(forcedPhoto);
  forcedPhotoRef.current = forcedPhoto;
  const photosLenRef = useRef<number>(photos.length);
  photosLenRef.current = photos.length;

  useEffect(() => {
    const el = mainViewportRef.current;
    if (!el) return;
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setMainViewportSize({width: rect.width, height: rect.height});
      }
    };
    updateSize();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(updateSize);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', updateSize);
    return () => window.removeEventListener('resize', updateSize);
  }, []);

  const applyScrollTransforms = useCallback((pos: number) => {
    scrollPosRef.current = pos;
    const nextAnchor = Math.round(pos);
    const stride = photoBoxWidthRef.current + SWIPE_SEPARATOR_WIDTH;
    const carouselPos = swipeCarouselModeRef.current ? pos : nextAnchor;

    carouselSlideRefs.current.forEach((el, slotIdx) => {
      const delta = slotIdx - carouselPos;
      const offsetPx = delta * stride;
      el.style.transform = `translate3d(${offsetPx}px, 0, 0)`;
    });

    thumbItemRefs.current.forEach((el, slotIdx) => {
      const delta = slotIdx - pos;
      let extraGapPx = 0;
      if (Math.abs(delta) >= 0.01) {
        const sign = delta > 0 ? 1 : -1;
        const factor = Math.min(1, Math.abs(delta));
        extraGapPx = sign * ACTIVE_SIDE_MARGIN * factor;
      }
      const translateX = delta * THUMB_STEP + extraGapPx;
      el.style.transform = `translate3d(calc(-50% + ${translateX}px), -50%, 0)`;
    });

    if (nextAnchor !== anchorSlotRef.current) {
      anchorSlotRef.current = nextAnchor;
      setAnchorSlot(nextAnchor);
    }
  }, []);

  // Reset reel cleanly when folder changes
  useEffect(() => {
    scrollPosRef.current = 0;
    anchorSlotRef.current = 0;
    velocityRef.current = 0;
    snapTargetRef.current = null;
    forcedTargetSlotRef.current = null;
    lastHapticSlotRef.current = 0;
    forcedArmedRef.current = false;
    lastTickTimeRef.current = null;
    swipeCarouselModeRef.current = false;
    setIsForcedArmed(false);
    setInjectedSlots({});
    setAnchorSlot(0);
    applyScrollTransforms(0);
    setShowFolderMenu(false);
    setShowInfoSheet(false);
    setIsFullscreen(false);
  }, [activeFolder?.id, applyScrollTransforms]);

  useEffect(() => {
    onFullscreenChange?.(isFullscreen);
  }, [isFullscreen, onFullscreenChange]);

  useEffect(() => {
    return () => {
      onFullscreenChange?.(false);
    };
  }, [onFullscreenChange]);

  const toggleFullscreenSafe = useCallback(() => {
    const now = performance.now();
    if (now - lastFullscreenToggleRef.current < 320) return;
    lastFullscreenToggleRef.current = now;
    setIsFullscreen((prev) => !prev);
  }, []);

  const triggerHaptic = useCallback(() => {
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(8);
      }
    } catch {
      // Ignore if vibration is unsupported
    }
  }, []);

  const injectForcedAtSlot = useCallback((slotIndex: number) => {
    const fp = forcedPhotoRef.current;
    if (!fp) return;
    setInjectedSlots({
      [slotIndex]: fp,
    });
  }, []);

  // Time-normalized (60Hz / 120Hz) momentum & snap physics loop
  const ensureAnimationLoop = useCallback(() => {
    if (rafRef.current !== null) return;
    lastTickTimeRef.current = null;

    const tick = (now: number) => {
      if (isDraggingRef.current || isPhotoDraggingRef.current) {
        rafRef.current = null;
        lastTickTimeRef.current = null;
        return;
      }

      const prevTime = lastTickTimeRef.current ?? now - 16.6667;
      lastTickTimeRef.current = now;
      const dtMs = Math.min(36, Math.max(2, now - prevTime));
      const dtFrames = dtMs / 16.6667;

      let pos = scrollPosRef.current;
      let vel = velocityRef.current;
      const snapTarget = snapTargetRef.current;

      if (snapTarget !== null) {
        const diff = snapTarget - pos;
        if (Math.abs(diff) < 0.0015) {
          pos = snapTarget;
          velocityRef.current = 0;
          snapTargetRef.current = null;
          lastTickTimeRef.current = null;
          swipeCarouselModeRef.current = false;
          applyScrollTransforms(pos);
          rafRef.current = null;
          return;
        }
        const snapEase = 1 - Math.pow(1 - 0.28, dtFrames);
        pos += diff * snapEase;
      } else {
        pos += vel * dtFrames;
        vel *= Math.pow(0.962, dtFrames); // Frame-rate independent coast duration

        // Arm forced-photo insertion only near the natural end of deceleration
        // so forced scroll duration matches normal scroll duration
        if (
          forcedArmedRef.current &&
          forcedPhotoRef.current &&
          hasScrolledInGestureRef.current &&
          forcedTargetSlotRef.current === null &&
          Math.abs(vel) < 0.055
        ) {
          const dir = vel >= 0 ? 1 : -1;
          const landingSlot =
            Math.abs(vel) < 0.028 ? Math.round(pos) : Math.round(pos) + dir;
          injectForcedAtSlot(landingSlot);
          forcedTargetSlotRef.current = landingSlot;
          forcedArmedRef.current = false;
          setIsForcedArmed(false);
          hasScrolledInGestureRef.current = false;
        }

        if (forcedTargetSlotRef.current !== null) {
          const target = forcedTargetSlotRef.current;
          const dir = vel >= 0 ? 1 : -1;
          const almostAtTarget =
            dir > 0 ? pos >= target - 0.15 : pos <= target + 0.15;
          if (almostAtTarget || Math.abs(vel) < 0.025) {
            vel = 0;
            snapTargetRef.current = target;
            forcedTargetSlotRef.current = null;
            hasScrolledInGestureRef.current = false;
          }
        } else if (Math.abs(vel) < 0.025) {
          vel = 0;
          snapTargetRef.current = Math.round(pos);
          hasScrolledInGestureRef.current = false;
        }
        velocityRef.current = vel;
      }

      const rounded = Math.round(pos);
      if (rounded !== lastHapticSlotRef.current) {
        lastHapticSlotRef.current = rounded;
        triggerHaptic();
      }

      applyScrollTransforms(pos);
      rafRef.current = window.requestAnimationFrame(tick);
    };

    rafRef.current = window.requestAnimationFrame(tick);
  }, [applyScrollTransforms, injectForcedAtSlot, triggerHaptic]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
      if (wheelEndTimerRef.current !== null) {
        window.clearTimeout(wheelEndTimerRef.current);
      }
      if (switchTimerOutRef.current !== null) {
        window.clearTimeout(switchTimerOutRef.current);
      }
      if (switchTimerInRef.current !== null) {
        window.clearTimeout(switchTimerInRef.current);
      }
    };
  }, []);

  // Heart button trigger: arm or disarm forced photo for the next scroll/swipe
  const handleToggleForcedArm = useCallback(() => {
    if (!forcedPhotoRef.current) return;
    const nextArmed = !forcedArmedRef.current;
    forcedArmedRef.current = nextArmed;
    setIsForcedArmed(nextArmed);

    if (
      nextArmed &&
      !isDraggingRef.current &&
      !isPhotoDraggingRef.current &&
      hasScrolledInGestureRef.current &&
      Math.abs(velocityRef.current) > 0.01 &&
      Math.abs(velocityRef.current) < 0.055
    ) {
      const dir = velocityRef.current >= 0 ? 1 : -1;
      const landingSlot = Math.round(scrollPosRef.current) + dir;
      injectForcedAtSlot(landingSlot);
      forcedTargetSlotRef.current = landingSlot;
      forcedArmedRef.current = false;
      setIsForcedArmed(false);
      hasScrolledInGestureRef.current = false;
      ensureAnimationLoop();
    }
  }, [ensureAnimationLoop, injectForcedAtSlot]);

  // Helper to resolve which photo appears at any virtual slot index
  const getPhotoAtSlot = useCallback(
    (slotIdx: number): PhotoItem | null => {
      if (injectedSlots[slotIdx]) {
        return injectedSlots[slotIdx];
      }
      if (photos.length === 0) return null;
      const normalized = ((slotIdx % photos.length) + photos.length) % photos.length;
      return photos[normalized];
    },
    [injectedSlots, photos],
  );

  const currentSlot = anchorSlot;
  const activePhoto = getPhotoAtSlot(currentSlot);
  const isCurrentInjected = Boolean(injectedSlots[currentSlot]);

  // Maintain strict 1000 x 1500 (2:3) display proportions within available viewport
  const photoBoxDimensions = useMemo(() => {
    const availW = Math.max(120, mainViewportSize.width);
    const availH = Math.max(180, mainViewportSize.height - 10);
    const width = Math.min(availW, (availH * 2) / 3, 1000);
    const height = Math.min(width * 1.5, 1500);
    return {
      width: Math.round(width),
      height: Math.round(height),
    };
  }, [mainViewportSize.height, mainViewportSize.width]);
  photoBoxWidthRef.current = photoBoxDimensions.width;

  const foldersRef = useRef<PhotoFolder[]>(folders);
  foldersRef.current = folders;
  const activeFolderRef = useRef<PhotoFolder | undefined>(activeFolder);
  activeFolderRef.current = activeFolder;
  const allFoldersPhotoCount = useMemo(
    () =>
      folders.reduce(
        (sum, folder) => sum + folder.photos.length + (folder.forcedPhoto ? 1 : 0),
        0,
      ),
    [folders],
  );

  // 3-stage loading priority:
  // 1) Current folder photos at high quality
  // 2) Other folders' photos at high quality
  // 3) Secondary UI features (scrubber thumbnails, folder menu, toolbar controls)
  useEffect(() => {
    if (isExiting) return;
    let cancelled = false;
    let readyRafId: number | null = null;
    const isCancelled = () => cancelled;

    const runPriorityLoad = async () => {
      const currentFolder = activeFolderRef.current;
      const allFolders = foldersRef.current;
      const stage1Urls = collectCurrentFolderUrls(currentFolder, anchorSlotRef.current);
      const stage1Set = new Set(stage1Urls);
      const stage2Urls = collectOtherFoldersUrls(allFolders, currentFolder?.id, stage1Set);

      const needsStage1 = stage1Urls.some((url) => !preloadedPhotoUrls.has(url));
      const needsStage2 = stage2Urls.some((url) => !preloadedPhotoUrls.has(url));

      if (!needsStage1 && !needsStage2) {
        if (!cancelled) setLoadStage('ready');
        return;
      }

      if (needsStage1) {
        setLoadStage('current');
        await preloadPhotoQueue(stage1Urls, 4, 'high', isCancelled, 8);
        if (cancelled) return;
      }

      if (needsStage2) {
        setLoadStage('others');
        await preloadPhotoQueue(stage2Urls, 3, 'low', isCancelled, 0);
        if (cancelled) return;
      }

      readyRafId = window.requestAnimationFrame(() => {
        if (!cancelled) {
          setLoadStage('ready');
        }
      });
    };

    void runPriorityLoad();

    return () => {
      cancelled = true;
      if (readyRafId !== null) {
        window.cancelAnimationFrame(readyRafId);
      }
    };
  }, [activeFolder?.id, allFoldersPhotoCount, isExiting]);

  // Keep nearby slides decoded ahead of swipes once initial priority loading finishes
  useEffect(() => {
    if (!featuresReady || typeof Image === 'undefined') return;
    const urls = new Set<string>();
    for (let offset = -3; offset <= 3; offset++) {
      const item = getPhotoAtSlot(anchorSlot + offset);
      if (item?.url) urls.add(item.url);
    }
    if (forcedPhoto?.url) urls.add(forcedPhoto.url);
    urls.forEach((url) => {
      const img = new Image() as PriorityImageElement;
      img.decoding = 'async';
      img.fetchPriority = 'high';
      img.src = url;
      if (typeof img.decode === 'function') {
        img.decode().catch(() => {});
      }
    });
  }, [anchorSlot, featuresReady, forcedPhoto, getPhotoAtSlot]);

  // Direct left/right swipe on the photo itself
  const handlePhotoPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!activePhoto || !e.isPrimary) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    isPhotoDraggingRef.current = true;
    velocityRef.current = 0;
    snapTargetRef.current = null;
    forcedTargetSlotRef.current = null;
    const now = performance.now();
    photoStartXRef.current = e.clientX;
    photoStartYRef.current = e.clientY;
    photoStartTimeRef.current = now;
    photoStartSlotRef.current = Math.round(scrollPosRef.current);
    photoMovedRef.current = false;
    photoSamplesRef.current = [{x: e.clientX, t: now}];
  };

  const handlePhotoPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isPhotoDraggingRef.current || !e.isPrimary) return;
    const dx = e.clientX - photoStartXRef.current;
    const dy = e.clientY - photoStartYRef.current;

    if (!photoMovedRef.current && (Math.abs(dx) > 6 || Math.abs(dy) > 6)) {
      photoMovedRef.current = true;
      swipeCarouselModeRef.current = true;
      hasScrolledInGestureRef.current = true;
    }

    if (photoMovedRef.current) {
      const frameWidth = Math.max(220, photoBoxWidthRef.current);
      const stride = frameWidth + SWIPE_SEPARATOR_WIDTH;
      const clampedDelta = Math.max(-1.1, Math.min(1.1, -dx / stride));
      const nextPos = photoStartSlotRef.current + clampedDelta;
      applyScrollTransforms(nextPos);
    }

    const now = performance.now();
    photoSamplesRef.current.push({x: e.clientX, t: now});
    if (photoSamplesRef.current.length > 8) {
      photoSamplesRef.current = photoSamplesRef.current.filter((s) => now - s.t <= 90);
    }
  };

  const handlePhotoPointerCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isPhotoDraggingRef.current) return;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // safe
    }
    isPhotoDraggingRef.current = false;
    if (photoMovedRef.current) {
      snapTargetRef.current = Math.round(scrollPosRef.current);
      ensureAnimationLoop();
    }
  };

  const handlePhotoPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isPhotoDraggingRef.current || !e.isPrimary) return;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // safe
    }
    isPhotoDraggingRef.current = false;

    if (!photoMovedRef.current) {
      e.stopPropagation();
      if (showFolderMenu) {
        setShowFolderMenu(false);
        return;
      }
      if (showInfoSheet) {
        setShowInfoSheet(false);
        return;
      }
      if (activePhoto && featuresReady) {
        toggleFullscreenSafe();
      }
      return;
    }

    const now = performance.now();
    const dx = e.clientX - photoStartXRef.current;
    const recent = photoSamplesRef.current.filter((s) => now - s.t <= 90);
    let vx = 0;
    if (recent.length >= 2) {
      const first = recent[0];
      const last = recent[recent.length - 1];
      const dt = Math.max(8, last.t - first.t);
      vx = (last.x - first.x) / dt;
    } else {
      const elapsed = Math.max(12, now - photoStartTimeRef.current);
      vx = dx / elapsed;
    }

    let slotDelta = 0;
    if (dx < -28 || vx < -0.22) {
      slotDelta = 1;
    } else if (dx > 28 || vx > 0.22) {
      slotDelta = -1;
    }

    const targetSlot = photoStartSlotRef.current + slotDelta;
    if (slotDelta !== 0) {
      if (forcedArmedRef.current && forcedPhotoRef.current) {
        injectForcedAtSlot(targetSlot);
        forcedArmedRef.current = false;
        setIsForcedArmed(false);
        hasScrolledInGestureRef.current = false;
      }
      if (targetSlot !== lastHapticSlotRef.current) {
        lastHapticSlotRef.current = targetSlot;
        triggerHaptic();
      }
    }

    snapTargetRef.current = targetSlot;
    ensureAnimationLoop();
  };

  // Pointer handlers for thumbnail reel scrubbing
  const handleReelPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!featuresReady || (photos.length === 0 && !forcedPhoto)) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    isDraggingRef.current = true;
    swipeCarouselModeRef.current = false;
    snapTargetRef.current = null;
    forcedTargetSlotRef.current = null;
    velocityRef.current = 0;
    dragStartXRef.current = e.clientX;
    dragStartPosRef.current = scrollPosRef.current;
    dragDistanceRef.current = 0;
    hasScrolledInGestureRef.current = false;
    samplesRef.current = [{x: e.clientX, t: performance.now()}];
    applyScrollTransforms(scrollPosRef.current);
  };

  const handleReelPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingRef.current) return;
    const dx = e.clientX - dragStartXRef.current;
    dragDistanceRef.current = Math.max(dragDistanceRef.current, Math.abs(dx));
    if (dragDistanceRef.current > 4) {
      hasScrolledInGestureRef.current = true;
    }

    const nextPos = dragStartPosRef.current - dx / THUMB_STEP;
    applyScrollTransforms(nextPos);

    const rounded = Math.round(nextPos);
    if (rounded !== lastHapticSlotRef.current) {
      lastHapticSlotRef.current = rounded;
      triggerHaptic();
    }

    const now = performance.now();
    samplesRef.current.push({x: e.clientX, t: now});
    // Keep only recent 110ms of samples
    samplesRef.current = samplesRef.current.filter((s) => now - s.t <= 110);
  };

  const finishDrag = (clientX: number) => {
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;

    const now = performance.now();
    const recent = samplesRef.current.filter((s) => now - s.t <= 95);
    let vel = 0;
    if (recent.length >= 2) {
      const first = recent[0];
      const last = recent[recent.length - 1];
      const dt = Math.max(8, last.t - first.t);
      const pxPerMs = (last.x - first.x) / dt;
      // Convert to thumbnails per 16ms frame with higher sensitivity
      vel = (-pxPerMs * 16 * 1.35) / THUMB_STEP;
      vel = Math.max(-4.2, Math.min(4.2, vel));
    }

    if (Math.abs(vel) > 0.04) {
      hasScrolledInGestureRef.current = true;
      velocityRef.current = vel;
      snapTargetRef.current = null;
      ensureAnimationLoop();
    } else if (
      dragDistanceRef.current > 6 &&
      forcedArmedRef.current &&
      forcedPhotoRef.current
    ) {
      // Slow drag release while Heart trigger was armed: insert right before stopping
      const landingSlot = Math.round(scrollPosRef.current);
      injectForcedAtSlot(landingSlot);
      forcedArmedRef.current = false;
      setIsForcedArmed(false);
      hasScrolledInGestureRef.current = false;
      snapTargetRef.current = landingSlot;
      ensureAnimationLoop();
    } else if (dragDistanceRef.current <= 6) {
      // Treat as tap — check distance from center slot
      const rect = reelContainerRef.current?.getBoundingClientRect();
      if (rect) {
        const centerX = rect.left + rect.width / 2;
        const offsetPx = clientX - centerX;
        const slotDelta = Math.round(offsetPx / THUMB_STEP);
        if (slotDelta !== 0) {
          snapTargetRef.current = Math.round(scrollPosRef.current) + slotDelta;
          ensureAnimationLoop();
        } else {
          snapTargetRef.current = Math.round(scrollPosRef.current);
          ensureAnimationLoop();
        }
      }
    } else {
      snapTargetRef.current = Math.round(scrollPosRef.current);
      ensureAnimationLoop();
    }
  };

  const handleReelPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // safe
    }
    finishDrag(e.clientX);
  };

  const handleReelWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (!featuresReady) return;
    const rawDelta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    if (Math.abs(rawDelta) < 0.5) return;
    swipeCarouselModeRef.current = false;
    hasScrolledInGestureRef.current = true;
    snapTargetRef.current = null;
    forcedTargetSlotRef.current = null;
    const stepDelta = rawDelta / (THUMB_STEP * 1.6);
    const nextPos = scrollPosRef.current + stepDelta;
    applyScrollTransforms(nextPos);
    velocityRef.current = Math.max(-3.2, Math.min(3.2, stepDelta * 0.65));

    const rounded = Math.round(nextPos);
    if (rounded !== lastHapticSlotRef.current) {
      lastHapticSlotRef.current = rounded;
      triggerHaptic();
    }

    if (wheelEndTimerRef.current !== null) {
      window.clearTimeout(wheelEndTimerRef.current);
    }
    wheelEndTimerRef.current = window.setTimeout(() => {
      ensureAnimationLoop();
    }, 55);
  };

  const reelContainerRef = useRef<HTMLDivElement | null>(null);

  const visibleThumbSlots = useMemo(() => {
    if (photos.length === 0 && !isCurrentInjected) return [];
    const slots: number[] = [];
    for (let i = anchorSlot - 10; i <= anchorSlot + 10; i++) {
      slots.push(i);
    }
    return slots;
  }, [anchorSlot, photos.length, isCurrentInjected]);

  const handleSwitchFolder = (folderId: string) => {
    setShowFolderMenu(false);
    if (folderId === activeFolder?.id) return;

    if (switchTimerOutRef.current !== null) {
      window.clearTimeout(switchTimerOutRef.current);
    }
    if (switchTimerInRef.current !== null) {
      window.clearTimeout(switchTimerInRef.current);
    }

    setFolderTransition('out');
    switchTimerOutRef.current = window.setTimeout(() => {
      onSelectFolder(folderId);
      setFolderTransition('in');
      switchTimerInRef.current = window.setTimeout(() => {
        setFolderTransition('idle');
        switchTimerInRef.current = null;
      }, 240);
      switchTimerOutRef.current = null;
    }, 140);
  };

  const handleDeleteCurrent = () => {
    if (!activeFolder || !activePhoto) return;
    if (isCurrentInjected) {
      setInjectedSlots((prev) => {
        const next = {...prev};
        delete next[currentSlot];
        return next;
      });
    }
    if (activeFolder.photos.some((p) => p.id === activePhoto.id)) {
      onDeletePhoto(activeFolder.id, activePhoto.id);
    }
  };

  const handleShare = async () => {
    if (!activePhoto) return;
    try {
      if (navigator.share) {
        await navigator.share({
          title: activePhoto.label || activeFolder?.name || 'Photo',
          text: `${activePhoto.dateText} · ${activePhoto.timeText}`,
        });
      }
    } catch {
      // User dismissed share sheet
    }
  };

  const carouselSlots = useMemo(() => {
    if (loadStage === 'current') {
      return [anchorSlot - 1, anchorSlot, anchorSlot + 1];
    }
    return [
      anchorSlot - 2,
      anchorSlot - 1,
      anchorSlot,
      anchorSlot + 1,
      anchorSlot + 2,
    ];
  }, [anchorSlot, loadStage]);

  // Sync newly mounted or resized slide/thumbnail transforms synchronously before paint
  useLayoutEffect(() => {
    applyScrollTransforms(scrollPosRef.current);
  }, [
    anchorSlot,
    featuresReady,
    loadStage,
    photoBoxDimensions.width,
    photos.length,
    isCurrentInjected,
    applyScrollTransforms,
  ]);

  return (
    <div
      onPointerDown={(e) => {
        if (isFullscreen && e.isPrimary && e.target === e.currentTarget) {
          rootTapRef.current = {
            pointerId: e.pointerId,
            x: e.clientX,
            y: e.clientY,
          };
        }
      }}
      onPointerUp={(e) => {
        const tap = rootTapRef.current;
        rootTapRef.current = null;
        if (
          isFullscreen &&
          e.isPrimary &&
          e.target === e.currentTarget &&
          tap &&
          tap.pointerId === e.pointerId &&
          Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 10
        ) {
          toggleFullscreenSafe();
        }
      }}
      onPointerCancel={() => {
        rootTapRef.current = null;
      }}
      className={`fixed inset-0 z-30 flex flex-col select-none transition-colors duration-200 ${
        isFullscreen ? 'bg-black text-white' : 'bg-white text-neutral-900'
      } ${
        isExiting
          ? 'animate-app-exit pointer-events-none'
          : skipEnterAnimation
            ? ''
            : 'animate-app-enter'
      }`}
      style={{
        height: 'var(--app-h, 100dvh)',
      }}
    >
      {/* Top Bar matching iOS Photos (lowered further by 1mm) */}
      <header
        className={`relative z-30 flex items-center justify-between px-4 pb-2 shrink-0 transition-opacity duration-200 ${
          isFullscreen ? 'opacity-0 pointer-events-none' : 'opacity-100'
        }`}
        style={{paddingTop: 'calc(max(env(safe-area-inset-top), 12px) + 21.3px)'}}
      >
        <button
          type="button"
          onClick={onBackToHome}
          aria-label="Back to Home Screen"
          className={`flex h-[44px] w-[44px] items-center justify-center rounded-full ${GLASS_CONTROL_CLASS} text-neutral-900 active:scale-95 transition-transform`}
        >
          <ChevronLeft className="h-6 w-6 stroke-[2.1] -ml-0.5" />
        </button>

        {/* Center Date / Time Pill (deferred until Stage 3 features are ready) */}
        <div
          aria-hidden={!featuresReady}
          className={`flex flex-col items-center justify-center rounded-full ${GLASS_CONTROL_CLASS} px-5 py-1.5 leading-tight min-w-[144px] transition-all duration-200 ease-out ${
            !featuresReady || folderTransition === 'out'
              ? 'opacity-0 scale-95 pointer-events-none'
              : 'opacity-100 scale-100'
          }`}
        >
          <span className="text-[15px] font-semibold tracking-tight text-neutral-900">
            {activePhoto ? activePhoto.dateText : activeFolder?.name || 'Photos'}
          </span>
          <span className="text-[11px] font-semibold text-neutral-800 tabular-nums mt-0.5">
            {activePhoto ? activePhoto.timeText : `${photos.length} Photos`}
          </span>
        </div>

        {/* Right ... Folder Menu Trigger (deferred until Stage 3 features are ready) */}
        <div className="relative">
          <button
            type="button"
            disabled={!featuresReady}
            onClick={() => setShowFolderMenu((v) => !v)}
            aria-label="Choose photo folder"
            aria-expanded={featuresReady && showFolderMenu}
            className={`flex h-[44px] w-[44px] items-center justify-center rounded-full ${GLASS_CONTROL_CLASS} text-neutral-900 active:scale-95 transition-[opacity,transform] duration-200 ${
              featuresReady ? 'opacity-100' : 'opacity-0 pointer-events-none'
            }`}
          >
            <MoreHorizontal className="h-5 w-5 stroke-[2.2]" />
          </button>

          {featuresReady && showFolderMenu && (
            <>
              <div
                className="fixed inset-0 z-40"
                onClick={() => setShowFolderMenu(false)}
              />
              <div className="absolute right-0 top-[52px] z-50 w-56 overflow-hidden rounded-2xl bg-white/95 backdrop-blur-xl shadow-[0_12px_36px_rgba(0,0,0,0.16)] ring-1 ring-black/[0.08] py-1.5">
                <div className="px-3.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
                  Folders
                </div>
                <div className="divide-y divide-neutral-100 max-h-64 overflow-y-auto">
                  {folders.map((folder) => {
                    const isSelected = folder.id === activeFolder?.id;
                    return (
                      <button
                        key={folder.id}
                        type="button"
                        onClick={() => handleSwitchFolder(folder.id)}
                        className={`flex min-h-[44px] w-full items-center justify-between px-3.5 py-2 text-left text-[15px] hover:bg-neutral-100/80 active:bg-neutral-100 ${
                          isSelected ? 'bg-neutral-100/70' : ''
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`truncate ${
                              isSelected
                                ? 'font-bold text-neutral-950'
                                : 'font-normal text-neutral-800'
                            }`}
                          >
                            {folder.name || 'Untitled'}
                          </span>
                        </div>
                        <span
                          className={`text-xs tabular-nums shrink-0 pl-2 ${
                            isSelected
                              ? 'font-bold text-neutral-700'
                              : 'font-normal text-neutral-400'
                          }`}
                        >
                          {folder.forcedPhoto
                            ? folder.photos.filter(
                                (p) => p.id !== folder.forcedPhoto?.id,
                              ).length
                            : folder.photos.length}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </div>
      </header>

      {/* Main Center Photo Area (1000x1500 ratio, moved down to leave ~1mm gap above thumbnails) */}
      <main
        ref={mainViewportRef}
        onPointerDown={handlePhotoPointerDown}
        onPointerMove={handlePhotoPointerMove}
        onPointerUp={handlePhotoPointerUp}
        onPointerCancel={handlePhotoPointerCancel}
        className={`relative flex-1 min-h-0 w-full flex items-end justify-center pt-2 pb-[2px] overflow-hidden touch-none transition-[opacity,transform,background-color] duration-200 ease-out ${
          isFullscreen ? 'bg-black' : 'bg-white'
        } ${
          folderTransition === 'out'
            ? 'opacity-0 scale-[0.97]'
            : 'opacity-100 scale-100'
        }`}
      >
        {activePhoto ? (
          <div
            style={{
              width: `${photoBoxDimensions.width}px`,
              height: `${photoBoxDimensions.height}px`,
              contain: 'layout style paint',
            }}
            className={`relative overflow-hidden transition-[background-color] duration-200 ease-out ${
              isFullscreen ? 'bg-black' : 'bg-white'
            }`}
          >
            {carouselSlots.map((slotIdx) => {
              const slotPhoto = getPhotoAtSlot(slotIdx);
              if (!slotPhoto) return null;
              const carouselPos = swipeCarouselModeRef.current
                ? scrollPosRef.current
                : anchorSlot;
              const delta = slotIdx - carouselPos;
              const offsetPx = delta * (photoBoxDimensions.width + SWIPE_SEPARATOR_WIDTH);
              return (
                <div
                  key={slotIdx}
                  ref={(el) => {
                    if (el) {
                      carouselSlideRefs.current.set(slotIdx, el);
                    } else {
                      carouselSlideRefs.current.delete(slotIdx);
                    }
                  }}
                  style={{
                    width: `${photoBoxDimensions.width}px`,
                    height: `${photoBoxDimensions.height}px`,
                    transform: `translate3d(${offsetPx}px, 0, 0)`,
                    willChange: 'transform',
                    backfaceVisibility: 'hidden',
                    contain: 'layout style paint',
                  }}
                  className="absolute inset-0 select-none pointer-events-none"
                >
                  <img
                    src={slotPhoto.url}
                    alt={slotPhoto.label || 'Photo'}
                    loading="eager"
                    decoding={slotIdx === anchorSlot ? 'sync' : 'async'}
                    fetchPriority={Math.abs(slotIdx - anchorSlot) <= 1 ? 'high' : 'auto'}
                    draggable={false}
                    className="h-full w-full object-cover select-none pointer-events-none"
                  />
                  {/* 7mm wide separator between featured photos */}
                  <div
                    style={{
                      width: `${SWIPE_SEPARATOR_WIDTH}px`,
                      right: `-${SWIPE_SEPARATOR_WIDTH}px`,
                    }}
                    className={`absolute top-0 bottom-0 pointer-events-none transition-colors duration-200 ${
                      isFullscreen ? 'bg-black' : 'bg-white'
                    }`}
                  />
                </div>
              );
            })}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center gap-3 px-6 text-center text-neutral-400">
            <ImageIcon className="h-12 w-12 stroke-[1.4]" />
            <div>
              <p className="text-base font-semibold text-neutral-700">
                No Photos in {activeFolder?.name || 'Folder'}
              </p>
              <p className="mt-1 text-xs text-neutral-400">
                Open Setting to upload images to this folder.
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenSetting}
              className="mt-1 rounded-full bg-neutral-100 px-4 py-2 text-xs font-semibold text-neutral-800 hover:bg-neutral-200"
            >
              Open Setting
            </button>
          </div>
        )}

        {/* Info Popover Sheet */}
        {featuresReady && showInfoSheet && activePhoto && (
          <div className="absolute bottom-3 left-4 right-4 z-30 mx-auto max-w-sm rounded-2xl bg-white/95 backdrop-blur-xl p-4 shadow-[0_10px_30px_rgba(0,0,0,0.14)] ring-1 ring-black/[0.08]">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-neutral-400">
                  {activeFolder?.name}
                </p>
                <p className="mt-0.5 text-[15px] font-semibold text-neutral-900">
                  {activePhoto.dateText} · {activePhoto.timeText}
                </p>
                {activePhoto.label && (
                  <p className="mt-0.5 text-xs text-neutral-500">
                    {activePhoto.label}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setShowInfoSheet(false)}
                aria-label="Close info"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-neutral-100 text-neutral-500"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </main>

      {/* Bottom Thumbnail Scrubber Reel */}
      <div
        ref={reelContainerRef}
        onPointerDown={handleReelPointerDown}
        onPointerMove={handleReelPointerMove}
        onPointerUp={handleReelPointerUp}
        onPointerCancel={handleReelPointerUp}
        onWheel={handleReelWheel}
        aria-label="Photos thumbnail scrubber"
        className={`relative h-[40px] w-full shrink-0 overflow-x-clip overflow-y-visible touch-none transition-[opacity,transform,background-color] duration-200 ease-out ${
          featuresReady ? 'cursor-grab active:cursor-grabbing' : 'pointer-events-none'
        } ${
          isFullscreen
            ? 'bg-black opacity-0 pointer-events-none'
            : featuresReady
              ? 'bg-white opacity-100'
              : 'bg-white opacity-0'
        } ${
          folderTransition === 'out'
            ? 'opacity-0 translate-y-1.5'
            : 'translate-y-0'
        }`}
      >
        {featuresReady && visibleThumbSlots.map((slotIdx) => {
          const item = getPhotoAtSlot(slotIdx);
          if (!item) return null;

          const delta = slotIdx - scrollPosRef.current;
          const isCenterSlot = slotIdx === anchorSlot;

          // Match iOS scrubber spacing: centered thumbnail stands slightly separated with horizontal whitespace
          let extraGapPx = 0;
          if (Math.abs(delta) >= 0.01) {
            const sign = delta > 0 ? 1 : -1;
            const factor = Math.min(1, Math.abs(delta));
            extraGapPx = sign * ACTIVE_SIDE_MARGIN * factor;
          }

          const translateX = delta * THUMB_STEP + extraGapPx;

          return (
            <div
              key={slotIdx}
              ref={(el) => {
                if (el) {
                  thumbItemRefs.current.set(slotIdx, el);
                } else {
                  thumbItemRefs.current.delete(slotIdx);
                }
              }}
              style={{
                width: `${THUMB_WIDTH}px`,
                height: `${THUMB_HEIGHT}px`,
                left: '50%',
                top: 'calc(44% + 3.8px)',
                transform: `translate3d(calc(-50% + ${translateX}px), -50%, 0)`,
                willChange: 'transform',
                backfaceVisibility: 'hidden',
              }}
              className={`pointer-events-none absolute overflow-hidden rounded-[4.5px] bg-neutral-100 ${
                isCenterSlot ? 'ring-1 ring-black/15 shadow-xs z-10' : 'opacity-95'
              }`}
            >
              <img
                src={item.url}
                alt=""
                loading="eager"
                decoding="async"
                draggable={false}
                className="h-full w-full object-cover"
              />
            </div>
          );
        })}

        {featuresReady && isForcedArmed && (
          <svg
            aria-hidden="true"
            viewBox="0 0 10 7"
            className="pointer-events-none absolute left-1/2 -translate-x-1/2 z-20 w-[8px] h-[6px] text-neutral-500 fill-current"
            style={{
              top: 'calc(44% + 3.8px + 16px)',
            }}
          >
            <polygon points="5,0 10,7 0,7" />
          </svg>
        )}
      </div>

      {/* Bottom Toolbar: Bigger Pillboxes & Icons (deferred until Stage 3 features are ready) */}
      <footer
        aria-hidden={!featuresReady}
        className={`relative z-30 flex items-center justify-between px-5 pt-2 shrink-0 transition-[opacity,background-color] duration-200 ${
          isFullscreen
            ? 'bg-black opacity-0 pointer-events-none'
            : featuresReady
              ? 'bg-white opacity-100'
              : 'bg-white opacity-0 pointer-events-none'
        }`}
        style={{paddingBottom: 'max(env(safe-area-inset-bottom), 14px)'}}
      >
        {/* Bottom Left: Share */}
        <button
          type="button"
          disabled={!featuresReady}
          onClick={handleShare}
          aria-label="Share photo"
          className={`flex h-[50px] w-[50px] items-center justify-center rounded-full ${GLASS_CONTROL_CLASS} text-neutral-900 active:scale-95 transition-transform`}
        >
          <Share className="h-[26px] w-[26px] stroke-[2.1]" />
        </button>

        {/* Bottom Center Pill: Heart, Info, Setting Sliders */}
        <div className={`flex h-[50px] items-center gap-7 rounded-full ${GLASS_CONTROL_CLASS} px-6`}>
          <button
            type="button"
            disabled={!featuresReady}
            onClick={handleToggleForcedArm}
            aria-label="Favorite photo"
            className="flex h-[42px] w-[42px] items-center justify-center text-neutral-900 active:scale-90 transition-transform"
          >
            <Heart className="h-[27px] w-[27px] stroke-[2.1]" />
          </button>

          <button
            type="button"
            disabled={!featuresReady}
            onClick={() => setShowInfoSheet((v) => !v)}
            aria-label="Photo info"
            className={`flex h-[42px] w-[42px] items-center justify-center active:scale-90 transition-transform ${
              showInfoSheet ? 'text-blue-600' : 'text-neutral-900'
            }`}
          >
            <Info className="h-[27px] w-[27px] stroke-[2.1]" />
          </button>

          {/* Setting button (2nd from bottom right) */}
          <button
            type="button"
            disabled={!featuresReady}
            onClick={onOpenSetting}
            aria-label="Photo settings"
            className="flex h-[42px] w-[42px] items-center justify-center text-neutral-900 active:scale-90 transition-transform"
          >
            <SlidersHorizontal className="h-[27px] w-[27px] stroke-[2.1]" />
          </button>
        </div>

        {/* Bottom Right: Delete */}
        <button
          type="button"
          onClick={handleDeleteCurrent}
          disabled={!featuresReady || !activePhoto}
          aria-label="Delete current photo"
          className={`flex h-[50px] w-[50px] items-center justify-center rounded-full ${GLASS_CONTROL_CLASS} text-neutral-900 disabled:opacity-40 active:scale-95 transition-transform`}
        >
          <Trash2 className="h-[26px] w-[26px] stroke-[2.1]" />
        </button>
      </footer>
    </div>
  );
};
