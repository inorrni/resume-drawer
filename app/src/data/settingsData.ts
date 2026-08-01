// 원본 dc-script(2099–2135)의 AI 설정(settings) 목업 데이터를 추출.

import type { IconName } from '@/lib/icons'

/** 생성 파라미터 값 (5종). */
export interface Settings {
  temp: number
  topk: number
  thr: number
  tok: number
  rep: number
}

/** 상단 탭 라벨 (기본 '설정'). */
// 실제로 동작하는 탭만 남긴다. 나머지(설정·프롬프트 관리·파라미터 이력·개인정보 & 보안)는
// 아직 목업이라 화면에서 감췄다 — 되살릴 때 아래 주석을 풀면 된다.
export const settingsTabLabels: string[] = [
  // '설정',
  // '프롬프트 관리',
  // '파라미터 이력',
  '연동 서비스',
  // '개인정보 & 보안',
]

/** 생성 파라미터 정의 (range 슬라이더 5행). key는 Settings 키. */
export const paramDefs: {
  key: keyof Settings
  label: string
  sub: string
  min: number
  max: number
  step: number
  ticks: string[]
  hint: string
}[] = [
  {
    key: 'temp',
    label: 'Temperature',
    sub: '창의성과 다양성 조절',
    min: 0,
    max: 1,
    step: 0.1,
    ticks: ['0', '0.5', '1'],
    hint: '낮을수록 사실 기반의 일관된 문장이 생성됩니다.',
  },
  {
    key: 'topk',
    label: 'Top-k (검색 카드 수)',
    sub: '참고할 경험카드 개수',
    min: 1,
    max: 10,
    step: 1,
    ticks: ['1', '5', '10'],
    hint: '많을수록 다양한 근거를 참고하지만 노이즈가 증가할 수 있습니다.',
  },
  {
    key: 'thr',
    label: '유사도 임계값 (Threshold)',
    sub: '관련 카드 선별 기준',
    min: 0,
    max: 1,
    step: 0.05,
    ticks: ['0.00', '0.50', '1.00'],
    hint: '높을수록 관련 있는 카드가 재외되어 정확도가 높아집니다.',
  },
  {
    key: 'tok',
    label: '최대 출력 길이 (토큰)',
    sub: '한 번에 생성할 최대 길이',
    min: 256,
    max: 2048,
    step: 256,
    ticks: ['256', '1024', '2048'],
    hint: '길게 설정할수록 긴 문서를 생성할 수 있습니다.',
  },
  {
    key: 'rep',
    label: '반복 패널티 (Repetition Penalty)',
    sub: '반복되는 표현 억제',
    min: 0.8,
    max: 1.5,
    step: 0.1,
    ticks: ['0.8', '1.0', '1.5'],
    hint: '높을수록 중복을 줄이고 자연스러운 문장을 만듭니다.',
  },
]

/** 생성 옵션 토글 정의 (6종). */
export const genOptDefs: { label: string; desc: string }[] = [
  {
    label: '근거 카드 인용 표시',
    desc: '생성 문장에 사용된 카드 번호를 [C12] 형식으로 표시합니다.',
  },
  { label: '비속어 필터', desc: '부적절한 표현을 자동으로 필터링합니다.' },
  {
    label: '대응 경험 없음 명시',
    desc: "관련 경험이 없을 경우 '보완 필요'를 명시합니다.",
  },
  { label: '문체 일관성 유지', desc: '선택한 문체와 톤을 일관되게 유지합니다.' },
  {
    label: '수치 보완 목록 생성',
    desc: '수치가 부족한 경험카드를 자동으로 목록화합니다.',
  },
  { label: '문장 길이 제한', desc: '너무 긴 문장을 분할하여 가독성을 높입니다.' },
]

/** 생성 옵션 기본값 (마지막만 off). */
export const defaultGenOpts: boolean[] = [true, true, true, true, true, false]

/** 프롬프트 미리보기 라인. */
export const promptLines: string[] = [
  '당신은 자기소개서 작성 도우미입니다.',
  '다음 규칙을 반드시 지켜주세요.',
  '1. 제공된 경험카드의 내용만 사용합니다.',
  '2. 각 문단 끝에 근거 카드 번호를 [C#] 형식으로 표기합니다.',
  "3. 대응 경험이 없는 항목은 '보완 필요'로 표시합니다.",
  '4. 두괄식 문장으로 작성하되, STAR 구조를 따릅니다.',
  '5. 문체는 사용자의 성향 프로필을 반영합니다.',
  '...',
]

/** 테스트 실행 경험카드 칩. */
export const testChips: string[] = [
  'C12 아키텍처 설계 경험',
  'C38 AWS 마이그레이션',
  'C55 성능 개선 경험',
]

/** 설정 가이드 항목. */
export const guideItems: {
  icon: IconName
  title: string
  l1: string
  l2: string
}[] = [
  {
    icon: 'thermo',
    title: 'Temperature',
    l1: '낮게: 사실적, 일관된 문장',
    l2: '높게: 창의적, 다양한 표현',
  },
  {
    icon: 'listIcon',
    title: 'Top-k',
    l1: '3~5개 추천',
    l2: '너무 많으면 관련 없는 내용이 포함될 수 있어요.',
  },
  {
    icon: 'target',
    title: 'Threshold',
    l1: '0.7 이상 권장',
    l2: '낮을수록 덜 관련된 카드가 포함될 수 있어요.',
  },
]

/** 도움말 링크. */
export const helpLinks: { icon: IconName; label: string }[] = [
  { icon: 'guide', label: '프롬프트 작성 가이드' },
  { icon: 'wand', label: '파라미터 조정 팁' },
  { icon: 'qa', label: '자주 묻는 질문' },
]

/** 생성 파라미터 기본값. */
export const defaultSettings: Settings = {
  temp: 0.3,
  topk: 4,
  thr: 0.75,
  tok: 1024,
  rep: 1.1,
}
