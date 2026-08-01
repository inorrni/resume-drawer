// 자유양식 자소서의 기본 항목 4개 — 문항 프리셋.
//
// 출처: `docs/사전조사/자유양식 자소서.md` (지원동기 · 직무역량 및 경험 · 강점 및 차별화 포인트 · 입사 후 포부).
// 공고가 문항을 주지 않는 자유양식에서는 붙여넣을 문항이 없으므로, 이 4개로 시작할 수 있게 한다.
//
// `question` 문구는 그대로 `questionTerms()` 에 들어가 EF5 매칭 키워드가 된다. 그래서
//  · 상투어(지원·회사·직무·역량·목표 = questionTerms 의 STOP)만 남지 않게 항목 고유어를 반드시 넣고,
//  · 숫자·활용형처럼 뜻 없는 토큰이 나오지 않게 어미를 다듬었다.
// 뽑힌 키워드는 어떤 카드도 덮지 못하면 "보완 필요"로 올라오므로 잡음이 섞이면 안 된다.
// 연차(1~3년·5년 이상) 같은 작성 지침은 문항 문구가 아니라 EF6 의 항목 가이드
// (`supabase/functions/_shared/coverletterItems.ts`)가 갖고 있다.

export interface CoverLetterItem {
  key: string
  /** 목록·버튼에 쓰는 짧은 이름 */
  label: string
  /** 문항 전문 — `rd_application_artifacts.question_text` 로 저장된다. */
  question: string
  maxChars: number
}

export const coverLetterItems: CoverLetterItem[] = [
  {
    key: 'motive',
    label: '지원동기',
    question:
      '지원동기 — 이 기업에 관심을 둔 계기, 기업의 비전·가치관과 본인 가치관의 접점, 기여하고 싶은 영역을 서술해 주세요.',
    maxChars: 800,
  },
  {
    key: 'competency',
    label: '직무역량 및 경험',
    question:
      '직무역량 및 경험 — 직무와 관련된 프로젝트, 담당 역할, 문제 해결 방식, 정량 성과, 키운 역량을 서술해 주세요.',
    maxChars: 800,
  },
  {
    key: 'strength',
    label: '강점 및 차별화 포인트',
    question:
      '강점 및 차별화 포인트 — 직무와 연결된 강점, 그 강점이 발휘된 위기·제약 상황과 대응, 결과를 서술해 주세요.',
    maxChars: 800,
  },
  {
    key: 'ambition',
    label: '입사 후 포부',
    question:
      '입사 후 포부 — 단기와 중장기 목표, 기업의 방향에 대한 기여와 성장 계획을 서술해 주세요.',
    maxChars: 800,
  },
]
