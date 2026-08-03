// 캘린더 4개 뷰가 함께 쓰는 날짜·시간 계산.
//
// 2026-08-03 에 일정이 요일 기반에서 **실제 날짜 기반**으로 바뀌면서 생겼다.
// 같은 계산(주 시작일·YYYY-MM-DD·격자 시간 범위)을 네 파일이 각자 하면 반드시 어긋난다.

import type { CalEvent } from '@/types'

/** 로컬 기준 YYYY-MM-DD. `toISOString()` 은 UTC 로 밀려 하루 어긋난다 — 쓰지 않는다. */
export const ymd = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/** YYYY-MM-DD → Date(로컬 0시). */
export const parseYmd = (s: string) => {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, (m ?? 1) - 1, d ?? 1)
}

/** 0=월 .. 6=일. JS 의 getDay()(0=일)를 이 프로젝트 규약으로 옮긴다. */
export const weekdayOf = (d: Date) => (d.getDay() + 6) % 7

/** 그 날짜가 속한 주의 월요일. */
export const startOfWeek = (d: Date) => {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  x.setDate(x.getDate() - weekdayOf(x))
  return x
}

export const addDays = (d: Date, n: number) => {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  x.setDate(x.getDate() + n)
  return x
}

const DOW = ['일', '월', '화', '수', '목', '금', '토']
/** "8월 3일 (일)" */
export const fmtDayLabel = (d: Date) =>
  `${d.getMonth() + 1}월 ${d.getDate()}일 (${DOW[d.getDay()]})`

/** 09:00 / 13:30 — 소수부 .5 는 30분. */
export const fmtHour = (h: number) =>
  `${String(Math.floor(h)).padStart(2, '0')}:${h % 1 ? '30' : '00'}`

// ── 시간 격자 ────────────────────────────────────────────────
// 원본은 09~18시 고정이라 저녁 설명회·주말 일정을 넣어도 격자 밖으로 나갔다.
// 기본 08~22 로 넓히고, 그 밖의 일정이 있으면 그 일정까지 격자를 늘린다(2026-08-03 요청).
export const DEFAULT_START = 8
export const DEFAULT_END = 22
export const ROW_H = 36 // 1시간 높이(px). 15시간을 한 화면에 담으려고 48 → 36.

/** 표시할 시간 범위. 종일 일정은 격자에 그리지 않으므로 계산에서 뺀다. */
export function gridRange(events: CalEvent[]): { start: number; end: number } {
  const timed = events.filter((e) => !e.allDay)
  const start = Math.min(DEFAULT_START, ...timed.map((e) => Math.floor(e.s)))
  const end = Math.max(DEFAULT_END, ...timed.map((e) => Math.ceil(e.e)))
  return { start, end }
}

export const gridHours = (start: number, end: number) =>
  Array.from({ length: end - start + 1 }, (_, i) => start + i)
