import { supabase } from '@/lib/supabase'
import type { Job, JobRequirements } from '@/types/domain'

export async function listJobs(): Promise<Job[]> {
  const { data, error } = await supabase
    .from('rd_jobs')
    .select('*')
    .order('collected_at', { ascending: false })
  if (error) throw error
  return data as Job[]
}

export type NewJob = {
  user_id: string
  source: string
  title: string
  company: string | null
  location_text: string | null
  requirements: JobRequirements
  origin_url: string
  deadline: string | null
  /**
   * 중복 방지 키(`unique(user_id, source, external_id)`). 캡처로 추가할 때는 반드시 채운다 —
   * null 이면 Postgres unique 가 null 중복을 허용해 같은 공고가 올릴 때마다 쌓인다.
   */
  external_id?: string
  /** 캡처 공고는 `{ kind:'capture', ... }`(파싱 텍스트·직무 원문). ALIO 는 detail.do 원본. */
  detail?: Record<string, unknown>
  /** 목록 '직무' 열·필터가 쓰는 값. 캡처 공고는 모집분야 이름들. */
  job_titles?: string[]
}

export async function createJob(input: NewJob): Promise<Job> {
  const { data, error } = await supabase
    .from('rd_jobs')
    .insert(input)
    .select('*')
    .single()
  if (error) throw error
  return data as Job
}

/**
 * 같은 공고를 다시 넣으면 **갱신**한다(캡처 추가용).
 *
 * insert 로 두면 두 번째 업로드가 unique 위반 에러로 끝난다 — 사용자는 캡처를 고쳐 다시 올리는 일이
 * 잦으므로(펼치지 않은 팝오버를 다시 캡처 등) 갱신이 맞다. 멱등은 EF3 collect-jobs 와 같은 방식이다.
 */
export async function upsertJob(input: NewJob): Promise<Job> {
  const { data, error } = await supabase
    .from('rd_jobs')
    .upsert(input, { onConflict: 'user_id,source,external_id' })
    .select('*')
    .single()
  if (error) throw error
  return data as Job
}

export async function deleteJob(id: string): Promise<void> {
  const { error } = await supabase.from('rd_jobs').delete().eq('id', id)
  if (error) throw error
}

export type SeedJobRow = Omit<NewJob, 'company' | 'location_text' | 'deadline'> & {
  external_id: string
  company: string
  location_text: string
  deadline: string | null
}

// 데모 공고 시드: 여러 행을 한 번에 upsert. rd_jobs 의 unique(user_id,source,external_id)
// 로 재실행해도 중복이 쌓이지 않는다(멱등).
export async function seedJobs(rows: SeedJobRow[]): Promise<number> {
  const { data, error } = await supabase
    .from('rd_jobs')
    .upsert(rows, { onConflict: 'user_id,source,external_id' })
    .select('id')
  if (error) throw error
  return data?.length ?? 0
}
