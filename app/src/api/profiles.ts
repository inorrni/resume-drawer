import { supabase } from '@/lib/supabase'
import type { Profile } from '@/types/domain'

// 데이터 접근 계층 패턴(대표 예시 — profiles).
// 테이블은 rd_ 접두사(타 프로젝트와 격리). RLS가 auth.uid()로 행을 제한하므로
// 별도 필터 없이 내 행만 조회된다. 다른 엔티티도 rd_ 접두사로 같은 형태로 추가.

export async function getMyProfile(): Promise<Profile | null> {
  const { data, error } = await supabase
    .from('rd_profiles')
    .select('*')
    .maybeSingle()
  if (error) throw error
  return data as Profile | null
}

/**
 * 내 프로필 갱신.
 *
 * ⚠️ `user_id` 필터가 **반드시** 있어야 한다. RLS 가 행을 제한하더라도 PostgREST 는
 *    조건 없는 UPDATE 를 거부한다(`UPDATE requires a WHERE clause`). 2026-07-27 에
 *    이력서 저장이 이 이유로 실패했다.
 */
export async function updateMyProfile(
  userId: string,
  patch: Partial<
    Pick<
      Profile,
      | 'trait_scores'
      | 'trait_meta'
      | 'writing_style'
      | 'commute_limit_min'
      | 'resume_md'
      | 'resume_updated_at'
      | 'resume_sections'
    >
  >,
): Promise<Profile> {
  const { data, error } = await supabase
    .from('rd_profiles')
    .update(patch)
    .eq('user_id', userId)
    .select('*')
    .single()
  if (error) throw error
  return data as Profile
}

/** EF `analyze-traits` — 승인 카드 근거로 성향 점수를 산출해 프로필에 저장한다. */
export async function analyzeTraits(): Promise<{
  scores: Record<string, number>
  meta: Profile['trait_meta']
}> {
  const { data, error } = await supabase.functions.invoke('analyze-traits', { body: {} })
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
    throw new Error(error instanceof Error ? error.message : '성향 분석에 실패했어요.')
  }
  if (!data?.ok) {
    const e = data?.error
    throw new Error([e?.message, e?.hint].filter(Boolean).join(' — ') || '성향 분석에 실패했어요.')
  }
  return data.data
}
