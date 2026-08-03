import type { IconName } from '@/lib/icons'

// 매칭/자소서(match) 화면의 **정적 자원만** 남긴 파일.
//
// 원래 여기 있던 목업 도메인 데이터(문항 6개·진행현황·매칭점수 86점·매칭 키워드·추천 경험 5장)는
// 실배선으로 대체되어 삭제했다 — 문항은 `rd_application_artifacts`, 매칭 점수·키워드·근거 카드는
// EF5 `match-cards`(RPC `rd_match_cards`)에서 온다. 남은 것은 탭 라벨·상태 색상·챗 문구다.

/**
 * 상단 밑줄 탭 라벨 (원본 matchTabs).
 *
 * 2026-08-02: **`매칭 리포트`·`자소서 초안` 두 탭을 뺐다.** 둘 다 클릭하면 "준비 중입니다"만
 * 나왔는데, 정작 그 내용은 **이미 `문항 목록` 탭 안에 3열로 다 들어 있다** —
 * 2열이 자소서 초안 에디터이고 3열이 AI 매칭 리포트다. 탭을 눌러 빈 화면을 보게 만들 이유가 없다.
 * 남긴 `최종 문서` 는 진짜로 없는 화면이다(문항별로 저장한 글을 한 번에 모아 보는 자리).
 *
 * 라벨도 역할이 드러나게 바꿨다 — `문항 목록`→`문항별 작성`, `최종 문서`→`전체 보기`.
 * 두 탭이 **"하나씩 쓴다 / 모아서 본다"** 로 읽혀야 왜 나뉘어 있는지가 설명 없이 전달된다.
 *
 * 원본 — 되살릴 때 아래로 되돌린다.
 * export const matchTabLabels = ['문항 목록', '매칭 리포트', '자소서 초안', '최종 문서'] as const
 */
export const matchTabLabels = ['문항별 작성', '전체 보기'] as const

export type MatchTab = (typeof matchTabLabels)[number]

/** 문항 진행 상태 색상. 상태값 자체는 저장 분량에서 파생한다(MatchView.qStatus). */
export const statusColors: Record<string, string> = {
  '완료': '#3a5a40',
  '작성 중': '#4a5a8a',
  '미작성': '#9a978d',
}

/** 챗봇 빠른 질문 칩 (원본 chatChips). */
export interface MatchChatChip {
  label: string
  icon: IconName
}
export const chatChips: MatchChatChip[] = [
  { label: '이 문항의 핵심 포인트는?', icon: 'target' },
  { label: '더 좋은 표현으로 다듬어줘', icon: 'wand' },
  { label: '구체적인 성과 수치 예시', icon: 'barChart' },
  { label: '면접 질문 예상해줘', icon: 'qa' },
  { label: '맞춤법/문법을 검점해줘', icon: 'check' },
]

/** 자소서 작성 TIP (원본 writeTips). */
export const writeTips: string[] = [
  'STAR 기법을 활용해 구체적으로 작성해보세요.',
  '성과는 수치로 표현하면 신뢰도가 높아집니다.',
  '기업이 원하는 역량 키워드를 자연스럽게 포함해보세요.',
]

/** 추천 표현 (원본 recPhrases). */
export const recPhrases: string[] = [
  '"이를 통해 ~할 수 있었습니다."',
  '"결과적으로 ~라는 성과를 달성했습니다."',
  '"이 경험은 ~ 역량 향상에 큰 도움이 되었습니다."',
]
