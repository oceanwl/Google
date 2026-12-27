import React, {useEffect, useState} from 'react';

function getClockAngles(now: Date = new Date()) {
  const hours = now.getHours() % 12;
  const minutes = now.getMinutes();
  const seconds = now.getSeconds();
  return {
    hourAngle: (hours + minutes / 60 + seconds / 3600) * 30,
    minuteAngle: (minutes + seconds / 60) * 6,
  };
}

// Precomputed 60 rounded clock tick marks matching IMG_3311_44c84ce7.PNG (423x423 dial -> 200x200 SVG)
const CLOCK_TICKS = Array.from({length: 60}, (_, i) => {
  const isHour = i % 5 === 0;
  return {
    index: i,
    angle: i * 6,
    color: isHour ? '#1B1B1D' : '#B2B2B2',
  };
});

// Precomputed 12 upright hour numerals positioned along radius 72.8 in 200x200 SVG
const CLOCK_NUMERALS = Array.from({length: 12}, (_, i) => {
  const num = i === 0 ? 12 : i;
  const rad = (i * 30 * Math.PI) / 180;
  const r = 72.8;
  return {
    num,
    x: 100 + r * Math.sin(rad),
    y: 100 - r * Math.cos(rad),
    isDoubleDigit: num >= 10,
  };
});

interface ClockWidgetOverlayProps {
  className?: string;
}

/**
 * Pixel-matched replica of the iOS top-left analog Clock widget (no second hand)
 * positioned over the clock dial in IMG_3311_44c84ce7.PNG.
 */
export const ClockWidgetOverlay: React.FC<ClockWidgetOverlayProps> = ({
  className = '',
}) => {
  const [angles, setAngles] = useState(() => getClockAngles());

  useEffect(() => {
    const refresh = () => {
      setAngles(getClockAngles());
    };

    refresh();
    const intervalId = window.setInterval(refresh, 1000);
    const handleVisibility = () => {
      if (document.visibilityState !== 'hidden') {
        refresh();
      }
    };

    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('pageshow', refresh);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('pageshow', refresh);
    };
  }, []);

  return (
    <svg
      viewBox="0 0 200 200"
      preserveAspectRatio="none"
      className={`block h-full w-full ${className}`}
      aria-label="Current time clock"
    >
      {/* Crisp white circular dial covering original screenshot clock face */}
      <circle cx="100" cy="100" r="100.3" fill="#FEFEFE" />

      {/* 60 rounded hour/minute ticks */}
      {CLOCK_TICKS.map((tick) => (
        <line
          key={tick.index}
          x1="100"
          y1="5.7"
          x2="100"
          y2="10.8"
          stroke={tick.color}
          strokeWidth="2.36"
          strokeLinecap="round"
          transform={`rotate(${tick.angle} 100 100)`}
        />
      ))}

      {/* 12 upright hour numerals */}
      {CLOCK_NUMERALS.map((item) => (
        <text
          key={item.num}
          x={item.x}
          y={item.y}
          textAnchor="middle"
          dominantBaseline="central"
          fill="#1B1B1D"
          fontSize="23.5"
          fontWeight="500"
          letterSpacing={item.isDoubleDigit ? '-0.9' : '0'}
          fontFamily="-apple-system, BlinkMacSystemFont, 'SF Pro Display', 'SF Pro Text', 'Helvetica Neue', sans-serif"
        >
          {item.num}
        </text>
      ))}

      {/* Hour hand (thin stem + thick rounded blade) */}
      <g transform={`rotate(${angles.hourAngle} 100 100)`}>
        <line
          x1="100"
          y1="100"
          x2="100"
          y2="84.5"
          stroke="#1B1B1D"
          strokeWidth="3.31"
          strokeLinecap="round"
        />
        <line
          x1="100"
          y1="82.5"
          x2="100"
          y2="48.0"
          stroke="#1B1B1D"
          strokeWidth="7.57"
          strokeLinecap="round"
        />
      </g>

      {/* Minute hand (thin stem + long thick rounded blade) */}
      <g transform={`rotate(${angles.minuteAngle} 100 100)`}>
        <line
          x1="100"
          y1="100"
          x2="100"
          y2="84.5"
          stroke="#1B1B1D"
          strokeWidth="3.31"
          strokeLinecap="round"
        />
        <line
          x1="100"
          y1="83.0"
          x2="100"
          y2="18.2"
          stroke="#1B1B1D"
          strokeWidth="7.57"
          strokeLinecap="round"
        />
      </g>

      {/* Center pivot hub (without second hand) */}
      <circle cx="100" cy="100" r="5.67" fill="#1B1B1D" />
      <circle cx="100" cy="100" r="1.89" fill="#FEFEFE" />
    </svg>
  );
};
