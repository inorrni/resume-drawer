import { supabase } from '@/lib/supabase'
import type { JobApiParams } from '@/data/alioCodes'

// rd_settings 컬럼(스네이크) — FE의 {temp,topk,...}와는 뷰에서 매핑.
export interface SettingsRow {
  user_id: string
  temperature: number
  top_k: number
  threshold: number
  max_tokens: number
  rep_penalty: number
  gen_opts: boolean[]
  /** ALIO 채용 API 조회 파라미터 (연동 서비스 탭). */
  job_api_params: JobApiParams
  /** 마지막 자동/수동 수집 시각 — 자동수집 주기 판정 기준. */
  last_collected_at: string | null
  updated_at: string
}

export type SettingsPatch = Partial<
  Pick<
    SettingsRow,
    | 'temperature'
    | 'top_k'
    | 'threshold'
    | 'max_tokens'
    | 'rep_penalty'
    | 'gen_opts'
    | 'job_api_params'
    | 'last_collected_at'
  >
>

export async function getSettings(): Promise<SettingsRow | null> {
  const { data, error } = await supabase
    .from('rd_settings')
    .select('*')
    .maybeSingle()
  if (error) throw error
  return data as SettingsRow | null
}

// 유저당 1행 — 첫 저장 시 자동 생성(upsert, PK=user_id).
export async function upsertSettings(
  user_id: string,
  patch: SettingsPatch,
): Promise<SettingsRow> {
  const { data, error } = await supabase
    .from('rd_settings')
    .upsert({ user_id, ...patch, updated_at: new Date().toISOString() })
    .select('*')
    .single()
  if (error) throw error
  return data as SettingsRow
}
