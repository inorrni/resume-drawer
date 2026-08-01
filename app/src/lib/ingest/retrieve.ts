// P6 로컬 RAG — 클러스터 전문을 보내지 않고, STAR 슬롯별 쿼리로 **로컬 검색**해서
// 상위 청크만 Solar에 넘긴다. 검색·랭킹은 브라우저에서 끝나므로 원문은 나가지 않는다.
//
// 효과: 46,700자 클러스터가 ~6,000자 페이로드 1콜로 줄어든다(문서별 요약 콜 불필요).
import { cosine, LocalIndex } from './tfidf.ts'
import type { Cluster, DocRecord } from './cluster.ts'

export interface Chunk {
  /** 볼트 경로 */
  path: string
  index: number
  date: string | null
  text: string
}

export type StarSlot = 'S' | 'T' | 'A' | 'R'

export interface Passage extends Chunk {
  /** 이 청크를 끌어온 슬롯들 */
  slots: StarSlot[]
  score: number
}

export interface RetrievedPayload {
  passages: Passage[]
  stats: {
    /** 클러스터 정제본 총 글자수 */
    totalChars: number
    /** 실제 전송 글자수 */
    sentChars: number
    /** 전송 비율 (낮을수록 로컬에 머문 비율이 큼) */
    ratio: number
  }
}

const CHUNK_MIN = 300
const CHUNK_MAX = 700

/** 정제 본문을 제목·빈줄 경계에서 300~700자 청크로 자른다. */
export function chunkDoc(path: string, date: string | null, clean: string): Chunk[] {
  const lines = clean.split('\n')
  const chunks: Chunk[] = []
  let buf: string[] = []
  let len = 0

  const flush = () => {
    const text = buf.join('\n').trim()
    if (text.length >= 40) chunks.push({ path, index: chunks.length, date, text })
    buf = []
    len = 0
  }

  for (const line of lines) {
    const boundary = /^#{1,6}\s/.test(line) || line.trim() === ''
    if (boundary && len >= CHUNK_MIN) flush()
    buf.push(line)
    len += line.length + 1
    if (len >= CHUNK_MAX) flush()
  }
  flush()
  return chunks
}

const SLOT_QUERIES: Record<StarSlot, string> = {
  S: '문제 상황 배경 요구사항 요청 장애 오류 발생 필요 현황',
  T: '목표 임무 담당 역할 범위 일정 요건 계획',
  A: '원인 진단 확인 수정 적용 구현 변경 추가 조치 해결 방법 리팩토링 테스트',
  R: '결과 완료 반영 개선 성능 단축 건수 오픈 배포 검증',
}

export interface RetrieveOptions {
  /** 슬롯당 상위 청크 수 */
  perSlot?: number
  /** 전송 글자수 상한 */
  maxChars?: number
}

/**
 * 기본값의 근거(2026-07-26 실측, 멤버 2개 이상 클러스터 8개):
 *   슬롯당 4 · 6,000자  → 전송 37.2%, 에러 마커 유실 0
 *   슬롯당 6 · 12,000자 → 전송 48.4%, 에러 마커 유실 0  ← 채택
 *   슬롯당 8 · 20,000자 → 전송 54.0%, 에러 마커 유실 0
 * 목표는 "비율 N%"가 아니라 **근거를 잃지 않으면서 잡음을 줄이는 것**이다. 작은 클러스터는
 * 어차피 100% 가고, 큰 클러스터만 비율이 내려간다(중복·잡음이 많다는 뜻). 20,000자까지
 * 올려도 유실은 0이지만 그 이상은 잡음만 늘어 검색의 의미가 옅어지므로 중간을 택했다.
 */
const DEFAULT_PER_SLOT = 6
const DEFAULT_MAX_CHARS = 12_000

/**
 * 클러스터 멤버 문서를 청크로 쪼개고, 슬롯별 쿼리로 상위 청크를 고른다.
 * 에러 마커가 포함된 청크는 트러블슈팅 카드의 핵심 근거이므로 항상 포함한다.
 */
export function retrieveForCluster(
  cluster: Cluster,
  byPath: Map<string, DocRecord>,
  opts: RetrieveOptions = {},
): RetrievedPayload {
  const { perSlot = DEFAULT_PER_SLOT, maxChars = DEFAULT_MAX_CHARS } = opts

  const chunks: Chunk[] = []
  for (const path of cluster.members) {
    const r = byPath.get(path)
    if (!r) continue
    chunks.push(...chunkDoc(path, r.doc.docDate, r.signals.clean))
  }
  const totalChars = chunks.reduce((s, c) => s + c.text.length, 0)
  if (chunks.length === 0) return { passages: [], stats: { totalChars: 0, sentChars: 0, ratio: 0 } }

  // 클러스터 내부에서만 IDF를 학습한다(멤버 수가 적어도 상대 랭킹에는 충분).
  const chunkIndex = new LocalIndex(
    chunks.map((c, i) => ({ id: String(i), text: c.text })),
    160,
  )

  const picked = new Map<number, Passage>()
  const add = (i: number, slot: StarSlot, score: number) => {
    const cur = picked.get(i)
    if (cur) {
      if (!cur.slots.includes(slot)) cur.slots.push(slot)
      cur.score = Math.max(cur.score, score)
    } else {
      picked.set(i, { ...chunks[i], slots: [slot], score })
    }
  }

  for (const slot of ['S', 'T', 'A', 'R'] as StarSlot[]) {
    const extra =
      slot === 'S' ? cluster.markers.join(' ') : slot === 'R' ? cluster.metricCandidates.join(' ') : ''
    const q = chunkIndex.vectorize(`${cluster.label} ${SLOT_QUERIES[slot]} ${extra}`)
    const ranked = chunks
      .map((_, i) => ({ i, score: cosine(q, chunkIndex.vec(String(i))) }))
      .sort((a, b) => b.score - a.score)
      .slice(0, perSlot)
    for (const { i, score } of ranked) if (score > 0) add(i, slot, score)
  }

  // 에러 마커 청크는 무조건 근거로 넣는다.
  if (cluster.markers.length) {
    chunks.forEach((c, i) => {
      if (cluster.markers.some((m) => c.text.includes(m.slice(0, 24)))) add(i, 'A', 1)
    })
  }

  // 시간 순으로 정렬해 경험의 흐름이 보이게 넘긴다.
  const passages = [...picked.values()].sort(
    (a, b) => (a.date ?? '').localeCompare(b.date ?? '') || a.index - b.index,
  )

  const out: Passage[] = []
  let sent = 0
  for (const p of passages) {
    if (sent + p.text.length > maxChars) continue
    out.push(p)
    sent += p.text.length
  }

  return {
    passages: out,
    stats: { totalChars, sentChars: sent, ratio: totalChars ? +(sent / totalChars).toFixed(3) : 0 },
  }
}
