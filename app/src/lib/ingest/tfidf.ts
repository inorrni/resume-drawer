// 로컬 인덱스 — 사전 없이 **내 문서 코퍼스에서 학습**하는 TF-IDF 벡터라이저.
//
// 왜 사전이 아니라 이것인가:
//  - 동의어·기술어 사전은 특정 볼트에 손으로 맞춘 것이라 다른 주제 폴더에서 무너진다.
//    TF-IDF는 가중치를 코퍼스에서 얻으므로 어떤 도메인 폴더를 넣어도 동작한다.
//  - 인덱싱·검색이 전부 로컬(브라우저)에서 끝난다 → 원문이 외부로 나가지 않는다.
//    외부 임베딩 API로 전 문서를 벡터화하면 그 자체가 전량 전송이라 취지에 반한다.
//
// 한국어는 형태소 분석기 없이 **음절 2-gram**이 충분히 잘 동작한다(교착어 특성상
// 어미가 붙어도 어간 2-gram이 공유됨). 라틴/숫자는 단어 단위로 자른다.

/** 희소 벡터: term → weight. L2 정규화된 상태로 유지한다. */
export type SparseVec = Map<string, number>

const HANGUL = /[가-힣]+/g
const LATIN = /[a-zA-Z][a-zA-Z0-9_.+-]{1,}/g

/** 문자열 → 특징 토큰 목록(음절 2-gram + 라틴 단어). */
export function tokenize(text: string): string[] {
  const out: string[] = []
  const t = text.normalize('NFC')

  for (const m of t.matchAll(HANGUL)) {
    const w = m[0]
    if (w.length === 1) out.push(w)
    for (let i = 0; i + 2 <= w.length; i++) out.push(w.slice(i, i + 2))
  }
  for (const m of t.matchAll(LATIN)) {
    const w = m[0].toLowerCase()
    if (w.length >= 2) out.push(w)
  }
  return out
}

function countTerms(tokens: string[]): Map<string, number> {
  const tf = new Map<string, number>()
  for (const tk of tokens) tf.set(tk, (tf.get(tk) ?? 0) + 1)
  return tf
}

export interface IndexInput {
  id: string
  /** 본문(정제본). 검색·유사도의 주 재료 */
  text: string
  /** 파일명·제목처럼 신호가 강한 짧은 텍스트. 가중 반복해서 넣는다 */
  boost?: string
  boostWeight?: number
}

/**
 * 코퍼스 전체로 IDF를 학습한 뒤 문서별 L2 정규화 벡터를 만든다.
 * 벡터는 상위 `maxDims`개 차원만 남겨(브라우저 메모리 보호) 다시 정규화한다.
 */
export class LocalIndex {
  readonly idf = new Map<string, number>()
  readonly vectors = new Map<string, SparseVec>()
  private readonly maxDims: number

  constructor(docs: IndexInput[], maxDims = 400) {
    this.maxDims = maxDims
    const tfs = new Map<string, Map<string, number>>()
    const df = new Map<string, number>()

    for (const d of docs) {
      const tokens = tokenize(d.text)
      if (d.boost) {
        const bw = d.boostWeight ?? 3
        const bt = tokenize(d.boost)
        for (let i = 0; i < bw; i++) tokens.push(...bt)
      }
      const tf = countTerms(tokens)
      tfs.set(d.id, tf)
      for (const term of tf.keys()) df.set(term, (df.get(term) ?? 0) + 1)
    }

    const n = docs.length || 1
    for (const [term, d] of df) {
      // 전 문서에 나오는 토큰(조사·흔한 2-gram)은 가중치가 0에 수렴한다.
      this.idf.set(term, Math.log((n + 1) / (d + 1)) + 1)
    }

    for (const [id, tf] of tfs) this.vectors.set(id, this.buildVec(tf))
  }

  private buildVec(tf: Map<string, number>): SparseVec {
    const scored: [string, number][] = []
    for (const [term, c] of tf) {
      const idf = this.idf.get(term)
      if (idf === undefined) continue
      scored.push([term, (1 + Math.log(c)) * idf])
    }
    scored.sort((a, b) => b[1] - a[1])
    return l2(new Map(scored.slice(0, this.maxDims)))
  }

  /** 색인에 없는 임의 텍스트(검색 쿼리 등)를 같은 공간의 벡터로. */
  vectorize(text: string): SparseVec {
    return this.buildVec(countTerms(tokenize(text)))
  }

  vec(id: string): SparseVec {
    return this.vectors.get(id) ?? new Map()
  }

  /** 이 문서를 가장 잘 설명하는 상위 term(라벨 후보용). */
  topTerms(id: string, k = 8): string[] {
    return [...this.vec(id).entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, k)
      .map(([t]) => t)
  }
}

function l2(v: SparseVec): SparseVec {
  let sum = 0
  for (const w of v.values()) sum += w * w
  const norm = Math.sqrt(sum)
  if (norm === 0) return v
  for (const [t, w] of v) v.set(t, w / norm)
  return v
}

/** 정규화된 희소 벡터 간 코사인 유사도. 짧은 쪽을 순회한다. */
export function cosine(a: SparseVec, b: SparseVec): number {
  const [small, big] = a.size <= b.size ? [a, b] : [b, a]
  let dot = 0
  for (const [t, w] of small) {
    const w2 = big.get(t)
    if (w2 !== undefined) dot += w * w2
  }
  return dot
}
