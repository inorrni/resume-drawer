import type { IconName } from '@/lib/icons'
import type { CalEvent, CalView, NavKey } from '@/types'

// 원본 dc-script에 인라인돼 있던 목업 데이터를 추출. (Home 범위)

/** 사이드바 서랍 네비 정의 (원본 navDef). */
export const navDef: { key: NavKey; label: string; icon: IconName }[] = [
  { key: 'home', label: '마이 서랍', icon: 'home' },
  // 2026-08-03: 'AI 경험카드 관리' → '경험카드 관리'(요청).
  { key: 'cards', label: '경험카드 관리', icon: 'layers' },
  { key: 'jobs', label: '공고 탐색', icon: 'check' },
  { key: 'resume', label: '나 프로파일 | 이력서', icon: 'file' },
  { key: 'trait', label: '성향 분석 | 내 프로파일', icon: 'fileChart' },
  { key: 'match', label: '매칭/자소서 | 자소서', icon: 'fileEdit' },
  // 2026-08-03: 메뉴명 'AI 설정' → '설정'(요청). 이 화면은 AI 파라미터만이 아니라
  // 공고 수집 연동 조건도 다룬다 — 'AI 설정'이라는 이름이 실제 내용보다 좁았다.
  { key: 'settings', label: '설정', icon: 'gear' },
]

/** 캘린더 서브뷰 세그먼트 (원본 calDef). */
export const calDef: { key: CalView; label: string }[] = [
  { key: 'day', label: '일간' },
  { key: 'timeline', label: '타임라인' },
  { key: 'week', label: '주간' },
  { key: 'month', label: '월간' },
]

/** 주간 헤더 요일 (원본 days). 강조 인덱스 = 2 (수). */
export const weekDayLabels: { day: string; dow: string }[] = [
  { day: '8', dow: '월' },
  { day: '9', dow: '화' },
  { day: '10', dow: '수' },
  { day: '11', dow: '목' },
  { day: '12', dow: '금' },
  { day: '13', dow: '토' },
  { day: '14', dow: '일' },
]

/** 캘린더 이벤트 (원본 evData).
 *  이미 rd_events 실쿼리로 대체돼 아무 데서도 쓰지 않는다. 2026-08-03 에 CalEvent 가
 *  날짜 기반(id·date·allDay)으로 바뀌면서 타입이 맞지 않아 주석 처리했다. */
// export const evData: CalEvent[] = [
//   { title: '삼성SDS 1차 면접', time: '10:00 - 11:30', day: 1, s: 10, e: 11.5, cl: 'green' },
//   { title: '스터디', time: '17:00 - 18:30', day: 0, s: 17, e: 18.5, cl: 'blue' },
//   { title: '이력서 수정', time: '12:00 - 13:00', day: 2, s: 12, e: 13, cl: 'beige' },
//   { title: '현대자동차 코딩 테스트', time: '14:00 - 16:00', day: 3, s: 14, e: 16, cl: 'dgreen' },
//   { title: '자소서 작성', time: '15:00 - 17:00', day: 4, s: 15, e: 17, cl: 'beige' },
//   { title: '네이버 서류 발표', time: '11:00', day: 5, s: 11, e: 11.75, cl: 'yellow', bell: true },
// ]

/** 캘린더 하단 범례. */
// 원본 범례 — 실제로 고를 수 있는 색(5종)과 라벨·색이 둘 다 어긋나 있었다.
// (예: '면접'을 베이지색으로 적어 뒀지만 폼에서 면접을 베이지로 넣을 이유가 없다.)
// 2026-08-03: 색 하나에 의미 하나를 붙이고, **폼의 색 선택지와 범례가 같은 표**를 쓰게 바꿨다.
// export const calLegend: { label: string; color: string }[] = [
//   { label: '공고', color: '#6f8f66' },
//   { label: '지원', color: '#8b9bd4' },
//   { label: '면접', color: '#cdae7d' },
//   { label: '개인 일정', color: '#e2c94e' },
// ]

/** 일정 색 → 의미. 일정 추가 폼의 선택지와 캘린더 범례가 이 표 하나를 본다. */
export const EVENT_LABELS: Record<CalEvent['cl'], string> = {
  green: '면접',
  dgreen: '서류·지원',
  beige: '설명회·상담',
  blue: '개인 일정',
  yellow: '마감·알림',
}

/** 지원 현황 요약 (원래 공고 탐색 좌측 탭이던 진행 단계). rd_applications
 *  배선 전이라 목업 수치 — 홈의 다른 요약 카드(추천 공고·데이터 분포)와 같은 성격. */
export const applicationStages: {
  label: string
  count: number
  bg: string
  fg: string
}[] = [
  { label: '지원서 제출', count: 32, bg: '#eeece4', fg: '#6a675e' },
  { label: '서류 검토', count: 28, bg: '#faf1d8', fg: '#a07d2c' },
  { label: '면접', count: 18, bg: '#e4e9f5', fg: '#4a5a8a' },
  { label: '최종 합격', count: 6, bg: '#e6efe1', fg: '#3a5a40' },
  { label: '불합격', count: 12, bg: '#f6e2dd', fg: '#b0553f' },
]

