import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  DEFAULT_APP_LIBRARY_SCREENSHOT_PATH,
  DEFAULT_SCREENSHOT_PATH,
  DEFAULT_WIDGET_SCREENSHOT_PATH,
} from '../data/defaultNotes';
import {HOME_HOTSPOTS, type HomeHotspot} from '../data/hotspots';
import type {HotspotCalibration} from '../types';
import {CalendarIconOverlay} from './CalendarIconOverlay';
import {ClockWidgetOverlay} from './ClockWidgetOverlay';

interface HomeScreenProps {
  screenshotUrl: string;
  widgetScreenshotUrl?: string;
  appLibraryScreenshotUrl?: string;
  calibration: HotspotCalibration;
  hotspots?: HomeHotspot[];
  recordedPasscode?: string;
  acClearsLockBadges?: boolean;
  onClearLockScreenBadges?: () => void;
  onEnterAdmin: () => void;
  onEnterUser: (secretNumber: number | null) => void;
  onEnterCalculator: (secretNumber: number | null) => void;
  onEnterLockScreen: (secretNumber: number | null) => void;
  onEnterSearch: (secretNumber: number | null) => void;
  onEnterPhotos: (secretNumber: number | null) => void;
  isBackground?: boolean;
  isFadingOut?: boolean;
}

