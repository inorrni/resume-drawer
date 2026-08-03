import { supabase } from '@/lib/supabase'

export interface Memo {
  id: string
  user_id: string
  title: string
  body: string
  color: string // yellow | green | beige
  job_id: string | null // 공고 상세에서 남긴 메모면 그 공고
  due_date: string | null // 캘린더에 얹을 날짜. null 이면 캘린더에 뜨지 않는다.
  created_at: string
}

export async function listMemos(): Promise<Memo[]> {
  const { data, error } = await supabase
    .from('rd_memos')
    .select('*')
    .order('created_at', { ascending: false })
  if (error) throw error
  return data as Memo[]
}

/** 공고 상세용 — 그 공고에 달린 메모만. */
export async function listJobMemos(jobId: string): Promise<Memo[]> {
  const { data, error } = await supabase
    .from('rd_memos')
    .select('*')
    .eq('job_id', jobId)
    .order('created_at', { ascending: false })
  if (error) throw error
  return data as Memo[]
}

export async function createMemo(input: {
  user_id: string
  title: string
  body: string
  color: string
  job_id?: string | null
  due_date?: string | null
}): Promise<Memo> {
  const { data, error } = await supabase
    .from('rd_memos')
    .insert(input)
    .select('*')
    .single()
  if (error) throw error
  return data as Memo
}

export async function deleteMemo(id: string): Promise<void> {
  const { error } = await supabase.from('rd_memos').delete().eq('id', id)
  if (error) throw error
}
