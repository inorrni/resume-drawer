import type { IconName } from '@/lib/icons'

// 원본 dc-script의 공고 탐색(jobs) 목업 데이터를 추출. 원시값만 보관하고
// 스타일(로고/뱃지/링 conic-gradient 등)은 컴포넌트에서 계산한다.

/** 매칭 점수 → 링 색상 (원본 ringCol). */
export function ringColor(score: number): string {
  return score >= 70 ? '#4f8a54' : score >= 40 ? '#7c93c0' : '#c47a6a'
}

/** 공고 목록 한 행 (원본 rowsDef/allRows). */
export interface JobRow {
  title: string
  sub: string
  tags: string[]
  cname: string
  cbg: string
  cfg: string
  cinit: string
  date: string
  status: string
  ndate: string
  nlabel: string
  score: number
}

export const allRows: JobRow[] = [
  { title: '백엔드 개발자', sub: '(신입/경력)', tags: ['Java', 'Spring', 'MySQL'], cname: '삼성SDS', cbg: '#3a4aa0', cfg: '#fff', cinit: 'SDS', date: '2024.07.11', status: '서류 검토', ndate: '2024.07.18', nlabel: '서류 결과 발표', score: 87 },
  { title: '데이터 분석가', sub: '', tags: ['Python', 'SQL', 'Tableau'], cname: '네이버', cbg: '#03C75A', cfg: '#fff', cinit: 'N', date: '2024.07.10', status: '면접', ndate: '2024.07.17', nlabel: '1차 면접', score: 82 },
  { title: '프론트엔드 개발자', sub: '', tags: ['React', 'TypeScript', 'Redux'], cname: '카카오', cbg: '#FEE500', cfg: '#3a2e00', cinit: 'k', date: '2024.07.09', status: '서류 검토', ndate: '2024.07.16', nlabel: '서류 결과 발표', score: 78 },
  { title: 'AI/ML 엔지니어', sub: '', tags: ['Python', 'PyTorch', 'ML'], cname: '토스', cbg: '#3182F6', cfg: '#fff', cinit: 'T', date: '2024.07.08', status: '면접', ndate: '2024.07.15', nlabel: '코딩 테스트', score: 76 },
  { title: '클라우드 엔지니어', sub: '', tags: ['AWS', 'Terraform', 'Linux'], cname: '우아한형제들', cbg: '#2AC1BC', cfg: '#fff', cinit: '우', date: '2024.07.07', status: '지원서 제출', ndate: '', nlabel: '', score: 74 },
  { title: 'iOS 개발자', sub: '', tags: ['Swift', 'iOS', 'Xcode'], cname: '당근', cbg: '#FF6F0F', cfg: '#fff', cinit: '당', date: '2024.07.06', status: '최종 합격', ndate: '2024.07.20', nlabel: '최종 합격 통보', score: 91 },
  { title: '제품기획자 (PO)', sub: '', tags: ['기획', '분석', '커뮤니케이션'], cname: '라인플러스', cbg: '#06C755', cfg: '#fff', cinit: 'L', date: '2024.07.05', status: '불합격', ndate: '', nlabel: '', score: 55 },
  { title: '보안 엔지니어', sub: '', tags: ['SecOps', '네트워크', '보안'], cname: 'LG CNS', cbg: '#A50034', cfg: '#fff', cinit: 'LG', date: '2024.07.04', status: '서류 검토', ndate: '2024.07.12', nlabel: '서류 결과 발표', score: 72 },
]

// 좌측 리스트의 진행단계 탭(지원서 제출/서류 검토/…)은 rd_jobs 에 없는
// 지원(applications) 축이라 마이 서랍의 "지원 현황" 요약으로 이동했다.
// → src/data/mockData.ts 의 applicationStages.
// 필터바·페이지네이션도 하드코딩 상수를 버리고 rd_jobs 실데이터에서 계산한다(JobsView).

/** 지도 클러스터 버블 (원본 mapClusters). */
export interface MapCluster {
  n: string
  top: string
  left: string
  size: number
  bg: string
}

