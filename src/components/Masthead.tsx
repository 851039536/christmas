import type { RefObject } from 'react';
import { CONFIG, TIMELINE } from '../config';
import { cssVars } from '../lib/styles';

const TITLE = 'Merry Christmas';

interface Props {
  headRef: RefObject<HTMLElement | null>;
}

export function Masthead({ headRef }: Props) {
  return (
    <header className="masthead" ref={headRef}>
      <h1 id="title">
        {Array.from(TITLE).map((ch, i) => (
          <span key={`${ch}-${i}`} style={cssVars({ '--d': `${(i * CONFIG.titleStep).toFixed(2)}s` })}>
            {ch === ' ' ? '\u00A0' : ch}
          </span>
        ))}
      </h1>
      <svg
        className="orn"
        viewBox="0 0 120 12"
        fill="none"
        aria-hidden="true"
        style={cssVars({ '--d': `${TIMELINE.intro.orn}s` })}
      >
        <path d="M2 6H46M74 6H118" stroke="currentColor" strokeWidth=".8" opacity=".55" />
        <path
          d="M60 1.6L61.7 5.4L65.6 6L61.7 6.6L60 10.4L58.3 6.6L54.4 6L58.3 5.4Z"
          fill="currentColor"
          opacity=".85"
        />
      </svg>
      <p className="sub" style={cssVars({ '--d': `${TIMELINE.intro.sub}s` })}>
        圣诞快乐
      </p>
    </header>
  );
}
