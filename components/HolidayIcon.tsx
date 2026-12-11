import { useId, type ReactNode } from 'react';
import type { HolidayId } from '../utils/vietnameseHolidays';

const art = {
  newYear: ['#ffe48a', '#e18b15', '#fdf3db'],
  tet: ['#ff6552', '#b8112c', '#fbe8e6'],
  valentine: ['#ff8bb7', '#ce1953', '#fbe6ef'],
  women: ['#efa1dc', '#a42a8c', '#f8e8f4'],
  hungKings: ['#ffcf7a', '#a85b29', '#faeee0'],
  reunification: ['#fc5a43', '#b50d26', '#fce9e3'],
  labor: ['#a7dbff', '#316ba7', '#e7f1fb'],
  children: ['#70e7db', '#188b93', '#e4f5f2'],
  national: ['#fa603d', '#ac1327', '#fce8e4'],
  midAutumn: ['#ffdf80', '#c66d26', '#fcf0db'],
  vietnameseWomen: ['#ff9aa2', '#c74868', '#fbe9eb'],
  halloween: ['#ffbe51', '#da5418', '#fcecd9'],
  teachers: ['#80b4ff', '#4846ab', '#eaeafa'],
  christmasEve: ['#fff0a6', '#d59725', '#fcf2db'],
  christmas: ['#65daa0', '#19754e', '#e6f3e9'],
  newYearEve: ['#abacff', '#6b41b7', '#eeebfa'],
} satisfies Record<HolidayId, [string, string, string]>;

export function holidayTint(id: HolidayId) {
  return art[id][2];
}

const highlight = '#fff';
const gold = '#ffe585';

