import { supabase } from '@/lib/supabase'
import type { Evidence } from '@/types/domain'

// EF1 반환 카드 후보 (저장 전).
export interface CardCandidate {
  title: string
  period: string | null
  star_s: string | null
  star_t: string | null
  star_a: string | null
  result_metric: string | null
  result_narrative: string | null
  needs_metric: boolean
  interview_question: string | null
  skill_tags: string[]
  competency_tags: string[]
  evidence: Evidence[]
  source_quote: string | null
  /** 근거 문서의 비가역 해시 목록(경로·파일명 아님) */
  source_refs: string[]
  cluster_key: string | null
}

/** EF1에 넘기는 클러스터 힌트(로컬에서 규칙으로 확정된 사실). */
export interface ClusterHintPayload {
  label?: string
  project?: string
  period?: string
  kind?: 'topic' | 'troubleshoot'
  tech_tags?: string[]
  competency_tags?: string[]
  markers?: string[]
  metric_candidates?: string[]
  cluster_key?: string
}

/**
 * 로컬 검색으로 고른 발췌. 원문 전체가 아니라 이것만 전송된다.
 * `ref` 는 볼트 경로의 **비가역 해시**다 — 파일명·경로는 서버로 보내지 않는다.
 */
export interface PassagePayload {
  ref?: string
  date?: string | null
  text: string
}

export interface ExtractResult {
  cards: CardCandidate[]
  /** 발췌를 몇 개 보냈는지 */
  sentPassages: number
  /** 카드가 0장일 때 그 이유(EF1이 알려준다) */
  note: string | null
}

/**
 * 비-2xx 응답이면 supabase-js 는 FunctionsHttpError 를 주고 `data` 는 null 이 된다.
 * 그러면 우리 응답 봉투의 message·hint 가 통째로 사라져 콘솔에 502 만 남는다 —
 * 진단이 불가능해지므로 본문을 직접 읽어 되살린다.
 */
async function readEnvelopeError(error: unknown): Promise<string> {
  const ctx = (error as { context?: unknown }).context
  if (ctx instanceof Response) {
    try {
      const body = await ctx.clone().json()
      const e = body?.error
      if (e?.message) return [e.message, e.hint].filter(Boolean).join(' — ')
    } catch {
      // JSON 이 아니면 아래 기본 메시지로
    }
  }
  return error instanceof Error ? error.message : '카드 추출에 실패했어요.'
}

async function invoke(body: Record<string, unknown>): Promise<ExtractResult> {
  const { data, error } = await supabase.functions.invoke('import-extract-cards', { body })
  if (error) throw new Error(await readEnvelopeError(error))
  if (!data?.ok) {
    const e = data?.error
    throw new Error([e?.message, e?.hint].filter(Boolean).join(' — ') || '카드 추출에 실패했어요.')
  }
  return {
    cards: data.data.cards as CardCandidate[],
    sentPassages: data.data.sent_passages ?? 0,
    note: data.data.note ?? null,
  }
}

/** 클러스터 + 로컬 검색 발췌로 STAR 카드 1장을 뽑는다(주 경로). */
export async function extractFromCluster(
  cluster: ClusterHintPayload,
  passages: PassagePayload[],
): Promise<ExtractResult> {
  return invoke({ cluster, passages, prompt_key: 'extract_card' })
}

/** 문서 id만으로 추출(붙여넣기 1건 경로 · 빈 볼트 폴백). */
export async function extractCards(documentIds: string[]): Promise<CardCandidate[]> {
  return (await invoke({ document_ids: documentIds, prompt_key: 'extract_card' })).cards
}
