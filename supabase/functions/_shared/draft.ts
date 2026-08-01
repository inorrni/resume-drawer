// EF6 초안 후처리 — LLM 응답을 "본문 / 보완 필요"로 가르고 인용을 검증한다.
//
// 별도 모듈로 뺀 이유: 여기가 EF6 에서 가장 틀리기 쉬운 부분인데(모델 출력이 매번 다르다),
// 함수 본문 안에 있으면 LLM 을 실제로 호출해야만 검증할 수 있다.
// 분리해 두면 `deno test scripts/draft-test.ts` 로 LLM 0콜 회귀 테스트가 된다.

/** 본문과 "보완 필요" 목록을 가르는 구분선. 산문에 우연히 나올 수 없는 형태로 고른다. */
export const SPLIT = '===보완필요==='

export interface SplitResult {
  draft: string
  supplement: string[]
  /** 모델이 구분선을 실제로 출력했는지(안 했으면 보완 목록을 신뢰할 수 없다). */
  hadSplit: boolean
}

/**
 * 코드블록 껍데기를 벗기고 구분선으로 가른다.
 * 구분선이 없으면 전체를 본문으로 보고 `hadSplit:false` 로 알린다(호출자가 note 를 남긴다).
 */
export function splitDraft(raw: string): SplitResult {
  const text = raw.replace(/```(?:markdown|md)?/gi, '').trim()
  const idx = text.indexOf(SPLIT)
  const draft = (idx >= 0 ? text.slice(0, idx) : text).trim()
  const tail = idx >= 0 ? text.slice(idx + SPLIT.length) : ''

  const supplement = tail
    .split('\n')
    .map((l) => l.replace(/^[-*•]\s*/, '').trim())
    // 모델이 "없음"·"해당 없습니다" 로 채우는 경우가 있다 — 항목이 아니므로 버린다.
    .filter((l) => l && !/^없(음|습니다)/.test(l) && !/^해당\s*없/.test(l))

  return { draft, supplement, hadSplit: idx >= 0 }
}

export interface CiteResult {
  draft: string
  /** 본문에서 실제로 쓰인 카드 번호(1-based, 오름차순). */
  used: number[]
  /** 존재하지 않는 번호를 가리켜 제거한 인용 수. */
  bogus: number
}

/**
 * `[C#]` 인용을 검증한다. 카드 수를 넘는 번호(=환각)는 **본문에서 제거**한다 —
 * 남겨두면 근거가 있는 것처럼 보이는데 역추적이 불가능하다.
 */
export function verifyCitations(draft: string, cardCount: number): CiteResult {
  const used = new Set<number>()
  let bogus = 0
  const out = draft
    .replace(/\[C(\d+)\]/g, (m, n) => {
      const i = Number(n)
      if (i >= 1 && i <= cardCount) {
        used.add(i)
        return m
      }
      bogus++
      return ''
    })
    // 인용을 지운 자리에 남는 공백을 정리(문단 끝 공백·빈 줄 3연속).
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()

  return { draft: out, used: [...used].sort((a, b) => a - b), bogus }
}