function illustration(id: HolidayId, fill: string): ReactNode {
  switch (id) {
    case 'tet':
      return (
        <>
          <rect x="5" y="2" width="14" height="20" rx="2.5" fill={fill} />
          <path d="M5 5q7 6 14 0v2q-7 6-14 0Z" fill={gold} />
          <circle cx="12" cy="13" r="3.4" fill="#ffcb55" />
          <path d="m12 10.5 1 1.5 1.7 1-1.7 1-1 1.5-1-1.5-1.7-1 1.7-1Z" fill="#b83b24" />
          <path d="M7 10v8" stroke={highlight} opacity=".35" strokeLinecap="round" />
        </>
      );
    case 'valentine':
      return (
        <>
          <path d="M12 21C9 19 2 14 2 8.5a5.2 5.2 0 0 1 10-2 5.2 5.2 0 0 1 10 2C22 14 15 19 12 21Z" fill={fill} />
          <path d="M4.9 8.6c0-1.7 1-2.7 2.4-3" stroke="#ffe0ec" strokeWidth="1.6" strokeLinecap="round" />
        </>
      );
    case 'women':
    case 'vietnameseWomen':
      return (
        <>
          <path d="M11 21c1-4-.3-8 2-12" stroke="#347a53" strokeWidth="2" strokeLinecap="round" />
          <path d="M12 19c-4 0-6-2-7-5 4 0 6 2 7 5Zm0 0c4-3 6-3 8-4-1 4-4 5-8 4Z" fill="#68ac72" />
          <path d="M6 4c3 0 4 1 6 3 1-3 2-4 4-5 2 1 3 5 2 8-1 5-9 6-11 1-1-2-1-5-1-7Z" fill={fill} />
          <path d="M8 6c1 0 3 1 4 3" stroke={highlight} opacity=".55" strokeLinecap="round" />
        </>
      );
    case 'national':
    case 'reunification':
      return (
        <>
          <path d="M4 3v19" stroke="#94603b" strokeWidth="1.7" strokeLinecap="round" />
          <path d="M4 4c5-4 11 3 18 0v12c-7 3-13-4-18 0Z" fill={fill} />
          <path d="m13 6.4 1.1 3.3 3.5.1-2.8 2.1 1 3.3-2.8-2.1-2.8 1.5 1-3-2.8-2.4 3.5.4Z" fill="#ffde57" />
          <path d="M5.6 5c4-2 7 0 10 1" stroke={highlight} opacity=".4" strokeLinecap="round" />
        </>
      );
    case 'midAutumn':
      return (
        <>
          <path d="M12 2v3m0 14v3" stroke="#b26931" strokeWidth="1.6" strokeLinecap="round" />
          <ellipse cx="12" cy="12" rx="9" ry="7" fill={fill} />
          <path d="M12 5c-5 1-5 12 0 14m0-14c5 1 5 12 0 14" fill="none" stroke="#ffe9a4" strokeWidth="1.4" />
          <path d="M8 4h8v2H8zm0 14h8v2H8z" fill="#983e29" />
        </>
      );
    case 'halloween':
      return (
        <>
          <path d="M12 7q0-4 4-4" stroke="#478548" strokeWidth="2" strokeLinecap="round" />
          <path d="M12 7c-6-3-10 1-10 6 0 6 5 8 10 7 5 1 10-1 10-7 0-5-4-9-10-6Z" fill={fill} />
          <path d="M6 12c0-2 1-3 3-4" stroke="#ffe2a5" strokeWidth="1.5" strokeLinecap="round" />
          <path d="m7 14 2-3 2 3zm6 0 2-3 2 3zm-6 2h10q-2 4-5 3-3 0-5-3Z" fill="#77351d" />
        </>
      );
    case 'christmas':
      return (
        <>
          <path d="M10 18h4v4h-4z" fill="#a56237" />
          <path d="m12 3 5 7h-2l5 5h-3l4 5H3l4-5H4l5-5H7Z" fill={fill} />
          <path d="m12 1 .7 1.7 1.8.2-1.4 1.3.4 1.8L12 5l-1.5 1 .4-1.8-1.4-1.3 1.8-.2Z" fill={gold} />
          <circle cx="9" cy="11" r="1.2" fill={gold} />
          <circle cx="15.5" cy="14" r="1.3" fill="#ff8290" />
          <circle cx="8" cy="17" r="1.3" fill="#a6eff9" />
        </>
      );
    case 'christmasEve':
      return (
        <>
          <path d="M12 3a9.5 9.5 0 1 0 9 14A9 9 0 0 1 12 3Z" fill={fill} />
          <path d="M7 8a7 7 0 0 0-2 6" stroke={highlight} opacity=".65" strokeWidth="1.4" strokeLinecap="round" />
          <path d="m17 3 1.2 3.5L22 8l-3.8 1.2L17 13l-1.2-3.8L12 8l3.8-1.5Z" fill="#f7ad4b" />
        </>
      );
    case 'hungKings':
      return (
        <>
          <path d="m2 9 10-6 10 6v2H2zm2 9h16v3H4z" fill={fill} />
          <path d="M6 11h2v7H6zm5 0h2v7h-2zm5 0h2v7h-2z" fill="#da9558" />
          <path d="M5 9h14" stroke="#ffe0ae" strokeLinecap="round" />
          <circle cx="12" cy="7" r="1.2" fill={gold} />
        </>
      );
    case 'labor':
      return (
        <>
          <path d="m13 11 2.4 2.5-8 8a2 2 0 0 1-2.8-2.8Z" fill="#ce804f" />
          <path d="m6 7 3.8-4a2 2 0 0 1 2.8 0l7 6.6a2 2 0 0 1 0 2.8l-2 2.1-2.5-2.4-2.3 1.9-2.2-2.2 1.3-2-2-1.8-1.4 1.4Z" fill={fill} />
          <path d="m11 4.5 6.5 6" stroke="#e7f5ff" strokeLinecap="round" opacity=".8" />
        </>
      );
    case 'children':
      return (
        <>
          <rect x="4" y="9" width="16" height="12" rx="2" fill={fill} />
          <rect x="3" y="8" width="18" height="4" rx="1.5" fill="#5dcfc6" />
          <path d="M10.5 8h3v13h-3z" fill={gold} />
          <path d="M12 8C5 9 5 2 9 3c2 .5 3 5 3 5Zm0 0c7 1 7-6 3-5-2 .5-3 5-3 5Z" fill="#ffb762" />
          <path d="M5 10h4" stroke={highlight} opacity=".65" strokeLinecap="round" />
        </>
      );
    case 'teachers':
      return (
        <>
          <path d="M2 5c3-2 7-2 10 1 3-3 7-3 10-1v14c-4-1-7 0-10 2-3-2-6-3-10-2Z" fill={fill} />
          <path d="M4 6c3-1 5 0 8 2 3-2 5-3 8-2v10c-3 0-6 1-8 3-2-2-5-3-8-3Z" fill="#fff2cf" />
          <path d="M12 8v10m-6-8 4 1m4 0 4-1m-12 3 4 1m4 0 4-1" stroke="#ae8ec0" strokeLinecap="round" />
        </>
      );
    case 'newYear':
      return (
        <>
          <path d="M5 4h14v16H5z" fill={fill} />
          <rect x="4" y="5" width="16" height="15" rx="3" fill={fill} />
          <path d="M5 9h14v8a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2Z" fill="#fff3d7" />
          <path d="M8 3v4m8-4v4" stroke="#b76435" strokeWidth="2" strokeLinecap="round" />
          <path d="m10 12 2-1v6" fill="none" stroke="#ad6128" strokeWidth="1.7" strokeLinecap="round" />
        </>
      );
    case 'newYearEve':
      return (
        <>
          <circle cx="11" cy="13" r="8.5" fill={fill} />
          <path d="M11 7v6l3 2" fill="none" stroke="#fff4ff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          <path d="m19 2 1 2.8L23 6l-3 1-1 3-1-3-3-1 3-1.2Z" fill={gold} />
          <path d="M5.5 12q0-3 3-4.5" stroke={highlight} opacity=".45" strokeLinecap="round" />
        </>
      );
  }
}

export function HolidayIcon({ id, className }: { id: HolidayId; className?: string }) {
  const gradientId = useId();
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" className={className}>
      <defs>
        <linearGradient id={gradientId} x1="0%" y1="0%" x2="80%" y2="100%">
          <stop stopColor={art[id][0]} />
          <stop offset="1" stopColor={art[id][1]} />
        </linearGradient>
      </defs>
      {illustration(id, `url(#${gradientId})`)}
    </svg>
  );
}
