import { useId, useLayoutEffect, useRef, useState, type ReactEventHandler } from 'react';
import { artSize, nailAxis, nails, type Nail } from './manicureArt';
import { animateHand, handDuration } from './manicureMotion';
import '../styles/manicure-loading.css';

const leftHand = new URL('../assets/manicure/hand-left.webp', import.meta.url).href;
const rightHand = new URL('../assets/manicure/hand-right.webp', import.meta.url).href;
const brush = new URL('../assets/manicure/brush.webp', import.meta.url).href;
const reducedMotion = '(prefers-reduced-motion: reduce)';
const glitter = [
  [-16, .15], [20, .11], [34, .23], [-4, .25], [-36, .29], [16, .34], [-23, .39],
  [31, .45], [3, .49], [-32, .54], [22, .59], [-15, .62], [32, .66], [8, .72],
  [-24, .76], [17, .82], [-10, .9], [4, .94],
  [-17, .71], [32, .74], [0, .78], [-27, .8], [26, .83], [-32, .85],
  [12, .86], [-18, .88], [32, .89], [21, .91], [-26, .92], [-16, .95],
  [20, .96], [-31, .97], [4, .98], [14, .99],
] as const;

function Polish({ nail }: { nail: Nail }) {
  const id = useId();
  const { base: [x, y], outline, halfWidth } = nail;
  const { length, angle } = nailAxis(nail);
  const anatomy = `translate(${x} ${y}) rotate(${angle})`;
  const shine = `${id}-shine`;
  const reveal = `${id}-reveal`;
  const contour = `${id}-contour`;
  const ruby = `${id}-ruby`;
  const foil = `${id}-foil`;
  return (
    <>
      <defs>
        <clipPath id={contour}><path d={outline} /></clipPath>
        <mask id={reveal} x="0" y="0" width={artSize} height={artSize} maskUnits="userSpaceOnUse">
          <g transform={anatomy}>
            <rect x={-halfWidth} y="-8" width={halfWidth * 2} height={length + 20}
              fill="white" data-nail-reveal className="manicure-svg-pivot" />
          </g>
        </mask>
        <linearGradient id={ruby}>
          <stop stopColor="#4d0618" />
          <stop offset=".25" stopColor="#b31938" />
          <stop offset=".47" stopColor="#df454f" />
          <stop offset=".66" stopColor="#ae1232" />
          <stop offset="1" stopColor="#720723" />
        </linearGradient>
        <linearGradient id={foil} x2="0" y2="1">
          <stop stopColor="#ffe1db" stopOpacity="0" />
          <stop offset=".72" stopColor="#ffe1db" stopOpacity="0" />
          <stop offset=".9" stopColor="#ffd8d0" stopOpacity=".26" />
          <stop offset="1" stopColor="#fff3e9" stopOpacity=".62" />
        </linearGradient>
        <linearGradient id={shine} x2="0" y2="1">
          <stop stopColor="#ffcbe0" stopOpacity=".15" />
          <stop offset=".36" stopColor="#fff4f8" stopOpacity=".85" />
          <stop offset=".74" stopColor="#fbb3ce" stopOpacity=".26" />
          <stop offset="1" stopColor="#fff2f8" stopOpacity="0" />
        </linearGradient>
      </defs>
      <g mask={`url(#${reveal})`} clipPath={`url(#${contour})`}>
        <path d={outline} fill={`url(#${ruby})`} stroke="#680f2a" strokeWidth="5" />
        <g transform={anatomy}>
          <rect x={-halfWidth} width={halfWidth * 2} height={length + 12} fill={`url(#${foil})`} />
          {glitter.map(([offset, position], index) => (
            <circle key={position} cx={offset} cy={position * length}
              r={index % 4 === 0 ? 3.5 : 2.1} fill={index % 3 === 0 ? '#fff8fb' : '#f4bfcb'}
              opacity={(position >= .7 ? .54 : .31) + (index % 5) * .1} />
          ))}
          <g data-nail-shine opacity=".65">
            <ellipse cx="-16" cy={length * .41} rx="10" ry={length * .31} fill={`url(#${shine})`} />
            <ellipse cx="-16" cy={length * .3} rx="4.5" ry={length * .13} fill="#fff9fc" opacity=".82" />
            <path transform={`translate(16 ${length * .69})`}
              d="M0-6Q1-1 5 0 1 1 0 6-1 1-5 0-1-1 0-6Z" fill="#fff5fd" opacity=".77" />
          </g>
        </g>
      </g>
    </>
  );
}

function HandLayers({ side, onLoad }: { side: 'left' | 'right'; onLoad?: ReactEventHandler<HTMLImageElement> }) {
  return (
    <div className={`manicure-hand manicure-hand--${side}`} data-manicure-hand>
      <img src={side === 'left' ? leftHand : rightHand} width="720" height="720" alt="" onLoad={onLoad}
        decoding="async" className="manicure-skin" />
      <svg viewBox={`0 0 ${artSize} ${artSize}`} className="manicure-polish">
        <g transform={side === 'left' ? `translate(${artSize} 0) scale(-1 1)` : undefined}>
          {nails.map(nail => <Polish key={nail.outline} nail={nail} />)}
          <g className="manicure-svg-pivot manicure-brush" data-manicure-brush>
            <image href={brush} x="-2" y="-36" width="620" height="68" preserveAspectRatio="none" />
          </g>
        </g>
      </svg>
    </div>
  );
}

export default function ManicureLoading({ message }: { message: string }) {
  const stage = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);

  useLayoutEffect(() => {
    if (!ready || !stage.current) return;
    const panels = Array.from(stage.current.querySelectorAll<HTMLElement>('[data-manicure-hand]'));
    const preference = window.matchMedia(reducedMotion);
    let animations: Animation[] = [];
    const stop = () => {
      animations.forEach(animation => animation.cancel());
      animations = [];
    };
    const syncVisibility = () => {
      animations.forEach(animation => {
        if (document.hidden) animation.pause();
        else if (animation.playState === 'paused') animation.play();
      });
    };
    const syncPreference = () => {
      stop();
      if (preference.matches || !stage.current?.animate) return;
      animations = panels.flatMap((panel, index) => animateHand(panel, index * handDuration));
      syncVisibility();
    };
    syncPreference();
    preference.addEventListener('change', syncPreference);
    document.addEventListener('visibilitychange', syncVisibility);
    return () => {
      stop();
      preference.removeEventListener('change', syncPreference);
      document.removeEventListener('visibilitychange', syncVisibility);
    };
  }, [ready]);

  return (
    <main className="manicure-loading">
      <div className="manicure-stage" ref={stage} data-ready={ready || undefined} aria-hidden="true">
        <HandLayers side="left" onLoad={() => setReady(true)} />
        <HandLayers side="right" />
      </div>
      <p className="manicure-status" role="status" aria-atomic="true">{message}</p>
    </main>
  );
}
