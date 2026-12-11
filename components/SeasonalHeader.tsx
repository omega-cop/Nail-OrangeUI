import { useEffect, useId, useState, type CSSProperties } from 'react';
import { vietnamHeaderClock, type HeaderSeason } from '../utils/headerSeason';
import '../styles/seasonal-header.css';

const flakes = [
  [9, 4, 8, -3], [19, 7, 12, -7], [30, 3, 10, -6], [41, 6, 11, -9],
  [55, 4, 8, -5], [66, 8, 13, -3], [78, 4, 10, -8], [89, 6, 12, -10], [98, 3, 9, -4],
];

const fireworks = [
  { x: 77, y: 32, tubeX: 99, color: '#ffe69a', tilt: -16, paint: '#5362a4', delay: '0s', scale: 0.93 },
  { x: 112, y: 21, tubeX: 119, color: '#ffb7d0', tilt: 4, paint: '#b34367', delay: '.29s', scale: 0.76 },
  { x: 142, y: 31, tubeX: 139, color: '#fff6de', tilt: 16, paint: '#267e78', delay: '.48s', scale: 0.58 },
];

const rays = [0, 36, 72, 108, 144, 180, 216, 252, 288, 324];

function Snowman() {
  const id = useId();
  const snow = `${id}-snow`;
  const hat = `${id}-hat`;
  const scarf = `${id}-scarf`;
  return (
    <svg viewBox="0 0 64 72" className="seasonal-snowman" fill="none">
      <defs>
        <radialGradient id={snow} cx=".32" cy=".25" r=".78">
          <stop stopColor="#fff" /><stop offset=".64" stopColor="#f2fbff" /><stop offset="1" stopColor="#b4cddd" />
        </radialGradient>
        <linearGradient id={hat} x2="1" y2="1">
          <stop stopColor="#5d6279" /><stop offset="1" stopColor="#212b44" />
        </linearGradient>
        <linearGradient id={scarf} x2="1" y2="1">
          <stop stopColor="#f27b70" /><stop offset=".55" stopColor="#d23d4e" /><stop offset="1" stopColor="#97233c" />
        </linearGradient>
      </defs>
      <ellipse cx="32" cy="68" rx="26" ry="3.5" fill="#31334c" opacity=".22" />
      <path d="m16 50-10-5m3 1-3-5m43 8 9-6m-4 3 5-1" stroke="#a76847" strokeWidth="1.5" strokeLinecap="round" />
      <ellipse cx="32" cy="53" rx="20" ry="16" fill={`url(#${snow})`} />
      <circle cx="32" cy="32" r="15" fill={`url(#${snow})`} />
      <path d="M18 43c5 2 19 3 27-2l2 5c-2 5-23 7-30 2Z" fill={`url(#${scarf})`} />
      <path d="M39 46c8 0 12 9 10 15l-7 1c2-7-1-12-5-13" fill={`url(#${scarf})`} />
      <path d="m43 59 5-1" stroke="#ffb199" strokeWidth=".8" strokeLinecap="round" />
      <g transform="rotate(-13 31 17)">
        <path d="M21 19v-9c0-5 19-5 19 0v9Z" fill={`url(#${hat})`} />
        <path d="M21 15q9 2 19 0v4q-10 2-19 0Z" fill={`url(#${scarf})`} />
        <ellipse cx="30" cy="20" rx="14" ry="2.8" fill={`url(#${hat})`} />
        <path d="M24 9q5-1 9-.7" stroke="#b9bad0" strokeOpacity=".6" strokeWidth=".9" strokeLinecap="round" />
      </g>
      <ellipse cx="22" cy="34" rx="2.5" ry="1.3" fill="#f5a5a4" opacity=".65" />
      <ellipse cx="40" cy="34" rx="2.5" ry="1.3" fill="#f5a5a4" opacity=".65" />
      <circle cx="26" cy="30" r="1.35" fill="#384353" /><circle cx="36" cy="30" r="1.35" fill="#384353" />
      <path d="M31 32q5 0 10 3-6 2-11-.4Z" fill="#ee9250" />
      <path d="M31 32.6q4 0 7 1" stroke="#ffd795" strokeWidth=".7" strokeLinecap="round" />
      <path d="M27 37q4 3 7 .5" stroke="#435463" strokeWidth="1" strokeLinecap="round" />
      <circle cx="30" cy="54" r="1.3" fill="#758499" /><circle cx="30" cy="59" r="1.3" fill="#758499" />
    </svg>
  );
}

