import { supabase } from '@/lib/supabase'

export interface EventRow {
  id: string
  user_id: string
  title: string
  event_date: string // YYYY-MM-DD. 2026-08-03 추가 — 이 전에는 요일만 있었다.
  all_day: boolean
  weekday: number // 0=월 .. 6=일. event_date 에서 계산해 같이 넣는다(구 데이터 호환).
  start_hour: number
  end_hour: number
  color: string
  bell: boolean
  job_id: string | null // 연결된 공고 — 캘린더에서 누르면 그 공고 상세로 간다
  created_at: string
}

export async function listEvents(): Promise<EventRow[]> {
  const { data, error } = await supabase
    .from('rd_events')
    .select('*')
    // 원본(요일 기반): .order('weekday').order('start_hour')
    .order('event_date', { ascending: true })
    .order('start_hour', { ascending: true })
  if (error) throw error
  return data as EventRow[]
}

export type NewEvent = {
  user_id: string
  title: string
  event_date: string
  all_day: boolean
  weekday: number
  start_hour: number
  end_hour: number
  color: string
  job_id: string | null
}

export async function createEvent(input: NewEvent): Promise<EventRow> {
  const { data, error } = await supabase
    .from('rd_events')
    .insert(input)
    .select('*')
    .single()
  if (error) throw error
  return data as EventRow
}

export async function deleteEvent(id: string): Promise<void> {
  const { error } = await supabase.from('rd_events').delete().eq('id', id)
  if (error) throw error
}
