import type { IconName } from '@/lib/icons'

// 원본 dc-script의 성향 분석(trait) 목업 데이터를 추출. raw 값만 보관하고
// 색/위치 등 파생 스타일은 뷰(TraitView)에서 계산한다.

/** 성향 탭 라벨 (원본 traitTabs). 기본값 '성향 프로파일'. */
export const traitTabLabels = [
  '성향 프로파일',
  '상세 분석',
  '성향 히스토리',
  '비교 분석',
] as const

export type TraitTab = (typeof traitTabLabels)[number]

/** 레이더 차트 축 (원본 axes). */
export const axes = [
  '성취지향',
  '문제해결',
  '협업/소통',
  '정서안정',
  '유연성',
  '분석적 사고',
  '책임감',
  '학습지향',
]

/** 나의 점수 (원본 mine). axes와 동일 인덱스. */
export const mine = [82, 76, 64, 58, 71, 79, 86, 68]

/** 평균(전체) (원본 avg). */
export const avg = [66, 64, 62, 60, 65, 67, 69, 63]

/** 100분위 지표 행 (원본 trDef → traitRows). adj는 -5~+5 보정값. */
export interface TraitRow {
  name: string
  sub: string
  score: number
  adj: number
  icon: IconName
}
export const traitRows: TraitRow[] = [
  { name: '성취지향', sub: '목표 달성, 성과 추구', score: 82, adj: 2, icon: 'target' },
  { name: '문제해결', sub: '논리적 문제 정의 및 해결', score: 76, adj: 1, icon: 'check' },
  { name: '협업/소통', sub: '타인과의 협력, 의사소통', score: 64, adj: 0, icon: 'users' },
  { name: '정서안정', sub: '스트레스 관리, 감정 조절', score: 58, adj: -1, icon: 'heart' },
  { name: '유연성', sub: '변화 적응, 열린 사고', score: 71, adj: 1, icon: 'refresh' },
  { name: '분석적 사고', sub: '데이터 기반 사고, 판단', score: 79, adj: 2, icon: 'barChart' },
  { name: '주도성', sub: '자발적 행동, 리더십', score: 74, adj: 1, icon: 'flag' },
  { name: '책임감', sub: '신뢰, 약속 이행, 완결성', score: 86, adj: 3, icon: 'shield' },
  { name: '학습지향', sub: '지속적 학습, 성장 추구', score: 68, adj: 0, icon: 'guide' },
  { name: '창의성', sub: '새로운 아이디어, 혁신', score: 61, adj: -1, icon: 'tip' },
]

/** 보정 스케일 눈금 (원본 scaleNums). -5 ~ +5. */
export const scaleNums = [-5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5]

/** 강점 / 보완 Top 3 (원본 strengthTop / improveTop). */
export interface TopItem {
  name: string
  s: number
  r: string
}
export const strengthTop: TopItem[] = [
  { name: '책임감', s: 86, r: '상위 14%' },
  { name: '성취지향', s: 82, r: '상위 18%' },
  { name: '분석적 사고', s: 79, r: '상위 21%' },
]
export const improveTop: TopItem[] = [
  { name: '정서안정', s: 58, r: '하위 42%' },
  { name: '창의성', s: 61, r: '하위 39%' },
  { name: '협업/소통', s: 64, r: '하위 36%' },
]

/** 산출 근거 / 판단 / 결과물 블록 (원본 basisBlocks). */
export interface BasisBlock {
  name: string
  score: number
  adj: string
  ok: boolean
  geun: string
  pan: string
  gyeol: string
}
export const basisBlocks: BasisBlock[] = [
  {
    name: '성취지향',
    score: 82,
    adj: '+2',
    ok: true,
    geun: '프로젝트 리드 경험 다수, 목표 설정 및 성과 달성 사례 빈도 높음',
    pan: '목표 달성 의지가 매우 높고, 계획 후 실행 및 성과 창출 능력이 뛰어남',
    gyeol: '높은 성취동기로 도전적 목표 부여 시 우수한 성과 창출 기대',
  },
  {
    name: '정서안정',
    score: 58,
    adj: '-1',
    ok: false,
    geun: '고강도 업무 경험에서의 스트레스 지표, 감정 표현 빈도 분석',
    pan: '일반적 안정 수준이나, 스트레스 상황에서 감정 기복이 다소 있음',
    gyeol: '회복 루틴과 정서 관리 전략 보완 시 안정성 향상 가능',
  },
  {
    name: '창의성',
    score: 61,
    adj: '-1',
    ok: false,
    geun: '아이디어 제안 빈도, 새로운 시도 경험, 독창성 관련 평가',
    pan: '기존 방식 개선에는 강하나, 완전히 새로운 관점 제안은 평균 수준',
    gyeol: '다양한 자극과 브레인스토밍 경험 확대 시 창의적 발상 향상 기대',
  },
]

/** 성향 해석 가이드 행 (원본 guideRows). */
export interface GuideRow {
  icon: IconName
  low: string
  high: string
}
export const guideRows: GuideRow[] = [
  { icon: 'target', low: '의욕 저하, 목표 회피', high: '도전적, 목표 달성 지향' },
  { icon: 'flag', low: '소극적, 결정 회피', high: '적극적, 리더십 발휘' },
  { icon: 'refresh', low: '고집 강함, 변화 저항', high: '적응력 높음, 유연한 사고' },
]

/** 챗봇 빠른 질문 칩 (원본 traitChips). */
export interface TraitChip {
  label: string
  icon: IconName
}
export const traitChips: TraitChip[] = [
  { label: '나의 강점은 무엇인가요?', icon: 'target' },
  { label: '보완이 필요한 성향은?', icon: 'heart' },
  { label: '성향 점수를 높이는 방법 알려줘', icon: 'barChart' },
  { label: '이 결과는 어떻게 해석하나요?', icon: 'qa' },
]

/** 근거 파일 (원본 evidenceFiles). color는 fileSm 아이콘 색. */
export interface EvidenceFile {
  name: string
  date: string
  color: string
}
export const evidenceFiles: EvidenceFile[] = [
  { name: '프로젝트_리딩경험.md', date: '2024.07.10', color: '#8a877d' },
  { name: '성과평가_2023.md', date: '2024.07.08', color: '#8a877d' },
  { name: '강점검사_결과.pdf', date: '2024.07.05', color: '#d14b3d' },
  { name: '동료피드백_요약.md', date: '2024.06.28', color: '#8a877d' },
  { name: '성격검사_BIG5.pdf', date: '2024.06.20', color: '#d14b3d' },
]
