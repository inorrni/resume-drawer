// 경험(클러스터)·부품(보류) 저장소.
// DB에는 사용자가 남기고 싶은 것만 둔다 — 볼트 경로·문서 제목 원본·본문은 넣지 않는다.
// 문서 신원은 비가역 해시(`member_hashes`)로만 유지된다.
import { supabase } from '@/lib/supabase'
import type { StoredExperience, StoredFragment } from '@/lib/ingest/pipeline'

const EXP_COLUMNS =
  'cluster_key, label, period, kind, doc_count, total_chars, tech_tags, competency_tags, markers, metric_candidates, sample_titles, member_hashes'

export async function listExperiences(): Promise<StoredExperience[]> {
  const { data, error } = await supabase
    .from('rd_experiences')
    .select(EXP_COLUMNS)
    .order('doc_count', { ascending: false })
  if (error) throw error
  return (data ?? []) as unknown as StoredExperience[]
}

export async function listFragments(): Promise<StoredFragment[]> {
  const { data, error } = await supabase
    .from('rd_fragments')
    .select('reason, label, doc_count, member_hashes, note')
    .order('doc_count', { ascending: false })
  if (error) throw error
  return (data ?? []) as unknown as StoredFragment[]
}

/**
 * 재임포트 = **이번 임포트 결과로 목록을 맞춘다**.
 * upsert 만 하면 지난 임포트에서 생겼다가 이제 없어진 그룹이 남아 목록이 계속 불어난다
 * (실사용에서 중복으로 보였다 — 2026-07-26). 그래서 넣은 뒤 **이번에 없는 행은 지운다**.
 */
export async function saveExperiences(rows: Record<string, unknown>[]): Promise<number> {
  if (rows.length > 0) {
    const { error } = await supabase
      .from('rd_experiences')
      .upsert(rows, { onConflict: 'user_id,cluster_key' })
    if (error) throw error
  }
  const keys = rows.map((r) => String(r.cluster_key))
  const del = supabase.from('rd_experiences').delete()
  const { error: de } =
    keys.length > 0
      ? await del.not('cluster_key', 'in', `(${keys.map(quote).join(',')})`)
      : await del.not('id', 'is', null)
  if (de) throw de
  return rows.length
}

/** 부품도 같은 원칙. 사용자가 적은 `note` 는 upsert 대상이 아니라 보존된다. */
export async function saveFragments(rows: Record<string, unknown>[]): Promise<number> {
  if (rows.length > 0) {
    const { error } = await supabase
      .from('rd_fragments')
      .upsert(rows, { onConflict: 'user_id,reason,label' })
    if (error) throw error
  }
  // 부품 신원은 (사유, 라벨)이라 한 컬럼으로 필터할 수 없다 — 남길 id 를 조회해 그 외를 지운다.
  const { data: alive, error: se } = await supabase.from('rd_fragments').select('id, reason, label')
  if (se) throw se
  const keep = new Set(rows.map((r) => `${r.reason}|${r.label}`))
  const stale = (alive ?? []).filter((f) => !keep.has(`${f.reason}|${f.label}`)).map((f) => f.id)
  if (stale.length > 0) {
    const { error: de } = await supabase.from('rd_fragments').delete().in('id', stale)
    if (de) throw de
  }
  return rows.length
}

/** PostgREST `in` 필터용 인용 — 라벨에 콤마·괄호가 들어갈 수 있다. */
const quote = (v: string) => `"${v.replace(/"/g, '""')}"`

/** 부품에 메모를 남긴다(카드 승격의 근거). */
export async function setFragmentNote(
  reason: string,
  label: string | null,
  note: string,
): Promise<void> {
  const q = supabase.from('rd_fragments').update({ note }).eq('reason', reason)
  const { error } = label === null ? await q.is('label', null) : await q.eq('label', label)
  if (error) throw error
}
