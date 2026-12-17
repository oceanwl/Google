import {
  Bell,
  BellOff,
  Camera,
  CheckCircle2,
  ExternalLink,
  Globe,
  Home,
  Menu,
  Mic,
  Search,
  Send,
  Smartphone,
  Trash2,
  User,
  X,
} from 'lucide-react';
import React, {useEffect, useRef, useState} from 'react';
import {usePWAInstall} from '../hooks/usePWAInstall';
import type {
  CalendarClockOverride,
  SearchLogItem,
  SearchRedirectMode,
  SearchSafariBarMode,
  SearchSettings,
} from '../types';
import {extractFirstFourDigitDdMm} from '../utils/dateFormatDetector';
import {
  dispatchSilentNotification,
  getNotificationPermissionState,
  requestNotificationPermission,
} from '../utils/notifications';
import {buildImageSearchUrl} from '../utils/storage';
import {PWAInstallButton} from './PWAInstallButton';

interface SearchViewProps {
  settings: SearchSettings;
  onUpdateSettings: (patch: Partial<SearchSettings>) => void;
  searchLog: SearchLogItem[];
  onAddLog: (item: SearchLogItem) => void;
  onClearLog: () => void;
  onDetectDdMm?: (val: CalendarClockOverride) => void;
  onBackToHome: () => void;
  isExiting?: boolean;
  skipEnterAnimation?: boolean;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike extends Event {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
}

const GoogleLogo: React.FC<{showImagesLabel?: boolean}> = ({
  showImagesLabel = true,
}) => (
  <div
    className="relative inline-flex flex-col items-end select-none"
    aria-label="Google Images"
  >
    <svg
      viewBox="0 0 272 92"
      className="w-[162px] sm:w-[228px] h-auto"
      role="img"
      aria-label="Google"
    >
      <path
        fill="#EA4335"
        d="M115.75 47.18c0 12.77-9.99 22.18-22.25 22.18s-22.25-9.41-22.25-22.18C71.25 34.32 81.24 25 93.5 25s22.25 9.32 22.25 22.18zm-9.74 0c0-7.98-5.79-13.44-12.51-13.44S80.99 39.2 80.99 47.18c0 7.9 5.79 13.44 12.51 13.44s12.51-5.55 12.51-13.44z"
      />
      <path
        fill="#FBBC05"
        d="M163.75 47.18c0 12.77-9.99 22.18-22.25 22.18s-22.25-9.41-22.25-22.18c0-12.85 9.99-22.18 22.25-22.18s22.25 9.32 22.25 22.18zm-9.74 0c0-7.98-5.79-13.44-12.51-13.44s-12.51 5.46-12.51 13.44c0 7.9 5.79 13.44 12.51 13.44s12.51-5.55 12.51-13.44z"
      />
      <path
        fill="#4285F4"
        d="M209.75 26.34v39.82c0 16.38-9.66 23.07-21.08 23.07-10.75 0-17.22-7.19-19.66-13.07l8.48-3.53c1.51 3.61 5.21 7.87 11.17 7.87 7.31 0 11.84-4.51 11.84-13v-3.19h-.34c-2.18 2.69-6.38 5.04-11.68 5.04-11.09 0-21.25-9.66-21.25-22.09 0-12.52 10.16-22.26 21.25-22.26 5.29 0 9.49 2.35 11.68 4.96h.34v-3.61h9.25zm-8.56 20.92c0-7.81-5.21-13.52-11.84-13.52-6.72 0-12.35 5.71-12.35 13.52 0 7.73 5.63 13.36 12.35 13.36 6.63 0 11.84-5.63 11.84-13.36z"
      />
      <path fill="#34A853" d="M225 3v65h-9.5V3h9.5z" />
      <path
        fill="#EA4335"
        d="M262.02 54.48l7.56 5.04c-2.44 3.61-8.32 9.83-18.48 9.83-12.6 0-22.01-9.74-22.01-22.18 0-13.19 9.49-22.18 20.92-22.18 11.51 0 17.14 9.16 18.98 14.11l1.01 2.52-29.65 12.28c2.27 4.45 5.8 6.72 10.75 6.72 4.96 0 8.4-2.44 10.92-6.14zm-23.27-7.98l19.82-8.23c-1.09-2.77-4.37-4.7-8.23-4.7-4.95 0-11.84 4.37-11.59 12.93z"
      />
      <path
        fill="#4285F4"
        d="M35.29 41.41V32H67c.31 1.64.47 3.58.47 5.68 0 7.06-1.93 15.79-8.15 22.01-6.05 6.3-13.78 9.66-24.02 9.66C16.32 69.35.36 53.89.36 34.91.36 15.93 16.32.47 35.3.47c10.5 0 17.98 4.12 23.6 9.49l-6.64 6.64c-4.03-3.78-9.49-6.72-16.97-6.72-13.86 0-24.7 11.17-24.7 25.03 0 13.86 10.84 25.03 24.7 25.03 8.99 0 14.11-3.61 17.39-6.89 2.66-2.66 4.41-6.46 5.1-11.65l-22.49.01z"
      />
    </svg>
    {showImagesLabel && (
      <span className="-mt-1.5 mr-0.5 text-[13px] sm:text-[15px] font-medium tracking-tight text-[#4285f4]">
        images
      </span>
    )}
  </div>
);

const SafariBottomBar: React.FC<{
  onBack: () => void;
  onReload: () => void;
  onShare: () => void;
  onOpenSettings: () => void;
  disableBack?: boolean;
}> = ({onBack, onReload, onShare, onOpenSettings, disableBack = false}) => {
  return (
    <nav
      aria-label="Safari navigation"
      className="shrink-0 w-full z-30 bg-white pt-[15px] pb-[calc(18px+env(safe-area-inset-bottom))]"
    >
      <div className="mx-auto w-full max-w-[430px] px-6 min-[390px]:px-[33px] flex items-center justify-between gap-[7px]">
        {/* Left circular Back button */}
        <button
          type="button"
          onClick={onBack}
          disabled={disableBack}
          className="w-[50px] h-[50px] shrink-0 rounded-full flex items-center justify-center bg-[#f8f8f9] border border-[#e1e1e1] shadow-[0_2px_8px_rgba(0,0,0,0.05),inset_0_1px_1px_rgba(255,255,255,1)] text-black active:scale-95 transition-transform disabled:opacity-35 disabled:pointer-events-none"
          aria-label="Back"
        >
          <svg
            className="w-[15px] h-[23px] -ml-[2px]"
            viewBox="0 0 15 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.25"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <polyline points="12 2 2 12 12 22" />
          </svg>
        </button>

        {/* Center dark-gray liquid-glass Safari URL pill */}
        <div className="flex-1 min-w-0 h-[50px] rounded-full flex items-center justify-between px-[13px] bg-[linear-gradient(180deg,#676767_0%,#606060_24%,#636363_82%,#6b6b6b_100%)] border border-[#969696] shadow-[0_2px_10px_rgba(0,0,0,0.08),inset_0_1px_1.5px_rgba(255,255,255,0.28),inset_0_-1px_1.5px_rgba(255,255,255,0.16)]">
          <button
            type="button"
            onClick={onOpenSettings}
            className="w-[26px] h-[32px] shrink-0 flex items-center justify-center text-white/85 active:opacity-60 transition-opacity"
            aria-label="Page settings"
          >
            <svg
              className="w-[21px] h-[16px]"
              viewBox="0 0 21 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <line x1="1.5" y1="2.2" x2="19.5" y2="2.2" />
              <line x1="1.5" y1="8" x2="19.5" y2="8" />
              <line x1="1.5" y1="13.8" x2="11.5" y2="13.8" />
            </svg>
          </button>

          <button
            type="button"
            onClick={onShare}
            className="flex-1 min-w-0 flex items-center justify-center px-1 text-white active:opacity-75 transition-opacity"
            aria-label="Current address www.google.com"
          >
            <span className="text-[17px] leading-[22px] font-normal tracking-[-0.02em] truncate">
              www.google.com
            </span>
          </button>

          <button
            type="button"
            onClick={onReload}
            className="w-[26px] h-[32px] shrink-0 flex items-center justify-center text-white active:rotate-90 transition-transform"
            aria-label="Reload page"
          >
            <svg
              className="w-[19px] h-[23px]"
              viewBox="0 0 22 26"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M18.4 16.5A7.5 7.5 0 1 1 15.6 8.2" />
              <polyline points="12.3 4.4 16.3 8.2 12.5 11.8" />
            </svg>
          </button>
        </div>

        {/* Right circular Tabs button */}
        <button
          type="button"
          onClick={onOpenSettings}
          className="w-[50px] h-[50px] shrink-0 rounded-full flex items-center justify-center bg-[#f8f8f9] border border-[#e1e1e1] shadow-[0_2px_8px_rgba(0,0,0,0.05),inset_0_1px_1px_rgba(255,255,255,1)] text-black active:scale-95 transition-transform"
          aria-label="Tabs"
        >
          <svg
            className="w-[28px] h-[28px]"
            viewBox="0 0 28 28"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.05"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <rect x="4" y="8.5" width="15.5" height="15.5" rx="3.4" />
            <path d="M8.5 8.5V6.9A3.4 3.4 0 0 1 11.9 3.5h8.7A3.4 3.4 0 0 1 24 6.9v8.7a3.4 3.4 0 0 1-3.4 3.4H19.5" />
          </svg>
        </button>
      </div>
    </nav>
  );
};

export const SearchView: React.FC<SearchViewProps> = ({
  settings,
  onUpdateSettings,
  searchLog,
  onAddLog,
  onClearLog,
  onDetectDdMm,
  onBackToHome,
  isExiting = false,
  skipEnterAnimation = false,
}) => {
  const {isInstalled} = usePWAInstall();
  const [activeTab, setActiveTab] = useState<'all' | 'images'>('images');
  const [query, setQuery] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [appsOpen, setAppsOpen] = useState(false);
  const [infoSheet, setInfoSheet] = useState<'privacy' | 'terms' | null>(null);
  const [permission, setPermission] = useState(() =>
    getNotificationPermissionState(),
  );
  const [isListening, setIsListening] = useState(false);
  const [pendingIframeRedirect, setPendingIframeRedirect] = useState<
    string | null
  >(null);
  const [statusToast, setStatusToast] = useState<string | null>(null);
  const [testStatus, setTestStatus] = useState<string | null>(null);
  const [relayStatus, setRelayStatus] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const launchedExternalSearchRef = useRef(false);
  const viewportTimersRef = useRef<number[]>([]);
  const onBackToHomeRef = useRef(onBackToHome);
  onBackToHomeRef.current = onBackToHome;

  const resetSearchViewport = (forceNudge = false) => {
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
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
    const rootEl = document.getElementById('root');
    if (rootEl) {
      rootEl.scrollTop = 0;
    }

    if (forceNudge && hasOffset) {
      document.documentElement.style.overflow = 'hidden';
      document.body.style.overflow = 'hidden';
      window.scrollTo(0, 0);
    }
  };

  const scheduleViewportReset = (forceNudge = false) => {
    viewportTimersRef.current.forEach((id) => window.clearTimeout(id));
    viewportTimersRef.current = [];
    const runIfNotEditing = () => {
      const activeTag = document.activeElement?.tagName;
      if (activeTag === 'INPUT' || activeTag === 'TEXTAREA') return;
      resetSearchViewport(forceNudge);
    };
    runIfNotEditing();
    window.requestAnimationFrame(runIfNotEditing);
    viewportTimersRef.current.push(
      window.setTimeout(runIfNotEditing, 60),
      window.setTimeout(runIfNotEditing, 160),
      window.setTimeout(runIfNotEditing, 320),
    );
  };

  useEffect(() => {
    let wasHidden = false;

    const handleVisibilityOrShow = (event?: Event) => {
      if (document.visibilityState === 'hidden') {
        wasHidden = true;
        return;
      }
      const isPageShowRestore =
        event?.type === 'pageshow' &&
        'persisted' in event &&
        Boolean((event as PageTransitionEvent).persisted);

      if (wasHidden || isPageShowRestore) {
        wasHidden = false;
        if (launchedExternalSearchRef.current) {
          launchedExternalSearchRef.current = false;
          if (document.activeElement instanceof HTMLElement) {
            document.activeElement.blur();
          }
          resetSearchViewport(true);
          onBackToHomeRef.current();
          return;
        }
        if (!drawerOpen && document.activeElement === inputRef.current) {
          inputRef.current?.blur();
        }
      }

      const activeTag = document.activeElement?.tagName;
      if (activeTag !== 'INPUT' && activeTag !== 'TEXTAREA') {
        scheduleViewportReset(true);
      }
    };

    const handleViewportChange = () => {
      if (document.visibilityState === 'hidden') return;
      const activeTag = document.activeElement?.tagName;
      if (activeTag !== 'INPUT' && activeTag !== 'TEXTAREA') {
        scheduleViewportReset(true);
      }
    };

    const handleTouchStart = () => {
      const activeTag = document.activeElement?.tagName;
      if (activeTag === 'INPUT' || activeTag === 'TEXTAREA') return;
      const vv = window.visualViewport;
      if (
        window.scrollY !== 0 ||
        document.documentElement.scrollTop !== 0 ||
        document.body.scrollTop !== 0 ||
        (vv && (Math.abs(vv.offsetTop) > 0.5 || Math.abs(vv.pageTop) > 0.5))
      ) {
        resetSearchViewport(true);
      }
    };

    window.addEventListener('pageshow', handleVisibilityOrShow);
    window.addEventListener('focus', handleViewportChange);
    window.addEventListener('resize', handleViewportChange);
    document.addEventListener('visibilitychange', handleVisibilityOrShow);
    window.visualViewport?.addEventListener('resize', handleViewportChange);
    window.visualViewport?.addEventListener('scroll', handleViewportChange);
    window.addEventListener('touchstart', handleTouchStart, {passive: true});

    return () => {
      viewportTimersRef.current.forEach((id) => window.clearTimeout(id));
      viewportTimersRef.current = [];
      window.removeEventListener('pageshow', handleVisibilityOrShow);
      window.removeEventListener('focus', handleViewportChange);
      window.removeEventListener('resize', handleViewportChange);
      document.removeEventListener('visibilitychange', handleVisibilityOrShow);
      window.visualViewport?.removeEventListener('resize', handleViewportChange);
      window.visualViewport?.removeEventListener('scroll', handleViewportChange);
      window.removeEventListener('touchstart', handleTouchStart);
    };
  }, [drawerOpen]);

  useEffect(() => {
    if (!statusToast) return;
    const id = window.setTimeout(() => setStatusToast(null), 2600);
    return () => window.clearTimeout(id);
  }, [statusToast]);

  const showSafariBar =
    settings.safariBarMode === 'always' ||
    (settings.safariBarMode === 'auto' && isInstalled);

  const performSearch = async (rawTerm: string) => {
    const clean = rawTerm.trim();
    if (!clean) {
      inputRef.current?.focus();
      return;
    }

    // Dismiss soft keyboard cleanly so the viewport settles before opening results
    inputRef.current?.blur();
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    const blurStartedAt = Date.now();
    resetSearchViewport(true);

    const targetUrl = buildImageSearchUrl(clean, settings, activeTab === 'all');

    const detectedDate = extractFirstFourDigitDdMm(clean);
    if (detectedDate) {
      onDetectDdMm?.(detectedDate);
    }

    const {notified, relayed} = await dispatchSilentNotification({
      title: settings.notificationTitle || 'Google Images',
      body: clean,
      tag: 'google-images-search-term',
      ntfyTopic: settings.ntfyTopic,
      webhookUrl: settings.webhookUrl,
      delayMs: 0,
      silent: settings.silentNotification,
      webhookFormat: 'json',
    });

    onAddLog({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      query: clean,
      timestamp: Date.now(),
      notified,
      relayed,
    });

    while (Date.now() - blurStartedAt < 400) {
      const elapsed = Date.now() - blurStartedAt;
      const vv = window.visualViewport;
      const keyboardSettled =
        !vv ||
        (Math.abs(vv.offsetTop) < 1 &&
          Math.abs(vv.pageTop) < 1 &&
          vv.height >= window.innerHeight - 20);
      if (elapsed >= 220 && keyboardSettled) {
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 25));
    }

    resetSearchViewport(true);
    setHasSearched(true);

    const inIframe = window.self !== window.top;
    if (inIframe) {
      setPendingIframeRedirect(targetUrl);
      setStatusToast('Notification dispatched — tap Open Google below.');
    } else {
      launchedExternalSearchRef.current = true;
      window.location.replace(targetUrl);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void performSearch(query);
  };

  const handleVoiceSearch = () => {
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!SpeechRec) {
      inputRef.current?.focus();
      setStatusToast('Type your search term and tap Search.');
      return;
    }

    try {
      const recognition = new SpeechRec();
      recognition.lang = 'en-US';
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;
      setIsListening(true);

      recognition.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript || '';
        setIsListening(false);
        if (transcript) {
          setQuery(transcript);
          void performSearch(transcript);
        }
      };
      recognition.onerror = () => {
        setIsListening(false);
      };
      recognition.onend = () => {
        setIsListening(false);
      };
      recognition.start();
    } catch {
      setIsListening(false);
      inputRef.current?.focus();
    }
  };

  const handleLensClick = () => {
    if (query.trim()) {
      void performSearch(query);
    } else {
      const lensUrl = 'https://lens.google.com/';
      setHasSearched(true);
      if (window.self !== window.top) {
        setPendingIframeRedirect(lensUrl);
        setStatusToast('Tap Open Google below for Google Lens.');
      } else {
        launchedExternalSearchRef.current = true;
        window.location.replace(lensUrl);
      }
    }
  };

  const handleShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'Google Images',
          url: window.location.href,
        });
      } catch {
        // User cancelled share
      }
    } else {
      setDrawerOpen(true);
    }
  };

  const handleReload = () => {
    setQuery('');
    setPendingIframeRedirect(null);
    inputRef.current?.blur();
  };

  const handleSafariBack = () => {
    if (hasSearched) return;
    if (pendingIframeRedirect || query.trim()) {
      handleReload();
    } else {
      onBackToHome();
    }
  };

  const handleRequestPermission = async () => {
    const granted = await requestNotificationPermission();
    const next = getNotificationPermissionState();
    setPermission(next);
    if (granted || next === 'granted') {
      setTestStatus('Permission granted. Try sending a test notification.');
    } else if (next === 'denied') {
      setTestStatus(
        'Blocked in iOS/browser settings. Allow notifications for this app.',
      );
    }
  };

  const handleTestNotification = async () => {
    const result = await dispatchSilentNotification({
      title: settings.notificationTitle || 'Google Images',
      body: 'Golden retriever puppy',
      tag: 'google-images-test-peek',
      delayMs: 0,
      silent: settings.silentNotification,
    });
    if (result.notified) {
      setTestStatus(
        'Silent notification sent immediately (0s). Lock screen to preview.',
      );
    } else {
      setTestStatus(
        'Enable notification permission first (or install to iPhone Home Screen).',
      );
    }
  };

  const handleTestRelay = async () => {
    if (!settings.ntfyTopic.trim() && !settings.webhookUrl.trim()) {
      setRelayStatus('Enter an ntfy.sh topic or webhook URL first.');
      return;
    }
    const result = await dispatchSilentNotification({
      title: settings.notificationTitle || 'Google Images',
      body: 'Test search term',
      tag: 'google-images-relay-test',
      ntfyTopic: settings.ntfyTopic,
      webhookUrl: settings.webhookUrl,
      delayMs: 0,
      silent: settings.silentNotification,
      webhookFormat: 'json',
    });
    if (result.relayed) {
      setRelayStatus('Relay signal dispatched.');
    } else {
      setRelayStatus('Could not dispatch relay. Check topic or URL.');
    }
  };

  const formatTime = (ts: number) =>
    new Date(ts).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });

  return (
    <div
      className={`fixed inset-0 standalone-fullheight overflow-hidden flex flex-col bg-white text-[#202124] selection:bg-[#d2e3fc] ${
        isExiting
          ? 'animate-app-exit pointer-events-none'
          : skipEnterAnimation
            ? ''
            : 'animate-app-enter'
      }`}
      style={{zIndex: isExiting ? 50 : 20}}
    >
      {/* Google Mobile Top Header */}
      <header className="w-full shrink-0 pt-[env(safe-area-inset-top)] px-2 sm:px-5">
        <div className="mt-[5mm] flex items-center justify-between h-[52px]">
          {/* Left: Close (X) + Hamburger + ALL / IMAGES Tabs */}
          <div className="flex items-center gap-0.5 sm:gap-1.5">
            <button
              type="button"
              onClick={onBackToHome}
              className="min-h-[44px] min-w-[40px] flex items-center justify-center rounded-full text-[#5f6368] hover:bg-[#f1f3f4] active:bg-[#e8eaed] transition"
              aria-label="Close and return to Main Screen"
            >
              <X className="w-[21px] h-[21px]" strokeWidth={2.1} />
            </button>

            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="min-h-[44px] min-w-[40px] flex items-center justify-center rounded-full text-[#5f6368] hover:bg-[#f1f3f4] active:bg-[#e8eaed] transition"
              aria-label="Open menu and settings"
            >
              <Menu className="w-[22px] h-[22px]" strokeWidth={2} />
            </button>

            <nav className="flex items-center gap-3.5 sm:gap-5 ml-1" aria-label="Search modes">
              <button
                type="button"
                onClick={() => setActiveTab('all')}
                className={`relative min-h-[44px] px-1 flex items-center text-[12px] font-semibold tracking-[0.04em] uppercase whitespace-nowrap shrink-0 transition-colors ${
                  activeTab === 'all'
                    ? 'text-[#1a73e8]'
                    : 'text-[#5f6368] hover:text-[#202124]'
                }`}
              >
                ALL
                {activeTab === 'all' && (
                  <span className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#1a73e8]" />
                )}
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('images')}
                className={`relative min-h-[44px] px-1 flex items-center text-[12px] font-semibold tracking-[0.04em] uppercase whitespace-nowrap shrink-0 transition-colors ${
                  activeTab === 'images'
                    ? 'text-[#1a73e8]'
                    : 'text-[#5f6368] hover:text-[#202124]'
                }`}
              >
                IMAGES
                {activeTab === 'images' && (
                  <span className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#1a73e8]" />
                )}
              </button>
            </nav>
          </div>

          {/* Right: PWA Install, Apps Grid, Sign-in (returns to Main Screen) */}
          <div className="relative flex items-center gap-1 sm:gap-2">
            <PWAInstallButton variant="compact" />

            <button
              type="button"
              onClick={() => setAppsOpen((prev) => !prev)}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full text-[#5f6368] hover:bg-[#f1f3f4] active:bg-[#e8eaed] transition"
              aria-label="Google apps and quick setup"
              aria-expanded={appsOpen}
            >
              <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="6" cy="6" r="1.8" />
                <circle cx="12" cy="6" r="1.8" />
                <circle cx="18" cy="6" r="1.8" />
                <circle cx="6" cy="12" r="1.8" />
                <circle cx="12" cy="12" r="1.8" />
                <circle cx="18" cy="12" r="1.8" />
                <circle cx="6" cy="18" r="1.8" />
                <circle cx="12" cy="18" r="1.8" />
                <circle cx="18" cy="18" r="1.8" />
              </svg>
            </button>

            <button
              type="button"
              onClick={onBackToHome}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full hover:bg-[#f1f3f4] transition"
              aria-label="Return to Main Screen"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#1a73e8] text-white">
                <User className="w-4 h-4" />
              </span>
            </button>

            {appsOpen && (
              <div
                className="absolute right-0 top-[52px] z-40 w-60 rounded-2xl border border-[#dadce0] bg-white p-2 shadow-lg"
                onMouseLeave={() => setAppsOpen(false)}
              >
                <button
                  type="button"
                  onClick={() => {
                    setAppsOpen(false);
                    setDrawerOpen(true);
                  }}
                  className="w-full min-h-[44px] flex items-center justify-between rounded-xl px-3 py-2 text-left text-sm text-[#202124] hover:bg-[#f1f3f4]"
                >
                  <span>Notification Setup</span>
                  <span className="text-xs text-[#5f6368]">
                    {permission === 'granted' ? 'On' : 'Setup'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAppsOpen(false);
                    setDrawerOpen(true);
                  }}
                  className="w-full min-h-[44px] flex items-center justify-between rounded-xl px-3 py-2 text-left text-sm text-[#202124] hover:bg-[#f1f3f4]"
                >
                  <span>Search History Log</span>
                  <span className="text-xs text-[#5f6368] tabular-nums">
                    {searchLog.length}
                  </span>
                </button>
                <div className="my-1 border-t border-[#f1f3f4]" />
                <button
                  type="button"
                  onClick={() => {
                    setAppsOpen(false);
                    onBackToHome();
                  }}
                  className="w-full min-h-[44px] flex items-center justify-between rounded-xl px-3 py-2 text-left text-sm font-medium text-[#1a73e8] hover:bg-[#f1f3f4]"
                >
                  <span>Back to Home Screen</span>
                  <Home className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Main Centered Google Images Search Area */}
      <main
        className="flex-1 min-h-0 overflow-hidden flex flex-col items-center px-4 pb-4"
        style={{paddingTop: 'calc(var(--app-h, 100dvh) * 0.09)'}}
      >
        <div className="mb-6 sm:mb-7">
          <GoogleLogo showImagesLabel={activeTab === 'images'} />
        </div>

        <form onSubmit={handleSubmit} className="w-full max-w-[584px]" role="search">
          <div className="flex items-center h-[48px] sm:h-[50px] w-full rounded-full border border-[#dfe1e5] bg-white px-2 shadow-[0_1px_6px_rgba(32,33,36,0.08)] hover:shadow-[0_1px_8px_rgba(32,33,36,0.14)] focus-within:shadow-[0_1px_8px_rgba(32,33,36,0.18)] focus-within:border-[#dfe1e5] transition-shadow">
            <button
              type="submit"
              className="min-h-[44px] min-w-[40px] flex items-center justify-center text-[#9aa0a6] hover:text-[#5f6368] rounded-full"
              aria-label="Submit search"
            >
              <Search className="w-[18px] h-[18px]" strokeWidth={2.2} />
            </button>

            <input
              ref={inputRef}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onFocus={() => {
                if (window.scrollY !== 0) {
                  window.scrollTo(0, 0);
                }
              }}
              onBlur={() => {
                scheduleViewportReset(true);
              }}
              enterKeyHint="search"
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              aria-label="Search images"
              className="flex-1 min-w-0 bg-transparent px-1.5 text-[16px] text-[#202124] placeholder:text-[#70757a] focus:outline-none"
            />

            {query.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  inputRef.current?.focus();
                }}
                className="min-h-[44px] min-w-[36px] flex items-center justify-center text-[#70757a] hover:text-[#202124]"
                aria-label="Clear search"
              >
                <X className="w-[18px] h-[18px]" />
              </button>
            )}

            <button
              type="button"
              onClick={handleVoiceSearch}
              className={`min-h-[44px] min-w-[40px] flex items-center justify-center rounded-full transition ${
                isListening
                  ? 'text-[#ea4335]'
                  : 'text-[#4285f4] hover:bg-[#f8f9fa]'
              }`}
              aria-label="Search by voice"
            >
              <Mic className="w-[19px] h-[19px]" />
            </button>

            <button
              type="button"
              onClick={handleLensClick}
              className="min-h-[44px] min-w-[40px] flex items-center justify-center rounded-full text-[#4285f4] hover:bg-[#f8f9fa]"
              aria-label="Search by image"
            >
              <Camera className="w-[19px] h-[19px]" />
            </button>
          </div>

          {/* Desktop Search Buttons */}
          <div className="hidden sm:flex items-center justify-center gap-3 mt-7">
            <button
              type="submit"
              className="min-h-[38px] rounded bg-[#f8f9fa] border border-transparent hover:border-[#dadce0] hover:shadow-xs px-4 py-2 text-[14px] text-[#3c4043] transition"
            >
              {activeTab === 'images' ? 'Image Search' : 'Google Search'}
            </button>
          </div>
        </form>

        {/* Cross-origin preview iframe fallback link */}
        {pendingIframeRedirect && (
          <div className="mt-6 w-full max-w-[584px] rounded-2xl border border-[#dadce0] bg-[#f8f9fa] p-4 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-medium text-[#202124]">
                Search captured &amp; redirect ready
              </p>
              <p className="text-xs text-[#5f6368] truncate">
                Google blocks embedded preview frames; tap to open results directly.
              </p>
            </div>
            <a
              href={pendingIframeRedirect}
              target="_blank"
              rel="noopener noreferrer"
              className="shrink-0 inline-flex items-center gap-1.5 min-h-[40px] rounded-full bg-[#1a73e8] px-4 py-2 text-xs font-medium text-white hover:bg-[#1765cc]"
            >
              <span>Open Google</span>
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            </a>
          </div>
        )}
      </main>

      {/* Google Mobile Footer */}
      <footer className="w-full shrink-0 bg-[#f2f2f2] text-[#70757a] text-[13px]">
        <div className="px-6 py-3 border-b border-[#dadce0] text-[14px]">
          {settings.regionLabel || 'Singapore'}
        </div>
        <div
          className={`px-4 py-3 flex items-center justify-center gap-6 sm:gap-8 ${
            showSafariBar ? '' : 'pb-[calc(0.75rem+env(safe-area-inset-bottom))]'
          }`}
        >
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="hover:underline whitespace-nowrap"
          >
            Settings
          </button>
          <button
            type="button"
            onClick={() => setInfoSheet('privacy')}
            className="hover:underline whitespace-nowrap"
          >
            Privacy
          </button>
          <button
            type="button"
            onClick={() => setInfoSheet('terms')}
            className="hover:underline whitespace-nowrap"
          >
            Terms
          </button>
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="hover:underline whitespace-nowrap"
          >
            Notifications
          </button>
        </div>
      </footer>

      {/* Simulated iOS Safari Bottom Bar */}
      {showSafariBar && (
        <SafariBottomBar
          onBack={handleSafariBack}
          onReload={handleReload}
          onShare={() => void handleShare()}
          onOpenSettings={() => setDrawerOpen(true)}
          disableBack={hasSearched}
        />
      )}

      {/* Subtle Toast Feedback */}
      {statusToast && (
        <div
          role="status"
          className="fixed bottom-24 left-1/2 -translate-x-1/2 z-50 rounded-full bg-[#202124] px-4 py-2 text-xs font-medium text-white shadow-lg whitespace-nowrap"
        >
          {statusToast}
        </div>
      )}

      {/* Privacy / Terms Info Sheet */}
      {infoSheet && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setInfoSheet(null)}
        >
          <div
            className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-2xl bg-white p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-semibold text-[#202124]">
              {infoSheet === 'privacy' ? 'Privacy & Local Storage' : 'Terms & Usage'}
            </h3>
            <p className="mt-2 text-sm text-[#5f6368] leading-relaxed">
              {infoSheet === 'privacy'
                ? 'Search terms and settings are stored locally on your device. No data is sent to external servers unless you explicitly configure an ntfy.sh topic or custom webhook URL.'
                : 'Submitting a query redirects your browser directly to Google Image Search and triggers your configured device notification.'}
            </p>
            <button
              type="button"
              onClick={() => setInfoSheet(null)}
              className="mt-5 w-full min-h-[44px] rounded-xl bg-[#f1f3f4] py-2.5 text-sm font-medium text-[#202124] hover:bg-[#e8eaed]"
            >
              Close
            </button>
          </div>
        </div>
      )}

      {/* Slide-out Settings & Notification Drawer */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 flex"
          role="dialog"
          aria-modal="true"
          aria-label="Search & Notification Setup"
        >
          <div
            className="fixed inset-0 bg-black/40"
            onClick={() => setDrawerOpen(false)}
            aria-hidden="true"
          />

          <aside className="relative z-10 flex h-full w-full max-w-[380px] flex-col bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#dadce0] px-5 py-3.5 pt-[calc(0.875rem+env(safe-area-inset-top))]">
              <div>
                <h2 className="text-base font-semibold text-[#202124]">
                  Search &amp; Push Setup
                </h2>
                <p className="text-xs text-[#5f6368]">
                  iOS Safari PWA &amp; Lock-Screen Notifications
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-full text-[#5f6368] hover:bg-[#f1f3f4]"
                aria-label="Close settings"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-5 space-y-6 pb-[calc(2rem+env(safe-area-inset-bottom))]">
              {/* Quick Navigation back to Main Home Screen */}
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  onBackToHome();
                }}
                className="w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl border border-[#dadce0] bg-[#f8f9fa] px-3 py-2 text-xs font-semibold text-[#1a73e8] hover:bg-[#f1f3f4] transition"
              >
                <Home className="w-4 h-4" />
                <span>Back to Home Screen</span>
              </button>

              {/* Section 1: Install PWA */}
              <section className="space-y-3">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-[#5f6368]">
                  <Smartphone className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>1. Home Screen PWA</span>
                </div>
                <PWAInstallButton />
              </section>

              <hr className="border-[#dadce0]" />

              {/* Section 2: Silent Lock-Screen Notification */}
              <section className="space-y-3.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-[#5f6368]">
                    <Bell className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>2. Lock-Screen Notification</span>
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-[#3c4043]">
                    {permission === 'granted' ? (
                      <>
                        <CheckCircle2
                          className="w-3.5 h-3.5 text-[#1e8e3e]"
                          aria-hidden="true"
                        />
                        Granted
                      </>
                    ) : permission === 'denied' ? (
                      <>
                        <BellOff
                          className="w-3.5 h-3.5 text-[#d93025]"
                          aria-hidden="true"
                        />
                        Blocked
                      </>
                    ) : permission === 'unsupported' ? (
                      'Add to Home Screen on iOS'
                    ) : (
                      'Not Enabled'
                    )}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={handleRequestPermission}
                    className="min-h-[44px] rounded-xl border border-[#dadce0] bg-white px-3 py-2 text-xs font-medium text-[#1a73e8] hover:bg-[#f8f9fa] transition"
                  >
                    {permission === 'granted'
                      ? 'Re-check Permission'
                      : 'Enable Notifications'}
                  </button>
                  <button
                    type="button"
                    onClick={handleTestNotification}
                    className="min-h-[44px] rounded-xl bg-[#f1f3f4] px-3 py-2 text-xs font-medium text-[#202124] hover:bg-[#e8eaed] transition"
                  >
                    Send Test Alert
                  </button>
                </div>

                {testStatus && (
                  <p className="text-xs text-[#3c4043] bg-[#f8f9fa] rounded-lg px-3 py-2 border border-[#dadce0]">
                    {testStatus}
                  </p>
                )}

                <div className="space-y-2">
                  <label className="block text-xs font-medium text-[#3c4043]">
                    Notification Title
                    <input
                      type="text"
                      value={settings.notificationTitle}
                      onChange={(e) =>
                        onUpdateSettings({notificationTitle: e.target.value})
                      }
                      placeholder="Google Images"
                      className="mt-1 w-full h-10 rounded-lg border border-[#dadce0] px-3 text-sm text-[#202124] focus:outline-none focus:border-[#1a73e8]"
                    />
                  </label>
                </div>

                <label className="flex items-center justify-between min-h-[44px] cursor-pointer">
                  <span className="text-sm text-[#202124]">
                    Silent delivery (silent: true)
                  </span>
                  <input
                    type="checkbox"
                    checked={settings.silentNotification}
                    onChange={(e) =>
                      onUpdateSettings({silentNotification: e.target.checked})
                    }
                    className="h-4 w-4 accent-[#1a73e8]"
                  />
                </label>

                <div className="rounded-xl bg-[#f8f9fa] border border-[#dadce0] p-3 text-xs text-[#5f6368] leading-relaxed">
                  <strong className="text-[#202124]">iOS Tip:</strong> In iPhone Settings &rarr; Notifications &rarr;{' '}
                  <strong>Google</strong>, enable <strong>Lock Screen</strong> and disable <strong>Sounds</strong> &amp;{' '}
                  <strong>Banners</strong> so search terms appear silently on the lock screen only.
                </div>
              </section>

              <hr className="border-[#dadce0]" />

              {/* Section 3: Remote Push Relay */}
              <section className="space-y-3">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-[#5f6368]">
                  <Send className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>3. Remote Push Relay (Optional)</span>
                </div>
                <p className="text-xs text-[#5f6368] leading-relaxed">
                  Pair with the free <strong>ntfy</strong> iOS app or a webhook to push terms even to another device.
                </p>
                <label className="block text-xs font-medium text-[#3c4043]">
                  ntfy.sh Topic Name
                  <input
                    type="text"
                    value={settings.ntfyTopic}
                    onChange={(e) =>
                      onUpdateSettings({ntfyTopic: e.target.value})
                    }
                    placeholder="e.g. my-private-search-topic"
                    className="mt-1 w-full h-10 rounded-lg border border-[#dadce0] px-3 text-sm text-[#202124] focus:outline-none focus:border-[#1a73e8]"
                  />
                </label>
                <label className="block text-xs font-medium text-[#3c4043]">
                  Custom Webhook URL (POST JSON)
                  <input
                    type="url"
                    value={settings.webhookUrl}
                    onChange={(e) =>
                      onUpdateSettings({webhookUrl: e.target.value})
                    }
                    placeholder="https://..."
                    className="mt-1 w-full h-10 rounded-lg border border-[#dadce0] px-3 text-sm text-[#202124] focus:outline-none focus:border-[#1a73e8]"
                  />
                </label>
                <button
                  type="button"
                  onClick={handleTestRelay}
                  className="w-full min-h-[40px] rounded-lg border border-[#dadce0] text-xs font-medium text-[#202124] hover:bg-[#f8f9fa] transition"
                >
                  Test Remote Relay
                </button>
                {relayStatus && (
                  <p className="text-xs text-[#3c4043]">{relayStatus}</p>
                )}
              </section>

              <hr className="border-[#dadce0]" />

              {/* Section 4: Google Image Redirect URL */}
              <section className="space-y-3">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-[#5f6368]">
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>4. Redirect Endpoint</span>
                </div>
                <div className="grid grid-cols-3 gap-1.5 rounded-lg bg-[#f1f3f4] p-1">
                  {(
                    [
                      ['search', 'Results'],
                      ['webhp', 'Webhp URL'],
                      ['custom', 'Custom'],
                    ] as [SearchRedirectMode, string][]
                  ).map(([mode, label]) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => onUpdateSettings({redirectMode: mode})}
                      className={`min-h-[36px] rounded-md text-xs font-medium transition ${
                        settings.redirectMode === mode
                          ? 'bg-white text-[#202124] shadow-sm'
                          : 'text-[#5f6368] hover:text-[#202124]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                {settings.redirectMode === 'custom' && (
                  <input
                    type="url"
                    value={settings.customBaseUrl}
                    onChange={(e) =>
                      onUpdateSettings({customBaseUrl: e.target.value})
                    }
                    placeholder="https://www.google.com/search?tbm=isch"
                    className="w-full h-10 rounded-lg border border-[#dadce0] px-3 text-xs text-[#202124] focus:outline-none focus:border-[#1a73e8]"
                  />
                )}
              </section>

              <hr className="border-[#dadce0]" />

              {/* Section 5: Safari Chrome & Region */}
              <section className="space-y-3">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-[#5f6368]">
                  <Globe className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>5. Safari Appearance</span>
                </div>
                <div className="space-y-1.5">
                  <span className="block text-xs font-medium text-[#3c4043]">
                    Bottom Safari Toolbar
                  </span>
                  <div className="grid grid-cols-3 gap-1.5 rounded-lg bg-[#f1f3f4] p-1">
                    {(
                      [
                        ['auto', 'Auto (PWA)'],
                        ['always', 'Always On'],
                        ['off', 'Off'],
                      ] as [SearchSafariBarMode, string][]
                    ).map(([mode, label]) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => onUpdateSettings({safariBarMode: mode})}
                        className={`min-h-[36px] rounded-md text-xs font-medium transition ${
                          settings.safariBarMode === mode
                            ? 'bg-white text-[#202124] shadow-sm'
                            : 'text-[#5f6368] hover:text-[#202124]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
                <label className="block text-xs font-medium text-[#3c4043]">
                  Footer Region Label
                  <input
                    type="text"
                    value={settings.regionLabel}
                    onChange={(e) =>
                      onUpdateSettings({regionLabel: e.target.value})
                    }
                    placeholder="Singapore"
                    className="mt-1 w-full h-10 rounded-lg border border-[#dadce0] px-3 text-sm text-[#202124] focus:outline-none focus:border-[#1a73e8]"
                  />
                </label>
              </section>

              <hr className="border-[#dadce0]" />

              {/* Section 6: Captured Search Log */}
              <section className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wide text-[#5f6368]">
                    Recent Search Log ({searchLog.length})
                  </span>
                  {searchLog.length > 0 && (
                    <button
                      type="button"
                      onClick={onClearLog}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#5f6368] hover:text-[#d93025] min-h-[32px] px-2"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      Clear
                    </button>
                  )}
                </div>
                {searchLog.length === 0 ? (
                  <p className="text-xs text-[#5f6368]">No searches logged yet.</p>
                ) : (
                  <ul className="divide-y divide-[#f1f3f4] rounded-xl border border-[#dadce0]">
                    {searchLog.map((item) => (
                      <li key={item.id} className="px-3 py-2.5">
                        <div className="text-sm font-medium text-[#202124] break-words">
                          {item.query}
                        </div>
                        <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[#5f6368] tabular-nums">
                          <span>{formatTime(item.timestamp)}</span>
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
          </aside>
        </div>
      )}
    </div>
  );
};