function NewYearArt() {
  const id = useId();
  const gold = `${id}-gold`;
  return (
    <svg viewBox="0 0 154 78" className="seasonal-art" fill="none">
      <defs>
        <linearGradient id={gold} x2="0" y2="1">
          <stop stopColor="#fff6ca" /><stop offset=".58" stopColor="#ffe18b" /><stop offset="1" stopColor="#edaa48" />
        </linearGradient>
      </defs>
      {fireworks.map(({ x, y, tubeX, color, tilt, paint, delay, scale }) => (
        <g key={x}>
          <g transform={`translate(${tubeX} 74) rotate(${tilt})`}>
            <path d="M-4-1v-13q4-3 8 0v13q-4 3-8 0Z" fill={paint} stroke="#db9b52" strokeWidth=".55" />
            <path d="M-3-13v10" stroke="#fff5da" opacity=".5" />
            <path d="m0-11 2 3-2 3-2-3Z" fill={`url(#${gold})`} />
            <ellipse cy="-14" rx="4" ry="1.6" fill="#f1bd64" />
            <ellipse cy="-14.2" rx="2.7" ry=".7" fill="#773f46" />
          </g>
          <g transform={`translate(${tubeX} 60)`} style={{ '--launch-x': `${x - tubeX}px`, '--launch-y': `${y - 60}px` } as CSSProperties}>
            <g className="seasonal-launch" style={{ animationDelay: delay }}>
              <path d="M0 0v6" stroke={color} strokeWidth="1" strokeLinecap="round" opacity=".62" />
              <circle r="1.4" fill={color} />
            </g>
          </g>
          <g transform={`translate(${x} ${y}) scale(${scale})`} stroke={color} fill={color}>
            <g className="seasonal-burst" style={{ animationDelay: delay }}>
              {rays.map((angle, index) => (
                <g key={angle} transform={`rotate(${angle})`}>
                  <path d={index % 2 ? 'M0-9v-6' : 'M0-8v-10'} strokeWidth="1.15" strokeLinecap="round" />
                  <circle cy={index % 2 ? -19 : -23} r=".9" stroke="none" />
                </g>
              ))}
            </g>
          </g>
        </g>
      ))}
      <text x="150" y="57" textAnchor="end" fill={`url(#${gold})`} className="seasonal-new-year-greeting">
        Happy New Year!
      </text>
    </svg>
  );
}

const blossoms = [
  [25, 39, 0.68], [40, 22, 0.9], [52, 36, 0.58], [62, 32, 1],
  [82, 14, 0.73], [96, 18, 0.95], [109, 30, 0.7], [125, 22, 0.65], [134, 36, 0.9],
];
const buds = [[17, 43], [28, 29], [48, 24], [56, 17], [73, 21], [106, 13], [119, 29], [140, 25], [143, 37]];
const envelopes = [[51, 37, -11], [92, 29, 8], [122, 45, -6]];
const petals = [0, 72, 144, 216, 288];
const branches = 'M150 77C131 62 111 49 81 43S45 32 25 40 M116 53Q101 29 84 23L82 14 M106 47Q85 40 63 32Q53 26 40 22 M86 42Q64 39 51 37 M126 60Q128 41 143 36 M100 36Q108 24 125 22 M61 34Q55 23 56 17 M84 24Q93 18 106 13 M131 48Q136 34 140 25';

