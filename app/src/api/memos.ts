import { supabase } from '@/lib/supabase'

export interface Memo {
  id: string
  user_id: string
  title: string
  body: string
  color: string // yellow | green | beige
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

export async function createMemo(input: {
  user_id: string
  title: string
  body: string
  color: string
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
