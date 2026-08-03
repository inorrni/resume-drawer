import type { ReactNode } from 'react'

// 원본 목업(dc-script)의 ic{} 인라인 SVG 세트를 이관.
// 각 아이콘은 고유 size/stroke를 가지며 viewBox는 24x24 고정.
// stroke 계열이 기본, fill 계열은 fill:true.

const P = (d: string) => <path key={d} d={d} />
const C = (cx: number, cy: number, r: number) => (
  <circle key={`c${cx}-${cy}-${r}`} cx={cx} cy={cy} r={r} />
)
const R = (x: number, y: number, w: number, h: number, r: number) => (
  <rect key={`r${x}-${y}-${w}-${h}`} x={x} y={y} width={w} height={h} rx={r} />
)

interface IconDef {
  size: number
  sw: number
  fill?: boolean
  body: ReactNode
}

const DEFS = {
  // 2026-08-03 파비콘·OG 와 브랜드 마크를 2단 서랍장으로 통일. 되살릴 수 있게 기존 레이어(스택) 글리프를 남겨 둔다.
  // logo: { size: 22, sw: 1.7, body: <>{P('M4 8l8-4 8 4-8 4-8-4z')}{P('M4 8v8l8 4 8-4V8')}{P('M4 12l8 4 8-4')}</> },
  logo: { size: 22, sw: 1.7, body: <>{R(4, 3.5, 16, 17, 2.5)}{P('M4 12h16')}{P('M10 7.9h4')}{P('M10 16.4h4')}</> },
  home: { size: 19, sw: 1.7, body: <>{P('M3 11l9-7 9 7')}{P('M5 10v9a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-9')}</> },
  layers: { size: 19, sw: 1.7, body: <>{P('M12 3l9 5-9 5-9-5 9-5z')}{P('M3 13l9 5 9-5')}{P('M3 17l9 5 9-5')}</> },
  check: { size: 19, sw: 1.7, body: <>{C(12, 12, 9)}{P('M8.5 12l2.5 2.5 4.5-5')}</> },
  file: { size: 19, sw: 1.7, body: <>{P('M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z')}{P('M14 3v5h5')}{P('M8.5 13h7')}{P('M8.5 17h5')}</> },
  fileChart: { size: 19, sw: 1.7, body: <>{P('M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z')}{P('M14 3v5h5')}{P('M9 17v-3')}{P('M12.5 17v-5')}{P('M16 17v-2')}</> },
  fileEdit: { size: 19, sw: 1.7, body: <>{P('M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h4')}{P('M14 3v5h5')}{P('M18.5 13.5l3 3L17 21l-3 .5.5-3z')}</> },
  gear: { size: 19, sw: 1.6, body: <>{C(12, 12, 3)}{P('M19.4 13.5a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.9 1.2V21a2 2 0 0 1-4 0v-.1a1.7 1.7 0 0 0-2.9-1.2l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0-1.2-2.9H3a2 2 0 0 1 0-4h.1a1.7 1.7 0 0 0 1.2-2.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 2.9-1.2V3a2 2 0 0 1 4 0v.1a1.7 1.7 0 0 0 2.9 1.2l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-1.2 2.9V12a1.7 1.7 0 0 0 1.2 1.5z')}</> },
  search: { size: 20, sw: 1.8, body: <>{C(11, 11, 7)}{P('M21 21l-4.3-4.3')}</> },
  bell: { size: 20, sw: 1.7, body: <>{P('M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9')}{P('M13.7 21a2 2 0 0 1-3.4 0')}</> },
  bellSm: { size: 13, sw: 1.9, body: <>{P('M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9')}{P('M13.7 21a2 2 0 0 1-3.4 0')}</> },
  chevDown: { size: 18, sw: 1.9, body: P('M6 9l6 6 6-6') },
  chevL: { size: 18, sw: 1.9, body: P('M15 18l-6-6 6-6') },
  chevR: { size: 18, sw: 1.9, body: P('M9 18l6-6-6-6') },
  info: { size: 17, sw: 1.7, body: <>{C(12, 12, 9)}{P('M12 11.5v4.5')}{P('M12 8h.01')}</> },
  expand: { size: 18, sw: 1.8, body: <>{P('M8 3H5a2 2 0 0 0-2 2v3')}{P('M16 3h3a2 2 0 0 1 2 2v3')}{P('M21 16v3a2 2 0 0 1-2 2h-3')}{P('M3 16v3a2 2 0 0 0 2 2h3')}</> },
  close: { size: 18, sw: 1.9, body: <>{P('M18 6L6 18')}{P('M6 6l12 12')}</> },
  send: { size: 17, sw: 1.8, body: <>{P('M22 2L11 13')}{P('M22 2l-7 20-4-9-9-4z')}</> },
  spark: { size: 18, sw: 1.7, body: <>{P('M12 3v4')}{P('M12 17v4')}{P('M3 12h4')}{P('M17 12h4')}{P('M6.5 6.5l2.5 2.5')}{P('M15 15l2.5 2.5')}{P('M17.5 6.5L15 9')}{P('M9 15l-2.5 2.5')}</> },
  upload: { size: 22, sw: 1.7, body: <>{P('M12 15V3')}{P('M7 8l5-5 5 5')}{P('M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4')}</> },
  fileSm: { size: 16, sw: 1.7, body: <>{P('M13 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z')}{P('M13 3v5h5')}</> },
  plus: { size: 16, sw: 1.9, body: <>{P('M12 5v14')}{P('M5 12h14')}</> },
  starSm: { size: 14, sw: 0, fill: true, body: P('M12 2l2.9 6.3 6.9.7-5.2 4.6 1.5 6.8L12 17.8 5.9 20.4l1.5-6.8L2.2 9l6.9-.7z') },
  docSearch: { size: 16, sw: 1.7, body: <>{C(11, 11, 6)}{P('M20 20l-3.5-3.5')}</> },
  target: { size: 16, sw: 1.7, body: <>{C(12, 12, 8)}{C(12, 12, 3.5)}</> },
  fb: { size: 16, sw: 1.7, body: P('M21 15a2 2 0 0 1-2 2H8l-4 4V5a2 2 0 0 1 2-2h13a2 2 0 0 1 2 2z') },
  pen: { size: 16, sw: 1.7, body: <>{P('M12 20h9')}{P('M16.5 3.5l4 4L7 21l-4 1 1-4z')}</> },
  qa: { size: 16, sw: 1.7, body: <>{C(12, 12, 9)}{P('M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.8.4-1 .8-1 1.7')}{P('M12 17h.01')}</> },
  guide: { size: 17, sw: 1.7, body: <>{P('M4 5a2 2 0 0 1 2-2h13v14H6a2 2 0 0 0-2 2z')}{P('M4 19a2 2 0 0 1 2-2h13')}{P('M9 8h6')}</> },
  shield: { size: 22, sw: 1.7, body: <>{P('M12 3l7 3v5c0 4.5-3 7.6-7 9-4-1.4-7-4.5-7-9V6z')}{P('M9 12l2 2 4-4')}</> },
  rag: { size: 22, sw: 1.7, body: <>{P('M12 3l1.7 4.3L18 9l-4.3 1.7L12 15l-1.7-4.3L6 9l4.3-1.7z')}{P('M18.5 14l.5 1.5 1.5.5-1.5.5-.5 1.5-.5-1.5L16.5 16l1.5-.5z')}</> },
  cardGen: { size: 22, sw: 1.7, body: <>{P('M4 6h16v12H4z')}{P('M4 10h16')}{P('M8 14h5')}</> },
  stamp: { size: 20, sw: 1.7, body: <>{P('M15 11V8.5a3 3 0 0 0-6 0V11')}{P('M6 11h12v3a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2z')}{P('M5 20h14')}</> },
  folder: { size: 16, sw: 1.7, body: P('M3 7a1 1 0 0 1 1-1h3l1.5 1.5H20a1 1 0 0 1 1 1V17a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z') },
  folderBig: { size: 40, sw: 1.3, body: P('M4 8a1.5 1.5 0 0 1 1.5-1.5h4L11.5 8.5H18.5A1.5 1.5 0 0 1 20 10V17a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17z') },
  trash: { size: 16, sw: 1.7, body: <>{P('M4 7h16')}{P('M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2')}{P('M6 7l1 13a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-13')}</> },
  box: { size: 17, sw: 1.7, body: <>{P('M4 8l8-4 8 4v8l-8 4-8-4z')}{P('M4 8l8 4 8-4')}{P('M12 12v8')}</> },
  users: { size: 17, sw: 1.7, body: <>{C(9, 8, 3)}{P('M3.5 19a5.5 5.5 0 0 1 11 0')}{P('M16.5 6.2a3 3 0 0 1 0 5.6')}{P('M18.5 19a5.5 5.5 0 0 0-3-5')}</> },
  msg: { size: 17, sw: 1.7, body: P('M21 14a2 2 0 0 1-2 2H8l-4 4V5a2 2 0 0 1 2-2h13a2 2 0 0 1 2 2z') },
  tip: { size: 15, sw: 1.7, body: <>{P('M9 18h6')}{P('M10 21h4')}{P('M12 3a6 6 0 0 0-4 10.5c.6.6 1 1.3 1 2.1h6c0-.8.4-1.5 1-2.1A6 6 0 0 0 12 3z')}</> },
  more: { size: 18, sw: 0, fill: true, body: <>{C(12, 5, 1.6)}{C(12, 12, 1.6)}{C(12, 19, 1.6)}</> },
  bookmark: { size: 16, sw: 1.7, body: P('M6 3h12v18l-6-4-6 4z') },
  funnel: { size: 16, sw: 1.7, body: P('M3 5h18l-7 8v6l-4-2v-4z') },
  wand: { size: 16, sw: 1.7, body: <>{P('M5 19l9-9')}{P('M13 6l2 2')}{P('M16 3l.7 1.8L18.5 5.5l-1.8.7L16 8l-.7-1.8L13.5 5.5l1.8-.7z')}</> },
  barChart: { size: 15, sw: 1.7, body: <>{P('M4 20h16')}{P('M7 20v-6')}{P('M12 20V6')}{P('M17 20v-9')}</> },
  won: { size: 16, sw: 1.7, body: <>{P('M4 6l3 12 3-9 3 9 3-12')}{P('M3 11h18')}</> },
  gps: { size: 16, sw: 1.7, body: <>{C(12, 12, 4)}{P('M12 3v3')}{P('M12 18v3')}{P('M3 12h3')}{P('M18 12h3')}</> },
  history: { size: 17, sw: 1.7, body: <>{C(12, 12, 8)}{P('M12 8v4l3 1.6')}{P('M4 5v3h3')}</> },
  download: { size: 17, sw: 1.7, body: <>{P('M12 4v10')}{P('M8 11l4 4 4-4')}{P('M5 19h14')}</> },
  eye: { size: 17, sw: 1.7, body: <>{P('M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7z')}{C(12, 12, 3)}</> },
  mail: { size: 15, sw: 1.6, body: <>{P('M3 6h18v12H3z')}{P('M3 7l9 6 9-6')}</> },
  phone: { size: 15, sw: 1.6, body: P('M4 4h4l2 5-3 2a12 12 0 0 0 6 6l2-3 5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 2 6a2 2 0 0 1 2-2z') },
  link: { size: 15, sw: 1.6, body: <>{P('M9 15l6-6')}{P('M11 6l1-1a3.5 3.5 0 0 1 5 5l-1 1')}{P('M13 18l-1 1a3.5 3.5 0 0 1-5-5l1-1')}</> },
  cal: { size: 15, sw: 1.6, body: <>{P('M4 6h16v15H4z')}{P('M4 10h16')}{P('M8 3v4')}{P('M16 3v4')}</> },
  pinSm: { size: 15, sw: 1.6, body: <>{P('M12 21s7-6 7-11a7 7 0 0 0-14 0c0 5 7 11 7 11z')}{C(12, 10, 2.5)}</> },
  grip: { size: 14, sw: 0, fill: true, body: <>{C(9, 6, 1.5)}{C(15, 6, 1.5)}{C(9, 12, 1.5)}{C(15, 12, 1.5)}{C(9, 18, 1.5)}{C(15, 18, 1.5)}</> },
  heart: { size: 16, sw: 1.7, body: P('M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10z') },
  refresh: { size: 16, sw: 1.7, body: <>{P('M4 9a8 8 0 0 1 13-3l2 2')}{P('M20 15a8 8 0 0 1-13 3l-2-2')}{P('M19 4v4h-4')}{P('M5 20v-4h4')}</> },
  flag: { size: 16, sw: 1.7, body: <>{P('M5 21V4')}{P('M5 5h11l-2 3 2 3H5')}</> },
  reset: { size: 16, sw: 1.7, body: <>{P('M4 9a8 8 0 1 1-1 4')}{P('M4 4v5h5')}</> },
  scan: { size: 16, sw: 1.7, body: <>{P('M4 7V5a1 1 0 0 1 1-1h2')}{P('M17 4h2a1 1 0 0 1 1 1v2')}{P('M20 17v2a1 1 0 0 1-1 1h-2')}{P('M7 20H5a1 1 0 0 1-1-1v-2')}{P('M4 12h16')}</> },
  listIcon: { size: 15, sw: 1.7, body: <>{P('M8 6h13')}{P('M8 12h13')}{P('M8 18h13')}{P('M3.5 6h.01')}{P('M3.5 12h.01')}{P('M3.5 18h.01')}</> },
  alignIcon: { size: 15, sw: 1.7, body: <>{P('M4 6h16')}{P('M4 12h10')}{P('M4 18h13')}</> },
  quote: { size: 15, sw: 1.7, body: <>{P('M10 8v5a2 2 0 0 1-2 2H5V9a1 1 0 0 1 1-1z')}{P('M19 8v5a2 2 0 0 1-2 2h-3V9a1 1 0 0 1 1-1z')}</> },
  undo: { size: 15, sw: 1.7, body: <>{P('M9 8L5 12l4 4')}{P('M5 12h9a4 4 0 0 1 0 8h-2')}</> },
  redo: { size: 15, sw: 1.7, body: <>{P('M15 8l4 4-4 4')}{P('M19 12h-9a4 4 0 0 0 0 8h2')}</> },
  copy: { size: 15, sw: 1.7, body: <>{P('M9 9h9v11H9z')}{P('M6 15H4V4h11v2')}</> },
  thermo: { size: 16, sw: 1.7, body: P('M14 14V5a2 2 0 0 0-4 0v9a3.5 3.5 0 1 0 4 0z') },
  compare: { size: 15, sw: 1.7, body: <>{P('M7 4v16')}{P('M17 4v16')}{P('M7 8H3')}{P('M21 8h-4')}{P('M7 16H3')}{P('M21 16h-4')}</> },
} satisfies Record<string, IconDef>

export type IconName = keyof typeof DEFS

interface IconProps {
  name: IconName
  size?: number
  className?: string
}

/** 원본 ic{}를 대체하는 아이콘 컴포넌트. size 미지정 시 아이콘 고유 크기 사용. */
export function Icon({ name, size, className }: IconProps) {
  const def: IconDef = DEFS[name]
  const filled = def.fill === true
  const dim = size ?? def.size
  return (
    <svg
      width={dim}
      height={dim}
      viewBox="0 0 24 24"
      fill={filled ? 'currentColor' : 'none'}
      stroke={filled ? 'none' : 'currentColor'}
      strokeWidth={def.sw}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      {def.body}
    </svg>
  )
}
