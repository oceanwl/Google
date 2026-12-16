import {
  ChevronLeft,
  Heart,
  Image as ImageIcon,
  Info,
  MoreHorizontal,
  Share,
  SlidersHorizontal,
  Trash2,
  Check,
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
}

const THUMB_WIDTH = 18;
const THUMB_HEIGHT = 30;
const THUMB_GAP = 2;
const THUMB_STEP = THUMB_WIDTH + THUMB_GAP;
const ACTIVE_SIDE_MARGIN = 7;

const GLASS_CONTROL_CLASS =
  'bg-white/92 backdrop-blur-xl border border-neutral-300/80 shadow-[0_3px_12px_rgba(0,0,0,0.07),0_1px_3px_rgba(0,0,0,0.04),inset_0_1px_0_rgba(255,255,255,0.95)]';

export const PhotosView: React.FC<PhotosViewProps> = ({
  folders,
  activeFolderId,
  onSelectFolder,
  onDeletePhoto,
  onBackToHome,
  onOpenSetting,
  isExiting = false,
  skipEnterAnimation = false,
}) => {
  const activeFolder = useMemo(
    () => folders.find((f) => f.id === activeFolderId) ?? folders[0],
    [folders, activeFolderId],
  );

  const photos = activeFolder?.photos ?? [];
  const forcedPhoto = activeFolder?.forcedPhoto ?? null;

  const [showFolderMenu, setShowFolderMenu] = useState(false);
  const [showInfoSheet, setShowInfoSheet] = useState(false);
  const [likedIds, setLikedIds] = useState<Record<string, boolean>>({});
  const [folderTransition, setFolderTransition] = useState<'idle' | 'out' | 'in'>('idle');

  // Continuous virtual slot position & injected forced slots
  const [renderPos, setRenderPos] = useState<number>(0);
  const [injectedSlots, setInjectedSlots] = useState<Record<number, PhotoItem>>({});
  const scrollPosRef = useRef<number>(0);
  const velocityRef = useRef<number>(0);
  const snapTargetRef = useRef<number | null>(null);
  const isDraggingRef = useRef<boolean>(false);
  const lastHapticSlotRef = useRef<number>(0);
  const forcedArmedRef = useRef<boolean>(false);
  const hasScrolledInGestureRef = useRef<boolean>(false);

  const dragStartXRef = useRef<number>(0);
  const dragStartPosRef = useRef<number>(0);
  const dragDistanceRef = useRef<number>(0);
  const samplesRef = useRef<{x: number; t: number}[]>([]);
  const rafRef = useRef<number | null>(null);
  const wheelEndTimerRef = useRef<number | null>(null);
  const switchTimerOutRef = useRef<number | null>(null);
  const switchTimerInRef = useRef<number | null>(null);

  const forcedPhotoRef = useRef<PhotoItem | null>(forcedPhoto);
  forcedPhotoRef.current = forcedPhoto;
  const photosLenRef = useRef<number>(photos.length);
  photosLenRef.current = photos.length;

  // Reset reel cleanly when folder changes
  useEffect(() => {
    scrollPosRef.current = 0;
    velocityRef.current = 0;
    snapTargetRef.current = null;
    lastHapticSlotRef.current = 0;
    forcedArmedRef.current = false;
    setInjectedSlots({});
    setRenderPos(0);
    setShowInfoSheet(false);
  }, [activeFolder?.id]);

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
      if (isDraggingRef.current) {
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
          rafRef.current = null;
          return;
        }
        pos += diff * 0.22;
      } else {
        pos += vel;
        vel *= 0.935;

        // Check Volume Down forced-photo insertion right before scrolling stops
        if (
          forcedArmedRef.current &&
          forcedPhotoRef.current &&
          hasScrolledInGestureRef.current &&
          Math.abs(vel) < 0.2
        ) {
          const dir = vel >= 0 ? 1 : -1;
          const landingSlot =
            Math.abs(vel) < 0.035 ? Math.round(pos) : Math.round(pos) + dir;
          injectForcedAtSlot(landingSlot);
          forcedArmedRef.current = false;
          hasScrolledInGestureRef.current = false;
          vel = 0;
          snapTargetRef.current = landingSlot;
        } else if (Math.abs(vel) < 0.03) {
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

  // Volume Down listener: arm the next scroll (or active scroll) to land on forced image
  useEffect(() => {
    const armForcedPhoto = () => {
      if (!forcedPhotoRef.current) return;
      forcedArmedRef.current = true;
      // If a scroll is already actively decelerating right now, insert right before it stops
      if (
        !isDraggingRef.current &&
        hasScrolledInGestureRef.current &&
        Math.abs(velocityRef.current) > 0.01 &&
        Math.abs(velocityRef.current) < 0.22
      ) {
        const dir = velocityRef.current >= 0 ? 1 : -1;
        const landingSlot = Math.round(scrollPosRef.current) + dir;
        injectForcedAtSlot(landingSlot);
        forcedArmedRef.current = false;
        hasScrolledInGestureRef.current = false;
        velocityRef.current = 0;
        snapTargetRef.current = landingSlot;
        ensureAnimationLoop();
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === 'AudioVolumeDown' ||
        e.key === 'VolumeDown' ||
        e.code === 'AudioVolumeDown'
      ) {
        armForcedPhoto();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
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

  // Pointer handlers for thumbnail reel scrubbing
  const handleReelPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (photos.length === 0 && !forcedPhoto) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    isDraggingRef.current = true;
    snapTargetRef.current = null;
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
    const recent = samplesRef.current.filter((s) => now - s.t <= 110);
    let vel = 0;
    if (recent.length >= 2) {
      const first = recent[0];
      const last = recent[recent.length - 1];
      const dt = Math.max(8, last.t - first.t);
      const pxPerMs = (last.x - first.x) / dt;
      // Convert to thumbnails per 16ms frame
      vel = (-pxPerMs * 16) / THUMB_STEP;
      vel = Math.max(-2.6, Math.min(2.6, vel));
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
      // Slow drag release while Volume Down was armed: insert right before stopping
      const landingSlot = Math.round(scrollPosRef.current);
      injectForcedAtSlot(landingSlot);
      forcedArmedRef.current = false;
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
    hasScrolledInGestureRef.current = true;
    snapTargetRef.current = null;
    const stepDelta = rawDelta / (THUMB_STEP * 1.6);
    const nextPos = scrollPosRef.current + stepDelta;
    scrollPosRef.current = nextPos;
    setRenderPos(nextPos);
    velocityRef.current = Math.max(-1.8, Math.min(1.8, stepDelta * 0.45));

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
    for (let i = base - 14; i <= base + 14; i++) {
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

  const isLiked = activePhoto ? Boolean(likedIds[activePhoto.id]) : false;

  return (
    <div
      className={`fixed inset-0 z-30 flex flex-col bg-white text-neutral-900 select-none ${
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
      {/* Top Bar matching iOS Photos */}
      <header
        className="relative z-30 flex items-center justify-between px-4 pb-1.5 shrink-0"
        style={{paddingTop: 'max(env(safe-area-inset-top), 8px)'}}
      >
        <button
          type="button"
          onClick={onBackToHome}
          aria-label="Back to Home Screen"
          className={`flex h-[44px] w-[44px] items-center justify-center rounded-full ${GLASS_CONTROL_CLASS} text-neutral-900 active:scale-95 transition-transform`}
        >
          <ChevronLeft className="h-6 w-6 stroke-[2.1] -ml-0.5" />
        </button>

        {/* Center Date / Time Pill */}
        <div
          className={`flex flex-col items-center justify-center rounded-full ${GLASS_CONTROL_CLASS} px-5 py-1.5 leading-tight min-w-[144px] transition-all duration-200 ease-out ${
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
            className={`flex h-[44px] w-[44px] items-center justify-center rounded-full ${GLASS_CONTROL_CLASS} text-neutral-900 active:scale-95 transition-transform`}
          >
            <MoreHorizontal className="h-5 w-5 stroke-[2.2]" />
          </button>

          {showFolderMenu && (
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
                        className="flex min-h-[44px] w-full items-center justify-between px-3.5 py-2 text-left text-[15px] text-neutral-900 hover:bg-neutral-100/80 active:bg-neutral-100"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="truncate font-medium">
                            {folder.name || 'Untitled'}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0 pl-2">
                          <span className="text-xs text-neutral-400 tabular-nums">
                            {folder.photos.length}
                          </span>
                          {isSelected && (
                            <Check className="h-4 w-4 text-blue-600 stroke-[2.5]" />
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </div>
      </header>

      {/* Main Center Photo Area */}
      <main
        className={`relative flex-1 min-h-0 w-full flex items-center justify-center bg-white overflow-hidden transition-all duration-200 ease-out ${
          folderTransition === 'out'
            ? 'opacity-0 scale-[0.97]'
            : 'opacity-100 scale-100'
        }`}
      >
        {activePhoto ? (
          <img
            src={activePhoto.url}
            alt={activePhoto.label || 'Selected photo'}
            draggable={false}
            className="h-full w-full max-w-[1000px] max-h-[1500px] object-cover select-none pointer-events-none"
          />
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
        className={`relative h-[36px] w-full shrink-0 overflow-hidden bg-white touch-none cursor-grab active:cursor-grabbing transition-all duration-200 ease-out ${
          folderTransition === 'out'
            ? 'opacity-0 translate-y-1.5'
            : 'opacity-100 translate-y-0'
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
                top: '50%',
                transform: `translate3d(calc(-50% + ${translateX}px), -50%, 0)`,
              }}
              className={`pointer-events-none absolute overflow-hidden rounded-[2px] bg-neutral-100 transition-shadow duration-100 ${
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
      </div>

      {/* Bottom Toolbar: Share | (Heart, Info, Settings Sliders) | Delete */}
      <footer
        className="relative z-30 flex items-center justify-between px-5 pt-1.5 shrink-0 bg-white"
        style={{paddingBottom: 'max(env(safe-area-inset-bottom), 10px)'}}
      >
        {/* Bottom Left: Share */}
        <button
          type="button"
          onClick={handleShare}
          aria-label="Share photo"
          className={`flex h-[44px] w-[44px] items-center justify-center rounded-full ${GLASS_CONTROL_CLASS} text-neutral-900 active:scale-95 transition-transform`}
        >
          <Share className="h-[23px] w-[23px] stroke-[2.1]" />
        </button>

        {/* Bottom Center Pill: Heart, Info, Setting Sliders */}
        <div className={`flex h-[44px] items-center gap-5 rounded-full ${GLASS_CONTROL_CLASS} px-4.5`}>
          <button
            type="button"
            onClick={() => {
              if (!activePhoto) return;
              setLikedIds((prev) => ({
                ...prev,
                [activePhoto.id]: !prev[activePhoto.id],
              }));
            }}
            aria-label="Favorite photo"
            className="flex h-[38px] w-[38px] items-center justify-center text-neutral-900 active:scale-90 transition-transform"
          >
            <Heart
              className={`h-[24px] w-[24px] stroke-[2.1] ${
                isLiked ? 'fill-red-500 text-red-500' : ''
              }`}
            />
          </button>

          <button
            type="button"
            onClick={() => setShowInfoSheet((v) => !v)}
            aria-label="Photo info"
            className={`flex h-[38px] w-[38px] items-center justify-center active:scale-90 transition-transform ${
              showInfoSheet ? 'text-blue-600' : 'text-neutral-900'
            }`}
          >
            <Info className="h-[24px] w-[24px] stroke-[2.1]" />
          </button>

          {/* Setting button (2nd from bottom right) */}
          <button
            type="button"
            onClick={onOpenSetting}
            aria-label="Photo settings"
            className="flex h-[38px] w-[38px] items-center justify-center text-neutral-900 active:scale-90 transition-transform"
          >
            <SlidersHorizontal className="h-[24px] w-[24px] stroke-[2.1]" />
          </button>
        </div>

        {/* Bottom Right: Delete */}
        <button
          type="button"
          onClick={handleDeleteCurrent}
          disabled={!activePhoto}
          aria-label="Delete current photo"
          className={`flex h-[44px] w-[44px] items-center justify-center rounded-full ${GLASS_CONTROL_CLASS} text-neutral-900 disabled:opacity-40 active:scale-95 transition-transform`}
        >
          <Trash2 className="h-[23px] w-[23px] stroke-[2.1]" />
        </button>
      </footer>
    </div>
  );
};