export const mapClusters: MapCluster[] = [
  { n: '23', top: '30%', left: '30%', size: 54, bg: '#2f4a35' },
  { n: '15', top: '38%', left: '56%', size: 46, bg: '#5a8a5f' },
  { n: '11', top: '50%', left: '40%', size: 40, bg: '#6f9b6a' },
  { n: '8', top: '30%', left: '74%', size: 36, bg: '#7ba374' },
  { n: '8', top: '50%', left: '20%', size: 34, bg: '#7ba374' },
  { n: '9', top: '64%', left: '28%', size: 34, bg: '#8fae86' },
  { n: '9', top: '55%', left: '80%', size: 34, bg: '#8fae86' },
  { n: '7', top: '72%', left: '54%', size: 32, bg: '#9fb897' },
]

/** 지도 단일 핀 (원본 mapPins). */
export interface MapPin {
  top: string
  left: string
}

export const mapPins: MapPin[] = [
  { top: '44%', left: '68%' },
  { top: '60%', left: '46%' },
]

/** 맞춤 추천 공고 카드 (원본 recJobs). */
export interface RecJob {
  name: string
  bg: string
  fg: string
  init: string
  role: string
  tags: string[]
  m: number
}

export const recJobs: RecJob[] = [
  { name: '현대자동차', bg: '#002C5F', fg: '#fff', init: '현', role: '자동차 소프트웨어 개발자 (경력)', tags: ['C++', 'AUTOSAR', 'Linux'], m: 88 },
  { name: 'LG에너지솔루션', bg: '#A50034', fg: '#fff', init: 'LG', role: '데이터 사이언티스트', tags: ['Python', 'SQL', 'ML'], m: 85 },
  { name: '카카오뱅크', bg: '#FEE500', fg: '#3a2e00', init: 'k', role: '백엔드 개발자', tags: ['Kotlin', 'Spring', 'AWS'], m: 84 },
]

/** 매칭 분포 (도넛 + 범례 공용, 원본 md). pct=비중%, n=건수. */
export interface MatchSeg {
  label: string
  pct: number
  n: number
  color: string
}

export const matchLegend: MatchSeg[] = [
  { label: '높음 (70% 이상)', pct: 35, n: 45, color: '#3a5a40' },
  { label: '보통 (40~70%)', pct: 45, n: 58, color: '#7d9b76' },
  { label: '낮음 (40% 미만)', pct: 20, n: 25, color: '#cbccc2' },
]

/** 기업 리포트 (원본 companyReports). rating=별점(0~5). */
export interface CompanyReport {
  name: string
  bg: string
  fg: string
  init: string
  rating: number
  m: number
}

export const companyReports: CompanyReport[] = [
  { name: '삼성SDS', bg: '#3a4aa0', fg: '#fff', init: 'SDS', rating: 3, m: 87 },
  { name: '네이버', bg: '#03C75A', fg: '#fff', init: 'N', rating: 4, m: 82 },
]

/** 챗 패널 최근 일정 (원본 jobSchedule). d=날짜, t=시각, l=내용, c=바 색. */
export interface JobScheduleItem {
  d: string
  t: string
  l: string
  c: string
}

export const jobSchedule: JobScheduleItem[] = [
  { d: '07.17 (수)', t: '14:00', l: '네이버 1차 면접', c: '#8b9bd4' },
  { d: '07.18 (목)', t: '10:00', l: '삼성SDS 서류 발표', c: '#6f8f66' },
  { d: '07.20 (토)', t: '13:00', l: '당근 최종 합격 발표', c: '#5a8a5f' },
]

/** 미니 캘린더 범례 (원본 jobCalLegend). */
export const jobCalLegend: { label: string; color: string }[] = [
  { label: '서류 발표', color: '#6f8f66' },
  { label: '면접', color: '#8b9bd4' },
  { label: '최종 결과', color: '#4f6f48' },
  { label: '기타 일정', color: '#cbccc2' },
]

/** 챗 패널 빠른 질문 칩 (원본 jobChips). */
export const jobChips: { label: string; icon: IconName }[] = [
  { label: 'AI/ML 관련 공고 찾아줘', icon: 'docSearch' },
  { label: '서울 소재 백엔드 개발자 공고', icon: 'target' },
  { label: '연봉 4,000 이상 공고 추천', icon: 'won' },
  { label: '매칭 점수 높은 공고만 보여줘', icon: 'starSm' },
]
