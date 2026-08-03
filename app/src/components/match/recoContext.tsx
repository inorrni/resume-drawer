import { createContext, useContext, useState, type ReactNode } from 'react'
import type { CardMatch, Citation } from '@/api/match'

// 자소서 화면이 계산한 **추천 근거 경험(EF5 결과)** 을 우측 패널이 함께 보기 위한 통로.
//
// 왜 컨텍스트인가: 우측 패널(MatchAside)은 MatchView 의 자식이 아니라 App.tsx 가 나란히 그리는
// 형제다. 그래서 프롭으로 내려줄 길이 없다. 추천 목록·선택 상태는 MatchView 가 주인이고
// (초안 생성에 그대로 쓰인다), 패널은 그것을 **보여 주고 체크만 토글**한다.
//
// 값은 MatchView 가 `publish()` 로 밀어 넣는다 — 패널이 같은 질의를 다시 돌리면
// 문항 선택 상태를 두 곳에서 관리하게 되고, 그러면 "문항에 맞춰 추천되는지"를 확인할 수 없다.

export interface RecoState {
  matches: CardMatch[]
  /** 초안 근거로 체크된 카드 id */
  picked: string[]
  /** 기준 문항 표시용 라벨 (없으면 문항 미선택) */
  questionLabel: string | null
  /** 문항에서 뽑은 매칭 키워드 */
  terms: string[]
  loading: boolean
  /** 0건·오류 사유 */
  message: string | null
  /**
   * 현재 초안이 인용한 카드([C1] …). 2026-08-03 추가 —
   * 본문의 `[C1]` 이 어느 경험카드인지 목록에서 바로 보이게 하려고 패널까지 흘려보낸다.
   */
  citations: Citation[]
  onTogglePick?: (id: string) => void
}

export const emptyReco: RecoState = {
  matches: [],
  picked: [],
  questionLabel: null,
  terms: [],
  loading: false,
  message: null,
  citations: [],
}

const Ctx = createContext<{ reco: RecoState; publish: (r: RecoState) => void }>({
  reco: emptyReco,
  publish: () => {},
})

export function MatchRecoProvider({ children }: { children: ReactNode }) {
  const [reco, setReco] = useState<RecoState>(emptyReco)
  return <Ctx.Provider value={{ reco, publish: setReco }}>{children}</Ctx.Provider>
}

export const useReco = () => useContext(Ctx)
