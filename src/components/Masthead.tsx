import type { RefObject } from 'react';
import { TIMELINE } from '../config';
import { formatDay } from '../lib/calendar';
import { holidayOf } from '../lib/holidays';
import { lunarOf } from '../lib/lunar';
import { cssVars } from '../lib/styles';
import type { AnimPreset, DayInfo, SeasonTheme } from '../types';

interface Props {
  headRef: RefObject<HTMLElement | null>;
  day: DayInfo;
  theme: SeasonTheme;
  anim: AnimPreset;
}

export function Masthead({ headRef, day, theme, anim }: Props) {
  const holiday = holidayOf(day);
  const lunar = holiday && (holiday.lunar || holiday.eve) ? lunarOf(day) : null;
  const title = holiday?.heading?.title ?? theme.title;
  const sub = holiday?.heading?.sub ?? theme.sub;

  return (
    <header className="masthead" ref={headRef}>
      <h1 tabIndex={-1}>
        {Array.from(title).map((ch, i) => (
          <span
            key={`${ch}-${i}`}
            style={cssVars({ '--enter-delay': `${(i * anim.titleStep).toFixed(2)}s` })}
          >
            {ch === ' ' ? '\u00A0' : ch}
          </span>
        ))}
      </h1>
      <svg
        className="masthead__orn"
        viewBox="0 0 160 14"
        fill="none"
        aria-hidden="true"
        style={cssVars({ '--enter-delay': `${TIMELINE.intro.orn}s` })}
      >
        <path
          d="M2 7H48M112 7H158"
          stroke="currentColor"
          strokeWidth=".8"
          strokeLinecap="round"
          opacity=".5"
        />
        <path
          d="M52 7q8 -4.6 16 0M108 7q-8 -4.6 -16 0"
          stroke="currentColor"
          strokeWidth=".8"
          strokeLinecap="round"
          opacity=".42"
        />
        <circle cx="60" cy="7" r="1.4" fill="currentColor" opacity=".5" />
        <circle cx="100" cy="7" r="1.4" fill="currentColor" opacity=".5" />
        <path
          d="M80 1.4L82.3 5.1L86.4 6L82.3 6.9L80 11.2L77.7 6.9L73.6 6L77.7 5.1Z"
          fill="currentColor"
          opacity=".9"
        />
      </svg>
      <p className="masthead__sub" style={cssVars({ '--enter-delay': `${TIMELINE.intro.sub}s` })}>
        {sub}
      </p>
      <p className="masthead__date">
        {formatDay(day)} · {theme.name}
      </p>
      {holiday && (
        <p
          className="masthead__holiday"
          style={cssVars({ '--enter-delay': `${TIMELINE.intro.holiday}s` })}
        >
          {holiday.label}
        </p>
      )}
      {lunar && (
        <p
          className="masthead__lunar"
          style={cssVars({ '--enter-delay': `${TIMELINE.intro.lunar}s` })}
        >
          {lunar.monthCn}
          {lunar.dayCn}
        </p>
      )}
    </header>
  );
}