function ApricotBranch() {
  const id = useId();
  const branch = `${id}-wood`;
  const flower = `${id}-petal`;
  const red = `${id}-envelope`;
  return (
    <svg viewBox="0 0 154 78" className="seasonal-art seasonal-apricot" fill="none">
      <defs>
        <linearGradient id={branch} x2="0.82" y2="1">
          <stop stopColor="#e4a057" /><stop offset=".6" stopColor="#a35d45" /><stop offset="1" stopColor="#643329" />
        </linearGradient>
        <linearGradient id={flower} x2=".55" y2="1">
          <stop stopColor="#fff6bc" /><stop offset=".53" stopColor="#ffda67" /><stop offset="1" stopColor="#da8a32" />
        </linearGradient>
        <linearGradient id={red} x2=".75" y2="1">
          <stop stopColor="#ff7361" /><stop offset=".55" stopColor="#d73138" /><stop offset="1" stopColor="#901631" />
        </linearGradient>
      </defs>
      <path d={branches} stroke="#48231e" strokeWidth="3.7" strokeLinecap="round" transform="translate(0 1)" opacity=".42" />
      <path d={branches} stroke={`url(#${branch})`} strokeWidth="2.3" strokeLinecap="round" />
      <path d="M147 74Q123 55 103 49M102 47Q76 41 67 36M61 32Q50 24 43 23" stroke="#f9b45f" strokeWidth=".7" strokeLinecap="round" opacity=".65" />
      {buds.map(([x, y]) => (
        <g key={x} transform={`translate(${x} ${y}) rotate(-28)`}>
          <path d="M0 3q-5-3-2-6Q3-4 2 1Z" fill="#c68143" />
          <ellipse rx="1.8" ry="2.2" cy="-1.5" fill="#fbd77b" />
        </g>
      ))}
      {envelopes.map(([x, y, angle], index) => (
        <g key={x} transform={`translate(${x} ${y}) rotate(${angle})`}>
          <g className="seasonal-envelope" style={{ animationDelay: `-${index * 0.9}s` }}>
            <path d="M0 0v9" stroke="#ffe29b" strokeWidth=".65" />
            <rect x="-4.6" y="8.5" width="9.2" height="13" rx="1.5" fill={`url(#${red})`} stroke="#ffd476" strokeWidth=".65" />
            <path d="M-4.3 11q4.3 3.5 8.6 0M-2.8 19.5v-3" stroke="#ffab79" strokeWidth=".6" />
            <path d="m0 14 1.55 1.85L0 17.7l-1.55-1.85Z" fill="#ffe397" />
          </g>
        </g>
      ))}
      {blossoms.map(([x, y, scale], index) => (
        <g key={x} transform={`translate(${x} ${y}) scale(${scale})`}>
          <g className="seasonal-blossom" style={{ animationDelay: `${index * 115}ms` }}>
            {petals.map(angle => (
              <ellipse key={angle} transform={`rotate(${angle})`} cy="-4" rx="3.15" ry="4.1" fill={`url(#${flower})`} />
            ))}
            <circle r="2.5" fill="#ed9d39" />
            <path d="M-1.7 0h3.4M0-1.7v3.4" stroke="#fff2b0" strokeWidth=".65" strokeLinecap="round" />
          </g>
        </g>
      ))}
    </svg>
  );
}

export function SeasonalDecoration({ season, paused }: { season: HeaderSeason; paused?: boolean }) {
  return (
    <div className="seasonal-header" data-season={season} data-paused={paused || undefined} aria-hidden="true">
      {season === 'christmas' && (
        <>
          <div className="seasonal-snowfall">
            {flakes.map(([x, size, duration, delay], index) => (
              <span key={x} className="seasonal-flake" style={{
                '--flake-x': `${x}%`, '--flake-size': `${size}px`, '--flake-alpha': 0.3 + (index % 4) * 0.12,
                '--flake-rest': `${15 + (index * 23) % 70}%`, animationDuration: `${duration}s`, animationDelay: `${delay}s`,
              } as CSSProperties}>
                <svg viewBox="0 0 12 12" fill="none"><path d="M6 1v10M1.7 3.5l8.6 5m0-5-8.6 5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" /></svg>
              </span>
            ))}
          </div>
          <Snowman />
          <svg viewBox="0 0 320 8" preserveAspectRatio="none" className="seasonal-snowbank">
            <path d="M0 6Q22 4 41 5T82 4t43 0 46 0 46-1 47 0 56-1V8H0Z" fill="#d9e8f3" opacity=".87" />
            <path d="M0 6Q22 4 41 5T82 4t43 0 46 0 46-1 47 0 56-1v2q-18 2-39 2t-40-1-40 1-48 0-51 1-48 0T0 7Z" fill="#fff9f2" />
          </svg>
        </>
      )}
      {season === 'new-year' && <NewYearArt />}
      {season === 'lunar-new-year' && <ApricotBranch />}
    </div>
  );
}

export default function SeasonalHeader() {
  const [season, setSeason] = useState(() => vietnamHeaderClock(new Date()).season);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    let timer: number | undefined;
    function syncClock() {
      window.clearTimeout(timer);
      const hidden = document.visibilityState === 'hidden';
      setPaused(hidden);
      if (hidden) return;
      const clock = vietnamHeaderClock(new Date());
      setSeason(clock.season);
      timer = window.setTimeout(syncClock, Math.max(1, clock.nextMidnight.getTime() - Date.now()));
    }
    syncClock();
    document.addEventListener('visibilitychange', syncClock);
    window.addEventListener('pageshow', syncClock);
    window.addEventListener('focus', syncClock);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', syncClock);
      window.removeEventListener('pageshow', syncClock);
      window.removeEventListener('focus', syncClock);
    };
  }, []);

  return season && <SeasonalDecoration key={season} season={season} paused={paused} />;
}
