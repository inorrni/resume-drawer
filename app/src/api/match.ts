import { supabase } from '@/lib/supabase'

// EF5 match-cards · EF6 generate-document 클라이언트.
// 봉투 응답({ok,data} / {ok:false,error})을 풀고, 비-2xx 에서 사라지는 message·hint 를 되살린다.

/** EF5 가 돌려주는 근거 카드 1장. */
export interface CardMatch {
  card_id: string
  title: string
  period: string | null
  score: number
  hits: number
  /** 이 카드가 덮은 공고 요구용어 */
  matched_terms: string[]
  skill_tags: string[]
  competency_tags: string[]
  summary: string | null
  reason: string
}

export interface MatchResult {
  matches: CardMatch[]
  /** 어떤 카드도 덮지 못한 요구항목 — 자소서 "보완 필요"의 근거 */
  unmet: string[]
  req_terms: string[]
  approved_cards: number
  threshold: number
  /** 0건일 때의 사유 */
  note: string | null
}

export interface Citation {
  marker: string
  card_id: string
  title: string
}

export interface DraftResult {
  draft_md: string
  char_count: number
  max_chars: number
  citations: Citation[]
  needs_supplement: string[]
  ai_generated: boolean
  doc_type: string
  /** 'full' = 문항 초안 전체, 'segment' = 카드 여러 장을 묶은 문단 하나 */
  mode?: 'full' | 'segment'
  /** 적용된 항목 가이드 이름(지원동기 등). 못 고르면 null. */
  item_guide?: string | null
  question_no: number | null
  note: string | null
}

/**
 * 비-2xx 응답이면 supabase-js 는 FunctionsHttpError 를 주고 `data` 가 null 이 된다.
 * 그러면 봉투의 message·hint 가 통째로 사라져 콘솔에 502 만 남는다(진단 불가).
 * 본문을 직접 읽어 되살린다. — api/extract.ts 와 같은 처방.
 */
async function readEnvelopeError(error: unknown, fallback: string): Promise<string> {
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
  return error instanceof Error ? error.message : fallback
}

async function invoke<T>(fn: string, body: Record<string, unknown>, fallback: string): Promise<T> {
  const { data, error } = await supabase.functions.invoke(fn, { body })
  if (error) throw new Error(await readEnvelopeError(error, fallback))
  if (!data?.ok) {
    const e = data?.error
    throw new Error([e?.message, e?.hint].filter(Boolean).join(' — ') || fallback)
  }
  return data.data as T
}

/** EF5 — 공고 요구역량 ↔ 승인 카드 매칭. `questionKeywords` 는 문항별 추천용 추가 용어. */
export function matchCards(
  jobId: string,
  opts: { topK?: number; threshold?: number; questionKeywords?: string[] } = {},
): Promise<MatchResult> {
  return invoke<MatchResult>(
    'match-cards',
    {
      job_id: jobId,
      top_k: opts.topK ?? 4,
      threshold: opts.threshold ?? 0.1,
      question_keywords: opts.questionKeywords ?? [],
    },
    '매칭에 실패했어요.',
  )
}

/** EF6 — 근거 카드로 자소서 초안 생성. 근거 없이는 호출하지 않는다(서버도 거부한다). */
export function generateDocument(input: {
  jobId?: string | null
  applicationId?: string | null
  cardIds: string[]
  unmet?: string[]
  question?: { no?: number; text?: string; max_chars?: number }
  docType?: 'coverletter' | 'resume' | 'career'
  temperature?: number
  /** 'segment' 면 초안 전체가 아니라 문단 하나만 받는다(카드 여러 장 드롭). */
  mode?: 'full' | 'segment'
}): Promise<DraftResult> {
  return invoke<DraftResult>(
    'generate-document',
    {
      job_id: input.jobId ?? undefined,
      application_id: input.applicationId ?? undefined,
      doc_type: input.docType ?? 'coverletter',
      mode: input.mode ?? 'full',
      card_ids: input.cardIds,
      unmet: input.unmet ?? [],
      question: input.question ?? {},
      params: { temperature: input.temperature ?? 0.3 },
    },
    '초안 생성에 실패했어요.',
  )
}