/** 추천 공고 (원본 jobs). */
export const jobs: {
  name: string
  role: string
  meta: string
  match: number
  isNew: boolean
  logo: string
  bg: string
}[] = [
  { name: '삼성전자', role: '소프트웨어 개발자 (신입)', meta: '서울 · 신입 · D-12', match: 87, isNew: true, logo: 'S', bg: '#1428A0' },
  { name: '현대자동차', role: 'SW 개발 (모빌리티)', meta: '울산 · 경력 3년+ · D-8', match: 82, isNew: false, logo: 'H', bg: '#002C5F' },
  { name: '네이버', role: '백엔드 개발자', meta: '분당 · 경력 2년+ · D-5', match: 78, isNew: false, logo: 'N', bg: '#03C75A' },
]

/** 작성 중 문서 (원본 docs). */
export const docs: { name: string; pct: number }[] = [
  { name: '이력서_개발자_v3.md', pct: 75 },
  { name: '자소서_삼성SDS.md', pct: 45 },
  { name: '포트폴리오_2024.md', pct: 30 },
]

/** 메모 보드 (원본 memoDef). */
export const memos: {
  title: string
  body: string
  date: string
  bg: string
  bd: string
}[] = [
  { title: '아이디어', body: 'AI 기반 경험 추출 후 자동 정리 기능 구상하기', date: '07.08', bg: '#fbf1c4', bd: '#eddc8c' },
  { title: '포트폴리오 경로', body: 'https://github.com/ikim/resume-drawer', date: '07.07', bg: '#dde8d1', bd: '#c2d3b1' },
  { title: '면접 준비', body: '기술 질문 정리 + 예상 질문 리스트업', date: '07.06', bg: '#f3e6cf', bd: '#e3cea6' },
]

/** 최근 추가 파일 (원본 recentFiles). */
export const recentFiles: { name: string; time: string }[] = [
  { name: '업무기록_2024상반기.md', time: '오늘 10:32' },
  { name: '프로젝트_회고_정리.md', time: '어제 21:15' },
]

/** 데이터 분포 도넛 (원본 dl). */
export const dataDistribution: {
  label: string
  pct: number
  n: number
  color: string
}[] = [
  { label: '경험/프로젝트', pct: 38, n: 94, color: '#3a5a40' },
  { label: '학습/기술', pct: 24, n: 59, color: '#7d9b76' },
  { label: '자기이해/성향', pct: 18, n: 45, color: '#a9c19f' },
  { label: '기타 활동', pct: 12, n: 30, color: '#cbccc2' },
  { label: '기타', pct: 8, n: 20, color: '#e4e4dd' },
]

/** AI 어시스턴트 빠른 실행 (원본 quickDef): label · icon · 자동응답. */
export const quickActions: { label: string; icon: IconName; reply: string }[] = [
  { label: '전체 문서 검색', icon: 'docSearch', reply: '총 248개 항목에서 검색합니다. 어떤 키워드를 찾아드릴까요?' },
  { label: '나에게 맞는 공고 찾아줘', icon: 'target', reply: '매칭도 상위 공고예요 — 삼성전자 87%, 현대자동차 82%, 네이버 78%. 자세히 볼까요?' },
  { label: '이력서 피드백 해줘', icon: 'fb', reply: '이력서_개발자_v3.md를 분석했어요. 강점은 프로젝트 경험, 보완점은 정량 성과 지표예요.' },
  { label: '자소서 초안 작성 도와줘', icon: 'pen', reply: '어떤 공고 기준으로 작성할까요? 삼성SDS 자소서 초안을 추천드려요.' },
  { label: '면접 예상 질문 만들어줘', icon: 'qa', reply: '삼성SDS 기술면접 예상 질문 5개를 준비했어요. 시작할까요?' },
]

/** 오늘의 일정 (원본 todaySchedule). */
export const todaySchedule: { time: string; label: string }[] = [
  { time: '10:00', label: '삼성SDS 1차 면접' },
  { time: '14:00', label: '현대자동차 코딩 테스트' },
  { time: '17:00', label: '스터디 모임' },
]

/** 이벤트 색상 → CSS 문자열 (원본 CL). */
export const EVENT_STYLES: Record<
  CalEvent['cl'],
  { bg: string; border: string; text: string; dot: string }
> = {
  green: { bg: '#dfe8d6', border: '#6f8f66', text: '#33502f', dot: '#6f8f66' },
  dgreen: { bg: '#cbd9c0', border: '#4f6f48', text: '#2c4531', dot: '#4f6f48' },
  beige: { bg: '#f3e6cf', border: '#cdae7d', text: '#7a5f34', dot: '#cdae7d' },
  blue: { bg: '#dbe1f0', border: '#8b9bd4', text: '#3c4a80', dot: '#8b9bd4' },
  yellow: { bg: '#fbf1c4', border: '#e2c94e', text: '#7c6a1e', dot: '#e2c94e' },
}
