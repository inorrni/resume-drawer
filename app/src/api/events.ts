import { supabase } from '@/lib/supabase'

export interface EventRow {
  id: string
  user_id: string
  title: string
  weekday: number // 0=월 .. 6=일
  start_hour: number
  end_hour: number
  color: string
  bell: boolean
  created_at: string
}

export async function listEvents(): Promise<EventRow[]> {
  const { data, error } = await supabase
    .from('rd_events')
    .select('*')
    .order('weekday', { ascending: true })
    .order('start_hour', { ascending: true })
  if (error) throw error
  return data as EventRow[]
}

export type NewEvent = {
  user_id: string
  title: string
  weekday: number
  start_hour: number
  end_hour: number
  color: string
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
