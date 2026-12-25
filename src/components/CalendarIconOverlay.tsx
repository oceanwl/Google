import React, {useEffect, useId, useState} from 'react';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

function getCalendarSnapshot(now: Date = new Date()) {
  return {
    weekday: WEEKDAYS[now.getDay()],
    dayNumber: String(now.getDate()),
  };
}

// Pixel-matched against Screenshot_2026-12-25_at_9.45.46_AM_deb10cc4.png (192x192 icon box)
const IOS_SQUIRCLE_PATH =
  'M 54 0 L 138 0 C 176 0 192 16 192 54 L 192 138 C 192 176 176 192 138 192 L 54 192 C 16 192 0 176 0 138 L 0 54 C 0 16 16 0 54 0 Z';

interface CalendarIconOverlayProps {
  className?: string;
}

export const CalendarIconOverlay: React.FC<CalendarIconOverlayProps> = ({
  className = '',
}) => {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const bgGradId = `cal-bg-${uid}`;
  const rimGradId = `cal-rim-${uid}`;
  const clipId = `cal-clip-${uid}`;

  const [snapshot, setSnapshot] = useState(() => getCalendarSnapshot());

  useEffect(() => {
    let timerId: number | undefined;

    const refresh = () => {
      setSnapshot((prev) => {
        const next = getCalendarSnapshot();
        if (prev.weekday === next.weekday && prev.dayNumber === next.dayNumber) {
          return prev;
        }
        return next;
      });
    };

    const scheduleNextMidnight = () => {
      const now = new Date();
      const nextMidnight = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + 1,
        0,
        0,
        1,
        0,
      );
      const delay = Math.max(1000, nextMidnight.getTime() - now.getTime());
      timerId = window.setTimeout(() => {
        refresh();
        scheduleNextMidnight();
      }, delay);
    };

    const handleVisibility = () => {
      if (document.visibilityState !== 'hidden') {
        refresh();
      }
    };

    refresh();
    scheduleNextMidnight();
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      if (timerId !== undefined) window.clearTimeout(timerId);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  return (
    <svg
      viewBox="0 0 192 192"
      preserveAspectRatio="none"
      className={`block h-full w-full ${className}`}
      aria-label={`Calendar ${snapshot.weekday} ${snapshot.dayNumber}`}
    >
      <defs>
        <clipPath id={clipId}>
          <path d={IOS_SQUIRCLE_PATH} />
        </clipPath>
        <linearGradient id={bgGradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="12%" stopColor="#FEFEFF" />
          <stop offset="50%" stopColor="#F8F7F8" />
          <stop offset="86%" stopColor="#EEEEEE" />
          <stop offset="97%" stopColor="#EFEFEF" />
          <stop offset="100%" stopColor="#FFFFFF" />
        </linearGradient>
        <linearGradient id={rimGradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="1" />
          <stop offset="28%" stopColor="#F2F2F2" stopOpacity="0.85" />
          <stop offset="52%" stopColor="#E6E6E6" stopOpacity="0.7" />
          <stop offset="76%" stopColor="#F2F2F2" stopOpacity="0.85" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="1" />
        </linearGradient>
      </defs>

      <g clipPath={`url(#${clipId})`}>
        <rect x="0" y="0" width="192" height="192" fill={`url(#${bgGradId})`} />
        <path
          d={IOS_SQUIRCLE_PATH}
          fill="none"
          stroke={`url(#${rimGradId})`}
          strokeWidth="4"
        />
        <text
          x="96"
          y="55.5"
          textAnchor="middle"
          fill="#EA4B46"
          fontSize="38"
          fontWeight="600"
          letterSpacing="-0.4"
          fontFamily="-apple-system, BlinkMacSystemFont, 'SF Pro Display', 'SF Pro Text', 'Helvetica Neue', sans-serif"
        >
          {snapshot.weekday}
        </text>
        <text
          x="96"
          y="158.5"
          textAnchor="middle"
          fill="#0C0B0C"
          fontSize="118"
          fontWeight="400"
          letterSpacing="-4"
          fontFamily="-apple-system, BlinkMacSystemFont, 'SF Pro Display', 'SF Pro Text', 'Helvetica Neue', sans-serif"
        >
          {snapshot.dayNumber}
        </text>
      </g>
    </svg>
  );
};
