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
import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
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
const OPAQUE_HEADER_CONTROL_CLASS =
  'bg-white border border-neutral-300/80 shadow-[0_2px_8px_rgba(0,0,0,0.06),0_1px_2px_rgba(0,0,0,0.04)]';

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

  const photos = activeFolder?.photos ?? [];
  const forcedPhoto = activeFolder?.forcedPhoto ?? null;

  const [showFolderMenu, setShowFolderMenu] = useState(false);
  const [showInfoSheet, setShowInfoSheet] = useState(false);
  const [isForcedArmed, setIsForcedArmed] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [folderTransition, setFolderTransition] = useState<'idle' | 'out' | 'in'>('idle');
  const [isPhotoSwipeActive, setIsPhotoSwipeActive] = useState(false);
  const lastFullscreenToggleRef = useRef<number>(0);
  const rootTapRef = useRef<{pointerId: number; x: number; y: number} | null>(null);

  // Continuous virtual slot position & injected forced slots
  const [renderPos, setRenderPos] = useState<number>(0);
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

  // Reset reel cleanly when folder changes
  useEffect(() => {
    scrollPosRef.current = 0;
    velocityRef.current = 0;
    snapTargetRef.current = null;
    forcedTargetSlotRef.current = null;
    lastHapticSlotRef.current = 0;
    forcedArmedRef.current = false;
    setIsForcedArmed(false);
    setIsPhotoSwipeActive(false);
    setInjectedSlots({});
    setRenderPos(0);
    setShowInfoSheet(false);
    setIsFullscreen(false);
  }, [activeFolder?.id]);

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

  // Momentum physics loop
  const ensureAnimationLoop = useCallback(() => {
    if (rafRef.current !== null) return;

    const tick = () => {
      if (isDraggingRef.current || isPhotoDraggingRef.current) {
        rafRef.current = null;
        return;
      }

      let pos = scrollPosRef.current;
      let vel = velocityRef.current;
      const snapTarget = snapTargetRef.current;

      if (snapTarget !== null) {
        const diff = snapTarget - pos;
        if (Math.abs(diff) < 0.008) {
          pos = snapTarget;
          velocityRef.current = 0;
          snapTargetRef.current = null;
          scrollPosRef.current = pos;
          setRenderPos(pos);
          setIsPhotoSwipeActive(false);
          rafRef.current = null;
          return;
        }
        pos += diff * 0.24;
      } else {
        pos += vel;
        vel *= 0.962; // Lower friction so scroll coasts noticeably longer and feels random/fair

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

      scrollPosRef.current = pos;
      setRenderPos(pos);
      rafRef.current = window.requestAnimationFrame(tick);
    };

    rafRef.current = window.requestAnimationFrame(tick);
  }, [injectForcedAtSlot, triggerHaptic]);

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

  const currentSlot = Math.round(renderPos);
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

  // Direct left/right swipe on the photo itself
  const handlePhotoPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!activePhoto || !e.isPrimary) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    isPhotoDraggingRef.current = true;
    velocityRef.current = 0;
    snapTargetRef.current = null;
    forcedTargetSlotRef.current = null;
    photoStartXRef.current = e.clientX;
    photoStartYRef.current = e.clientY;
    photoStartTimeRef.current = performance.now();
    photoStartSlotRef.current = Math.round(scrollPosRef.current);
    photoMovedRef.current = false;
  };

  const handlePhotoPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isPhotoDraggingRef.current || !e.isPrimary) return;
    const dx = e.clientX - photoStartXRef.current;
    const dy = e.clientY - photoStartYRef.current;

    if (!photoMovedRef.current && (Math.abs(dx) > 8 || Math.abs(dy) > 8)) {
      photoMovedRef.current = true;
      setIsPhotoSwipeActive(true);
      hasScrolledInGestureRef.current = true;
    }

    if (photoMovedRef.current) {
      const frameWidth = Math.max(220, photoBoxDimensions.width);
      const stride = frameWidth + SWIPE_SEPARATOR_WIDTH;
      const clampedDelta = Math.max(-1.1, Math.min(1.1, -dx / stride));
      const nextPos = photoStartSlotRef.current + clampedDelta;
      scrollPosRef.current = nextPos;
      setRenderPos(nextPos);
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
      if (activePhoto) {
        toggleFullscreenSafe();
      }
      return;
    }

    const dx = e.clientX - photoStartXRef.current;
    const elapsed = Math.max(12, performance.now() - photoStartTimeRef.current);
    const vx = dx / elapsed;

    let slotDelta = 0;
    if (dx < -32 || vx < -0.25) {
      slotDelta = 1;
    } else if (dx > 32 || vx > 0.25) {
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

    setIsPhotoSwipeActive(true);
    snapTargetRef.current = targetSlot;
    ensureAnimationLoop();
  };

  // Pointer handlers for thumbnail reel scrubbing
  const handleReelPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (photos.length === 0 && !forcedPhoto) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    isDraggingRef.current = true;
    setIsPhotoSwipeActive(false);
    snapTargetRef.current = null;
    forcedTargetSlotRef.current = null;
    velocityRef.current = 0;
    dragStartXRef.current = e.clientX;
    dragStartPosRef.current = scrollPosRef.current;
    dragDistanceRef.current = 0;
    hasScrolledInGestureRef.current = false;
    samplesRef.current = [{x: e.clientX, t: performance.now()}];
  };

  const handleReelPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingRef.current) return;
    const dx = e.clientX - dragStartXRef.current;
    dragDistanceRef.current = Math.max(dragDistanceRef.current, Math.abs(dx));
    if (dragDistanceRef.current > 4) {
      hasScrolledInGestureRef.current = true;
    }

    const nextPos = dragStartPosRef.current - dx / THUMB_STEP;
    scrollPosRef.current = nextPos;
    setRenderPos(nextPos);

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
    const rawDelta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    if (Math.abs(rawDelta) < 0.5) return;
    setIsPhotoSwipeActive(false);
    hasScrolledInGestureRef.current = true;
    snapTargetRef.current = null;
    forcedTargetSlotRef.current = null;
    const stepDelta = rawDelta / (THUMB_STEP * 1.6);
    const nextPos = scrollPosRef.current + stepDelta;
    scrollPosRef.current = nextPos;
    setRenderPos(nextPos);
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
    const base = Math.round(renderPos);
    const slots: number[] = [];
    for (let i = base - 10; i <= base + 10; i++) {
      slots.push(i);
    }
    return slots;
  }, [renderPos, photos.length, isCurrentInjected]);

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

  const swipeAnchor = Math.round(renderPos);
  const carouselSlots = useMemo(
    () => [
      swipeAnchor - 2,
      swipeAnchor - 1,
      swipeAnchor,
      swipeAnchor + 1,
      swipeAnchor + 2,
    ],
    [swipeAnchor],
  );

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
      {/* Fixed full-width opaque top header bar (no backdrop-filter, no extra top offset) */}
      <header
        className={`fixed top-0 left-0 right-0 z-30 w-full box-border px-4 transition-colors duration-200 ${
          isFullscreen ? 'bg-black pointer-events-none' : 'bg-white'
        }`}
        style={{paddingTop: 'env(safe-area-inset-top, 0px)'}}
      >
        <div
          className={`flex h-[60px] items-center justify-between transition-opacity duration-200 ${
            isFullscreen ? 'opacity-0 pointer-events-none' : 'opacity-100'
          }`}
        >
          <button
            type="button"
            onClick={onBackToHome}
            aria-label="Back to Home Screen"
            className={`flex h-[44px] w-[44px] items-center justify-center rounded-full ${OPAQUE_HEADER_CONTROL_CLASS} text-neutral-900 active:scale-95 transition-transform`}
          >
            <ChevronLeft className="h-6 w-6 stroke-[2.1] -ml-0.5" />
          </button>

          {/* Center Date / Time Pill inside the opaque bar */}
          <div
            className={`flex flex-col items-center justify-center rounded-full ${OPAQUE_HEADER_CONTROL_CLASS} px-5 py-1.5 leading-tight min-w-[144px] transition-all duration-200 ease-out ${
              folderTransition === 'out'
                ? 'opacity-0 scale-95'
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

          {/* Right ... Folder Menu Trigger */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowFolderMenu((v) => !v)}
              aria-label="Choose photo folder"
              aria-expanded={showFolderMenu}
              className={`flex h-[44px] w-[44px] items-center justify-center rounded-full ${OPAQUE_HEADER_CONTROL_CLASS} text-neutral-900 active:scale-95 transition-transform`}
            >
              <MoreHorizontal className="h-5 w-5 stroke-[2.2]" />
            </button>

            {showFolderMenu && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setShowFolderMenu(false)}
                />
                <div className="absolute right-0 top-[52px] z-50 w-56 overflow-hidden rounded-2xl bg-white shadow-[0_12px_36px_rgba(0,0,0,0.16)] ring-1 ring-black/[0.08] py-1.5">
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
                            {folder.photos.length}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Offset content below fixed opaque top bar */}
      <div
        aria-hidden="true"
        className="shrink-0 w-full"
        style={{height: 'calc(env(safe-area-inset-top, 0px) + 60px)'}}
      />

      {/* Main Center Photo Area (1000x1500 ratio, moved down to leave ~1mm gap above thumbnails) */}
      <main
        ref={mainViewportRef}
        onPointerDown={handlePhotoPointerDown}
        onPointerMove={handlePhotoPointerMove}
        onPointerUp={handlePhotoPointerUp}
        onPointerCancel={handlePhotoPointerCancel}
        className={`relative flex-1 min-h-0 w-full flex items-end justify-center pt-2 pb-[2px] overflow-hidden touch-pan-y transition-all duration-200 ease-out ${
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
            }}
            className={`relative overflow-hidden transition-[width,height,background-color] duration-250 ease-out ${
              isFullscreen ? 'bg-black' : 'bg-white'
            }`}
          >
            {isPhotoSwipeActive ? (
              carouselSlots.map((slotIdx) => {
                const slotPhoto = getPhotoAtSlot(slotIdx);
                if (!slotPhoto) return null;
                const delta = slotIdx - renderPos;
                const offsetPx = delta * (photoBoxDimensions.width + SWIPE_SEPARATOR_WIDTH);
                return (
                  <div
                    key={slotIdx}
                    style={{
                      width: `${photoBoxDimensions.width}px`,
                      height: `${photoBoxDimensions.height}px`,
                      transform: `translate3d(${offsetPx}px, 0, 0)`,
                    }}
                    className="absolute inset-0 select-none pointer-events-none"
                  >
                    <img
                      src={slotPhoto.url}
                      alt={slotPhoto.label || 'Photo'}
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
              })
            ) : (
              <img
                src={activePhoto.url}
                alt={activePhoto.label || 'Selected photo'}
                draggable={false}
                className="h-full w-full object-cover select-none pointer-events-none"
              />
            )}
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
        {showInfoSheet && activePhoto && (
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
        className={`relative h-[40px] w-full shrink-0 overflow-x-clip overflow-y-visible touch-none cursor-grab active:cursor-grabbing transition-all duration-200 ease-out ${
          isFullscreen
            ? 'bg-black opacity-0 pointer-events-none'
            : 'bg-white opacity-100'
        } ${
          folderTransition === 'out'
            ? 'opacity-0 translate-y-1.5'
            : 'translate-y-0'
        }`}
      >
        {visibleThumbSlots.map((slotIdx) => {
          const item = getPhotoAtSlot(slotIdx);
          if (!item) return null;

          const delta = slotIdx - renderPos;
          const isCenterSlot = Math.abs(delta) < 0.5;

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
              style={{
                width: `${THUMB_WIDTH}px`,
                height: `${THUMB_HEIGHT}px`,
                left: '50%',
                top: 'calc(44% + 3.8px)',
                transform: `translate3d(calc(-50% + ${translateX}px), -50%, 0)`,
              }}
              className={`pointer-events-none absolute overflow-hidden rounded-[4.5px] bg-neutral-100 transition-shadow duration-100 ${
                isCenterSlot ? 'ring-1 ring-black/15 shadow-xs z-10' : 'opacity-95'
              }`}
            >
              <img
                src={item.url}
                alt=""
                draggable={false}
                className="h-full w-full object-cover"
              />
            </div>
          );
        })}

        {isForcedArmed && (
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

      {/* Bottom Toolbar: Bigger Pillboxes & Icons */}
      <footer
        className={`relative z-30 flex items-center justify-between px-5 pt-2 shrink-0 transition-all duration-200 ${
          isFullscreen
            ? 'bg-black opacity-0 pointer-events-none'
            : 'bg-white opacity-100'
        }`}
        style={{paddingBottom: 'max(env(safe-area-inset-bottom), 14px)'}}
      >
        {/* Bottom Left: Share */}
        <button
          type="button"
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
            onClick={handleToggleForcedArm}
            aria-label="Favorite photo"
            className="flex h-[42px] w-[42px] items-center justify-center text-neutral-900 active:scale-90 transition-transform"
          >
            <Heart className="h-[27px] w-[27px] stroke-[2.1]" />
          </button>

          <button
            type="button"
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
          disabled={!activePhoto}
          aria-label="Delete current photo"
          className={`flex h-[50px] w-[50px] items-center justify-center rounded-full ${GLASS_CONTROL_CLASS} text-neutral-900 disabled:opacity-40 active:scale-95 transition-transform`}
        >
          <Trash2 className="h-[26px] w-[26px] stroke-[2.1]" />
        </button>
      </footer>
    </div>
  );
};
