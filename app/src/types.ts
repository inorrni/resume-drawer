// 원본 목업 상태 객체(dc-script)에서 뽑은 UI 타입.

/** 사이드바 서랍 네비 키 (원본 navDef). */
export type NavKey =
  | 'home'
  | 'cards'
  | 'jobs'
  | 'resume'
  | 'trait'
  | 'match'
  | 'settings'

/** 홈 캘린더 서브뷰 (원본 state.cal). */
export type CalView = 'day' | 'timeline' | 'week' | 'month'

/** AI 어시스턴트 채팅 메시지. */
export interface ChatMsg {
  role: 'user' | 'assistant'
  text: string
}

/** 캘린더 이벤트 색상 키 (원본 CL 팔레트). */
export type EventColor = 'green' | 'dgreen' | 'beige' | 'blue' | 'yellow'

/** 주간/일간 배치용 원시 이벤트 (원본 evData). */
export interface CalEvent {
  title: string
  time: string
  day: number // 0=월 ... 6=일
  s: number // 시작 시각 (소수 = 30분)
  e: number // 종료 시각
  cl: EventColor
  bell?: boolean
}
