import React, { useEffect, useState } from 'react';
import { Clock } from 'lucide-react';
import { useClockPreferences } from '../context/ClockPreferencesContext';

/** Offset label for a date in the active zone (local or IANA). */
export function formatClockOffsetLabel(date, timeZone) {
  if (!timeZone) {
    const offsetMin = -date.getTimezoneOffset();
    const sign = offsetMin >= 0 ? '+' : '-';
    const abs = Math.abs(offsetMin);
    const h = Math.floor(abs / 60);
    const m = abs % 60;
    if (m) return `GMT${sign}${h}:${String(m).padStart(2, '0')}`;
    return `GMT${sign}${h}`;
  }
  try {
    const fmt = new Intl.DateTimeFormat('en-US', {
      timeZone,
      timeZoneName: 'longOffset',
    });
    const parts = fmt.formatToParts(date);
    const name = parts.find((p) => p.type === 'timeZoneName')?.value;
    return name || formatClockOffsetLabel(date, '');
  } catch {
    return formatClockOffsetLabel(date, '');
  }
}

function formatTimeDisplay(now, { showSeconds, clockFormat, timezone }) {
  const opts = {
    hour: 'numeric',
    minute: '2-digit',
    hour12: clockFormat === '12',
    ...(timezone ? { timeZone: timezone } : {}),
    ...(showSeconds ? { second: '2-digit' } : {}),
  };
  let s = now.toLocaleTimeString(undefined, opts);
  if (clockFormat === '12') {
    s = s.replace(/(am|pm)/gi, (m) => m.toLowerCase());
  }
  return s;
}

function formatDateLine(now, timezone) {
  const opts = {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    ...(timezone ? { timeZone: timezone } : {}),
  };
  return now.toLocaleDateString(undefined, opts);
}

/**
 * Live clock for Home / My Tasks. Honors Settings → clock preferences.
 * @param {{ health?: { api_key_set?: boolean } | null, compact?: boolean }} props
 */
export default function ClockWidget({ health, compact }) {
  const { prefs } = useClockPreferences();
  const { showClock, showSeconds, clockFormat, timezone } = prefs;

  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const tick = () => setNow(new Date());
    const ms = showSeconds ? 1000 : 60_000;
    const id = setInterval(tick, ms);
    tick();
    return () => clearInterval(id);
  }, [showSeconds]);

  if (!showClock) return null;

  const timeStr = formatTimeDisplay(now, {
    showSeconds,
    clockFormat,
    timezone,
  });
  const dateStr = formatDateLine(now, timezone);
  const offsetStr = formatClockOffsetLabel(now, timezone);
  const aiOk = health?.api_key_set;

  return (
    <div
      className={`flex shrink-0 items-start gap-3 rounded-xl border border-[#f1dde6] bg-white shadow-sm ${
        compact ? 'px-2.5 py-2' : 'px-3 py-2.5'
      }`}
    >
      <div
        className={`flex shrink-0 items-center justify-center rounded-lg border border-[#e8dbe1] bg-[#faf8fa] ${
          compact ? 'h-9 w-9' : 'h-10 w-10'
        }`}
        aria-hidden
      >
        <Clock className={`text-dos-muted ${compact ? 'h-4 w-4' : 'h-5 w-5'}`} strokeWidth={2} />
      </div>
      <div className="min-w-0 text-right sm:text-left">
        <div
          className={`font-mono font-bold tabular-nums tracking-tight text-dos-text ${
            compact ? 'text-lg sm:text-xl' : 'text-xl sm:text-2xl'
          }`}
        >
          {timeStr}
        </div>
        <div className="mt-0.5 flex flex-col items-end gap-1 sm:flex-row sm:items-center sm:gap-2">
          <span className="text-[11px] text-dos-muted">
            {dateStr}
            {' '}
            ·
            {' '}
            {offsetStr}
          </span>
          {health && (
            <span
              className={`inline-flex h-1.5 w-1.5 shrink-0 rounded-full ${aiOk ? 'bg-dos-success' : 'bg-dos-warning'}`}
              title={aiOk ? 'AI Connected' : 'AI not configured'}
              aria-label={aiOk ? 'AI Connected' : 'AI not configured'}
            />
          )}
        </div>
      </div>
    </div>
  );
}

/** Settings preview: same formatting, does not hide when showClock is false */
export function ClockPreview({ prefs, health }) {
  const [now, setNow] = useState(() => new Date());
  const { showSeconds, clockFormat, timezone } = prefs;

  useEffect(() => {
    const tick = () => setNow(new Date());
    const ms = showSeconds ? 1000 : 60_000;
    const id = setInterval(tick, ms);
    tick();
    return () => clearInterval(id);
  }, [showSeconds]);

  const timeStr = formatTimeDisplay(now, {
    showSeconds,
    clockFormat,
    timezone,
  });
  const dateStr = formatDateLine(now, timezone);
  const offsetStr = formatClockOffsetLabel(now, timezone);
  const aiOk = health?.api_key_set;

  return (
    <div className="flex items-start gap-3 rounded-lg border border-dos-border bg-dos-surface2/50 px-3 py-2.5">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-dos-border bg-dos-surface">
        <Clock className="h-4 w-4 text-dos-muted" strokeWidth={2} />
      </div>
      <div className="min-w-0 flex-1">
        <div className="font-mono text-lg font-bold tabular-nums text-dos-text">{timeStr}</div>
        <div className="mt-0.5 flex flex-wrap items-center gap-2">
          <span className="text-[11px] text-dos-muted">
            {dateStr}
            {' '}
            ·
            {' '}
            {offsetStr}
          </span>
          {health && (
            <span
              className={`inline-flex h-1.5 w-1.5 shrink-0 rounded-full ${aiOk ? 'bg-dos-success' : 'bg-dos-warning'}`}
              title={aiOk ? 'AI Connected' : 'AI not configured'}
            />
          )}
        </div>
      </div>
    </div>
  );
}
