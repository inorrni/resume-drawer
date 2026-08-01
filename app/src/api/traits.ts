import { supabase } from '@/lib/supabase'
import { getMyProfile, updateMyProfile } from '@/api/profiles'

// EF `analyze-traits` (파일 기반) 클라이언트.
// 파일은 **로컬에서 파싱·마스킹**한 뒤 발췌만 보낸다 — 원문·경로는 서버로 가지 않는다.

export interface TraitPassage {
  /** 파일명(근거 표시용). 본문·경로는 보내지 않는다. */
  name: string
  date: string
  text: string
}

/** 지표 하나의 분석 결과. */
export interface TraitResult {
  value: number // −5 ~ +5
  geun: string // 근거
  pan: string // 판단
  gyeol: string // 결과물
}

/**
 * 성향 버전 한 벌. `rd_profiles.trait_meta.history` 에 최신순으로 최대 10개 쌓인다.
 *
 * 번호는 **정수 두 개**다 — 화면에는 `v3` / `v3.1` 로 붙여 보여준다.
 *  · `version`(major)  : 새로 분석할 때마다 +1  (EF analyze-traits 가 올린다)
 *  · `revision`(minor) : 슬라이더로 고쳐 저장할 때마다 +1 (클라이언트가 올린다)
 * 소수 하나로 담지 않는 이유: 2.9 다음이 2.10 인데 숫자로는 2.1 과 같아져 정렬이 깨진다.
 */
export interface TraitSnapshot {
  version: number
  revision: number
  computed_at: string
  model?: string
  /** 'files+cards'(분석) | 'edit'(사용자 조정) */
  source?: string
  file_count?: number
  card_count?: number
  evidence?: { name: string; date: string }[]
  results?: Record<string, TraitResult>
  comment?: string
  /** 이 버전 시점의 지표 값 */
  values?: Record<string, number>
}

/** 화면에 찍는 버전 표기 — revision 0 이면 `v3`, 아니면 `v3.1`. */
export const versionLabel = (s: { version: number; revision?: number }): string =>
  `v${s.version}${s.revision ? `.${s.revision}` : ''}`

export interface TraitAnalysis {
  results: Record<string, TraitResult>
  comment: string
  evidence: { name: string; date: string }[]
  model: string
  computed_at: string
  version: number
  revision: number
  card_count: number
  file_count: number
  values: Record<string, number>
  /** 근거를 못 찾은 항목 수·분량 미달 등 서버가 알려주는 사유 */
  note: string | null
}

async function envelope<T>(fn: string, body: Record<string, unknown>, fallback: string): Promise<T> {
  const { data, error } = await supabase.functions.invoke(fn, { body })
  if (error) {
    const ctx = (error as { context?: unknown }).context
    if (ctx instanceof Response) {
      try {
        const b = await ctx.clone().json()
        if (b?.error?.message)
          throw new Error([b.error.message, b.error.hint].filter(Boolean).join(' — '))
      } catch (e) {
        if (e instanceof Error && e.message) throw e
      }
    }
    throw new Error(error instanceof Error ? error.message : fallback)
  }
  if (!data?.ok) {
    const e = data?.error
    throw new Error([e?.message, e?.hint].filter(Boolean).join(' — ') || fallback)
  }
  return data.data as T
}

/**
 * 성향을 분석한다(새 major 버전).
 *
 * 파일 발췌만 보낸다 — **승인 경험카드(역량 태그 + STAR)는 서버가 직접 읽어 함께 넣는다**.
 * 그래서 파일을 하나도 안 올려도 승인 카드가 있으면 분석이 된다.
 */
export function analyzeTraitsFromFiles(passages: TraitPassage[]): Promise<TraitAnalysis> {
  return envelope<TraitAnalysis>(
    'analyze-traits',
    { passages },
    '성향 분석에 실패했어요.',
  )
}

/** `trait_meta` 를 읽을 때 쓰는 느슨한 형태(최신 스냅샷이 최상위에 펼쳐져 있고 history 가 붙는다). */
export type TraitMeta = Partial<TraitSnapshot> & {
  ai_values?: Record<string, number>
  history?: TraitSnapshot[]
}

/**
 * 슬라이더로 고친 값을 저장하고 **minor 버전을 +1** 한다(v3 → v3.1).
 *
 * 근거(results)·종합 코멘트는 다시 분석한 게 아니므로 직전 버전 것을 **그대로 승계**한다.
 * 아직 한 번도 분석하지 않았으면(history 없음) 버전을 만들지 않고 값만 저장한다 —
 * 근거 없는 v0.1 을 남기지 않기 위해서다.
 */
export async function saveTraitRevision(
  userId: string,
  scores: Record<string, number>,
): Promise<TraitSnapshot | null> {
  const profile = await getMyProfile()
  const meta = (profile?.trait_meta ?? {}) as TraitMeta
  const saved = Array.isArray(meta.history) ? meta.history : []

  // history 가 생기기 전(2026-07-29 이전) 분석 결과는 최상위에만 있다.
  // 그 한 벌을 v1 로 세어야 조정 저장이 v1.1 이 된다(안 그러면 영영 버전이 안 붙는다).
  const history: TraitSnapshot[] =
    saved.length || !meta.computed_at
      ? saved
      : [{ ...(meta as TraitSnapshot), version: meta.version ?? 1, revision: meta.revision ?? 0 }]
  const latest = history[0]

  // 한 번도 분석하지 않았으면 버전을 만들지 않고 값만 저장한다.
  if (!latest) {
    await updateMyProfile(userId, { trait_scores: scores })
    return null
  }

  const snapshot: TraitSnapshot = {
    ...latest,
    version: latest.version,
    revision: (latest.revision ?? 0) + 1,
    source: 'edit',
    computed_at: new Date().toISOString(),
    values: scores,
  }

  await updateMyProfile(userId, {
    trait_scores: scores,
    trait_meta: {
      ...meta,
      ...snapshot,
      history: [snapshot, ...history].slice(0, 10),
    },
  })

  return snapshot
}