export function applyCalibration(
  hotspot: HomeHotspot,
  calibration: HotspotCalibration,
) {
  const indiv = calibration.individual?.[hotspot.id];
  const indOffsetX = indiv?.offsetX ?? 0;
  const indOffsetY = indiv?.offsetY ?? 0;
  const indScaleX = indiv?.scaleX ?? 1;
  const indScaleY = indiv?.scaleY ?? 1;
  const isBadge =
    hotspot.action.type === 'badge-first-2' ||
    hotspot.action.type === 'badge-last-2' ||
    hotspot.action.type === 'badge-static';
  const isOverlayOnly = isBadge || hotspot.action.type === 'calendar';
  const padding = isOverlayOnly ? 0 : (calibration.hitboxPadding ?? 0);

  // Base center with individual offset applied first
  const cx = hotspot.leftPct + hotspot.widthPct / 2 + indOffsetX;
  const cy = hotspot.topPct + hotspot.heightPct / 2 + indOffsetY;

  // Global scale and global offset relative to screen center (50%, 50%)
  const scaledCx = 50 + (cx - 50) * calibration.scaleX + calibration.offsetX;
  const scaledCy = 50 + (cy - 50) * calibration.scaleY + calibration.offsetY;

  // Dimensions taking into account individual scaling, hitbox padding, and global scale
  const minSize = isBadge ? 1.5 : 4;
  const w = Math.max((hotspot.widthPct * indScaleX + padding) * calibration.scaleX, minSize);
  const h = Math.max((hotspot.heightPct * indScaleY + padding) * calibration.scaleY, minSize);

  return {
    left: `${scaledCx - w / 2}%`,
    top: `${scaledCy - h / 2}%`,
    width: `${w}%`,
    height: `${h}%`,
  };
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  screenshotUrl,
  widgetScreenshotUrl = DEFAULT_WIDGET_SCREENSHOT_PATH,
  appLibraryScreenshotUrl = DEFAULT_APP_LIBRARY_SCREENSHOT_PATH,
  calibration,
  hotspots = HOME_HOTSPOTS,
  recordedPasscode = '',
  acClearsLockBadges = true,
  onClearLockScreenBadges,
  onEnterAdmin,
  onEnterUser,
  onEnterCalculator,
  onEnterLockScreen,
  onEnterSearch,
  onEnterPhotos,
  isBackground = false,
  isFadingOut = false,
}) => {
  const [digitBuffer, setDigitBuffer] = useState<string>('');
  const [imgSrc, setImgSrc] = useState<string>(screenshotUrl);
  const [imgFailed, setImgFailed] = useState<boolean>(false);
  const [widgetSrc, setWidgetSrc] = useState<string>(widgetScreenshotUrl);
  const [widgetFailed, setWidgetFailed] = useState<boolean>(false);
  const [appLibSrc, setAppLibSrc] = useState<string>(appLibraryScreenshotUrl);
  const [appLibFailed, setAppLibFailed] = useState<boolean>(false);
  const [activePage, setActivePage] = useState<-1 | 0 | 1>(0);
  const activePageRef = useRef<-1 | 0 | 1>(0);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const widgetPanelRef = useRef<HTMLDivElement | null>(null);
  const homePanelRef = useRef<HTMLDivElement | null>(null);
  const appLibPanelRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startTime: number;
    isHorizontal: boolean;
    captured: boolean;
    width: number;
    samples: {x: number; t: number}[];
  } | null>(null);
  const suppressNextClickRef = useRef<boolean>(false);
  const suppressClickTimerRef = useRef<number | null>(null);
  const qrTapRef = useRef<{count: number; lastTime: number}>({
    count: 0,
    lastTime: 0,
  });

  useEffect(() => {
    setImgSrc(screenshotUrl);
    setImgFailed(false);
  }, [screenshotUrl]);

  useEffect(() => {
    setWidgetSrc(widgetScreenshotUrl);
    setWidgetFailed(false);
  }, [widgetScreenshotUrl]);

  useEffect(() => {
    setAppLibSrc(appLibraryScreenshotUrl);
    setAppLibFailed(false);
  }, [appLibraryScreenshotUrl]);

  const applyPageTransforms = useCallback((offsetPx: number, animate: boolean) => {
    const widgetEl = widgetPanelRef.current;
    const homeEl = homePanelRef.current;
    const appLibEl = appLibPanelRef.current;
    const transition = animate
      ? 'transform 320ms cubic-bezier(0.22, 1, 0.36, 1)'
      : 'none';
    if (widgetEl) {
      widgetEl.style.transition = transition;
      widgetEl.style.transform = `translate3d(calc(-100% + ${offsetPx}px), 0, 0)`;
    }
    if (homeEl) {
      homeEl.style.transition = transition;
      homeEl.style.transform = `translate3d(${offsetPx}px, 0, 0)`;
    }
    if (appLibEl) {
      appLibEl.style.transition = transition;
      appLibEl.style.transform = `translate3d(calc(100% + ${offsetPx}px), 0, 0)`;
    }
  }, []);

  const snapToPage = useCallback(
    (page: -1 | 0 | 1, animate: boolean) => {
      activePageRef.current = page;
      setActivePage(page);
      const width = rootRef.current?.getBoundingClientRect().width || window.innerWidth;
      applyPageTransforms(-page * width, animate);
    },
    [applyPageTransforms],
  );

  // Return to Main Screen whenever leaving for another app or Settings
  useEffect(() => {
    if (isBackground && activePageRef.current !== 0) {
      snapToPage(0, false);
    }
  }, [isBackground, snapToPage]);

  // Keep pixel transforms synced when viewport width changes (e.g. rotation)
  useEffect(() => {
    const handleResize = () => {
      if (!dragStateRef.current) {
        snapToPage(activePageRef.current, false);
      }
    };
    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
      if (suppressClickTimerRef.current !== null) {
        window.clearTimeout(suppressClickTimerRef.current);
      }
    };
  }, [snapToPage]);

  const markSuppressClick = () => {
    suppressNextClickRef.current = true;
    if (suppressClickTimerRef.current !== null) {
      window.clearTimeout(suppressClickTimerRef.current);
    }
    suppressClickTimerRef.current = window.setTimeout(() => {
      suppressNextClickRef.current = false;
      suppressClickTimerRef.current = null;
    }, 350);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isBackground || isFadingOut || !e.isPrimary) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const width = rootRef.current?.getBoundingClientRect().width || window.innerWidth;
    const now = performance.now();
    dragStateRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startTime: now,
      isHorizontal: false,
      captured: false,
      width,
      samples: [{x: e.clientX, t: now}],
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== e.pointerId || !e.isPrimary) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;

    if (!drag.isHorizontal) {
      if (Math.abs(dx) < 10) return;
      if (Math.abs(dy) > Math.abs(dx) * 1.15) {
        dragStateRef.current = null;
        return;
      }
      drag.isHorizontal = true;
      qrTapRef.current = {count: 0, lastTime: 0};
      markSuppressClick();
      if (!drag.captured) {
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.captured = true;
        } catch {
          // Safe fallback if pointer capture fails
        }
      }
    }

    const baseOffset = -activePageRef.current * drag.width;
    let nextOffset = baseOffset + dx;

    // Gentle rubber-band resistance beyond outer edges (-1 Widget Page, +1 App Library)
    if (nextOffset > drag.width) {
      nextOffset = drag.width + (nextOffset - drag.width) * 0.2;
    } else if (nextOffset < -drag.width) {
      nextOffset = -drag.width + (nextOffset + drag.width) * 0.2;
    }

    applyPageTransforms(nextOffset, false);

    const now = performance.now();
    drag.samples.push({x: e.clientX, t: now});
    if (drag.samples.length > 8) {
      drag.samples = drag.samples.filter((s) => now - s.t <= 100);
    }
  };

  const finishPageDrag = (e: React.PointerEvent<HTMLDivElement>, cancelled: boolean) => {
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    dragStateRef.current = null;

    if (drag.captured) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore
      }
    }

    if (!drag.isHorizontal) return;
    markSuppressClick();

    if (cancelled) {
      snapToPage(activePageRef.current, true);
      return;
    }

    const dx = e.clientX - drag.startX;
    const now = performance.now();
    const recent = drag.samples.filter((s) => now - s.t <= 100);
    let vx = 0;
    if (recent.length >= 2) {
      const first = recent[0];
      const last = recent[recent.length - 1];
      const dt = Math.max(8, last.t - first.t);
      vx = (last.x - first.x) / dt;
    } else {
      const elapsed = Math.max(12, now - drag.startTime);
      vx = dx / elapsed;
    }

    const threshold = drag.width * 0.22;
    const cur = activePageRef.current;
    if (cur === 0) {
      if (dx > threshold || vx > 0.35) {
        snapToPage(-1, true);
      } else if (dx < -threshold || vx < -0.35) {
        snapToPage(1, true);
      } else {
        snapToPage(0, true);
      }
    } else if (cur === -1) {
      if (dx < -threshold || vx < -0.35) {
        snapToPage(0, true);
      } else {
        snapToPage(-1, true);
      }
    } else {
      if (dx > threshold || vx > 0.35) {
        snapToPage(0, true);
      } else {
        snapToPage(1, true);
      }
    }
  };

  const handleHotspotPress = (hotspot: HomeHotspot) => {
    if (suppressNextClickRef.current || activePageRef.current !== 0) {
      suppressNextClickRef.current = false;
      return;
    }
    if (hotspot.action.type !== 'admin') {
      qrTapRef.current = {count: 0, lastTime: 0};
    }

    switch (hotspot.action.type) {
      case 'digit': {
        const digit = hotspot.action.digit;
        setDigitBuffer((prev) => (prev + digit).slice(-2));
        break;
      }
      case 'clear': {
        setDigitBuffer('');
        if (acClearsLockBadges && onClearLockScreenBadges) {
          onClearLockScreenBadges();
        }
        break;
      }
      case 'admin': {
        const now = performance.now();
        const state = qrTapRef.current;
        if (now - state.lastTime <= 380) {
          qrTapRef.current = {count: 0, lastTime: 0};
          setDigitBuffer('');
          onEnterAdmin();
        } else {
          qrTapRef.current = {count: 1, lastTime: now};
        }
        break;
      }
      case 'user': {
        const secretNumber =
          digitBuffer.length > 0 ? parseInt(digitBuffer, 10) : null;
        setDigitBuffer('');
        onEnterUser(secretNumber);
        break;
      }
      case 'calculator': {
        const secretNumber =
          digitBuffer.length > 0 ? parseInt(digitBuffer, 10) : null;
        setDigitBuffer('');
        onEnterCalculator(secretNumber);
        break;
      }
      case 'lock-screen': {
        const secretNumber =
          digitBuffer.length > 0 ? parseInt(digitBuffer, 10) : null;
        setDigitBuffer('');
        onEnterLockScreen(secretNumber);
        break;
      }
      case 'search': {
        const secretNumber =
          digitBuffer.length > 0 ? parseInt(digitBuffer, 10) : null;
        setDigitBuffer('');
        onEnterSearch(secretNumber);
        break;
      }
      case 'photos': {
        const secretNumber =
          digitBuffer.length > 0 ? parseInt(digitBuffer, 10) : null;
        setDigitBuffer('');
        onEnterPhotos(secretNumber);
        break;
      }
      case 'badge-first-2':
      case 'badge-last-2':
      case 'badge-static':
      case 'calendar':
        break;
    }
  };

  const hasValidPasscode = /^\d{4}$/.test(recordedPasscode);
  const interactiveHotspots = hotspots.filter(
    (h) =>
      h.action.type !== 'badge-first-2' &&
      h.action.type !== 'badge-last-2' &&
      h.action.type !== 'badge-static' &&
      h.action.type !== 'calendar',
  );
  const badgeHotspots = hotspots.filter(
    (h) =>
      h.action.type === 'badge-first-2' ||
      h.action.type === 'badge-last-2' ||
      h.action.type === 'badge-static',
  );
  const calendarHotspots = hotspots.filter((h) => h.action.type === 'calendar');


  return (
    <div
      ref={rootRef}
      aria-hidden={isBackground || isFadingOut || undefined}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={(e) => finishPageDrag(e, false)}
      onPointerCancel={(e) => finishPageDrag(e, true)}
      className={`fixed inset-0 standalone-fullheight overflow-hidden select-none touch-none ${
        isBackground || isFadingOut ? 'pointer-events-none' : ''
      } ${isFadingOut ? 'animate-home-fade-out' : ''}`}
      style={{
        width: '100%',
        backgroundColor: '#072462',
        zIndex: isFadingOut ? 45 : 10,
      }}
    >
      {/* Page -1: Static Widget Page Screenshot with live analog Clock overlay */}
      <div
        ref={widgetPanelRef}
        aria-label="Widgets"
        aria-hidden={activePage !== -1 || undefined}
        className="absolute inset-0 overflow-hidden will-change-transform"
        style={{
          transform: 'translate3d(-100%, 0, 0)',
          backgroundColor: '#050c20',
        }}
      >
        {!widgetFailed ? (
          <img
            src={widgetSrc}
            alt="Widget Page"
            referrerPolicy="no-referrer"
            draggable={false}
            loading="eager"
            decoding="async"
            fetchPriority="low"
            onError={() => {
              if (widgetSrc !== DEFAULT_WIDGET_SCREENSHOT_PATH) {
                setWidgetSrc(DEFAULT_WIDGET_SCREENSHOT_PATH);
              } else {
                setWidgetFailed(true);
              }
            }}
            className="absolute inset-0 block select-none pointer-events-none"
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              width: '100%',
              height: '100%',
              objectFit: 'fill',
            }}
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-4 p-6 text-center text-white/80">
            <p className="text-sm">Widget Page picture unavailable.</p>
          </div>
        )}

        {/* Exact pixel-matched live Clock widget overlay (no second hand) over IMG_3311_44c84ce7.PNG dial */}
        {!widgetFailed && (
          <div
            className="pointer-events-none absolute z-10 select-none"
            style={{
              left: '9.3698%',
              top: '9.3440%',
              width: '35.0746%',
              height: '16.1327%',
            }}
          >
            <ClockWidgetOverlay />
          </div>
        )}
      </div>

      {/* Page 0: Main Screen */}
      <div
        ref={homePanelRef}
        aria-hidden={activePage !== 0 || undefined}
        className={`absolute inset-0 overflow-hidden will-change-transform ${
          activePage !== 0 ? 'pointer-events-none' : ''
        }`}
        style={{
          transform: 'translate3d(0px, 0, 0)',
          backgroundColor: '#072462',
        }}
      >
        {/* Full screen wallpaper stretching edge-to-edge from top of status bar to bottom of phone */}
        {!imgFailed ? (
          <img
            src={imgSrc}
            alt="Home Screen"
            referrerPolicy="no-referrer"
            draggable={false}
            decoding="sync"
            fetchPriority="high"
            onError={() => {
              if (imgSrc !== DEFAULT_SCREENSHOT_PATH) {
                setImgSrc(DEFAULT_SCREENSHOT_PATH);
              } else {
                setImgFailed(true);
              }
            }}
            className="absolute inset-0 block select-none"
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              width: '100%',
              height: '100%',
              objectFit: 'fill',
            }}
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-4 p-6 text-center text-white/80">
            <p className="text-sm">Home Screen picture unavailable.</p>
            <button
              type="button"
              onClick={onEnterAdmin}
              className="rounded-xl bg-amber-500 px-4 py-2 text-sm font-semibold text-white"
            >
              Open Setting to Upload Picture
            </button>
          </div>
        )}

      {/* Stealth invisible interactive hotspots positioned across the full screen */}
      {interactiveHotspots.map((hotspot) => {
        const style = applyCalibration(hotspot, calibration);
        return (
          <button
            key={hotspot.id}
            type="button"
            aria-label={hotspot.label}
            onClick={() => handleHotspotPress(hotspot)}
            style={style}
            className="absolute cursor-pointer rounded-2xl bg-transparent transition-colors duration-75 active:bg-black/25 focus:outline-none"
          />
        );
      })}

      {/* Live iOS-style Calendar icon overlay mapped to top-left Calendar app */}
      {!imgFailed &&
        calendarHotspots.map((hotspot) => {
          const style = applyCalibration(hotspot, calibration);
          return (
            <div
              key={hotspot.id}
              style={style}
              className="pointer-events-none absolute z-10 select-none"
            >
              <CalendarIconOverlay />
            </div>
          );
        })}

      {/* iOS-style app notification bubbles: 1st/last 2 passcode digits + static "4" */}
      {!imgFailed &&
        badgeHotspots.map((hotspot) => {
          if (hotspot.action.type !== 'badge-static' && !hasValidPasscode) {
            return null;
          }
          const style = applyCalibration(hotspot, calibration);
          const digits =
            hotspot.action.type === 'badge-first-2'
              ? recordedPasscode.slice(0, 2)
              : hotspot.action.type === 'badge-last-2'
                ? recordedPasscode.slice(2, 4)
                : hotspot.action.type === 'badge-static'
                  ? hotspot.action.text
                  : '';
          const isSingleChar = digits.length <= 1;
          return (
            <div
              key={hotspot.id}
              aria-hidden="true"
              style={style}
              className="pointer-events-none absolute z-20 select-none"
            >
              {isSingleChar ? (
                <svg
                  viewBox="0 0 28 28"
                  preserveAspectRatio="none"
                  className="block h-full w-full"
                >
                  <rect x="0" y="0" width="28" height="28" rx="14" fill="#EA4B46" />
                  <text
                    x="14"
                    y="20.3"
                    textAnchor="middle"
                    fill="#FFFFFF"
                    fontSize="18"
                    fontWeight="500"
                    fontFamily="-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'SF Pro Display', 'Helvetica Neue', sans-serif"
                  >
                    {digits}
                  </text>
                </svg>
              ) : (
                <svg
                  viewBox="0 0 30 26"
                  preserveAspectRatio="none"
                  className="block h-full w-full"
                >
                  <rect x="0" y="0" width="30" height="26" rx="13" fill="#EA4B46" />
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
                    {digits}
                  </text>
                </svg>
              )}
            </div>
          );
        })}
      </div>

      {/* Page 1: Static App Library Screenshot (slide right from Main Screen) */}
      <div
        ref={appLibPanelRef}
        aria-label="App Library"
        aria-hidden={activePage !== 1 || undefined}
        className="absolute inset-0 overflow-hidden will-change-transform"
        style={{
          transform: 'translate3d(100%, 0, 0)',
          backgroundColor: '#050c20',
        }}
      >
        {!appLibFailed ? (
          <img
            src={appLibSrc}
            alt="App Library"
            referrerPolicy="no-referrer"
            draggable={false}
            loading="eager"
            decoding="async"
            fetchPriority="low"
            onError={() => {
              if (appLibSrc !== DEFAULT_APP_LIBRARY_SCREENSHOT_PATH) {
                setAppLibSrc(DEFAULT_APP_LIBRARY_SCREENSHOT_PATH);
              } else {
                setAppLibFailed(true);
              }
            }}
            className="absolute inset-0 block select-none pointer-events-none"
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              width: '100%',
              height: '100%',
              objectFit: 'fill',
            }}
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-4 p-6 text-center text-white/80">
            <p className="text-sm">App Library picture unavailable.</p>
          </div>
        )}
      </div>
    </div>
  );
};
