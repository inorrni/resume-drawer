import { supabase } from '@/lib/supabase'
import type { Card, Evidence } from '@/types/domain'

export async function listCards(): Promise<Card[]> {
  const { data, error } = await supabase
    .from('rd_cards')
    .select('*')
    .order('created_at', { ascending: false })
  if (error) throw error
  return data as Card[]
}

export type NewCard = {
  user_id: string
  title: string
  period: string | null
  star_s: string | null
  star_t: string | null
  star_a: string | null
  result_metric: string | null
  result_narrative: string | null
  skill_tags: string[]
  competency_tags: string[]
  source_quote?: string | null
  needs_metric?: boolean
  source_refs?: string[]
  cluster_key?: string | null
  evidence?: Evidence[]
  interview_question?: string | null
}

export async function createCard(input: NewCard): Promise<Card> {
  const { data, error } = await supabase
    .from('rd_cards')
    .insert(input)
    .select('*')
    .single()
  if (error) throw error
  return data as Card
}

/** 후보 카드에 수치를 채워 확정한다(`needs_metric` 해제). */
export async function setCardMetric(id: string, metric: string): Promise<Card> {
  const { data, error } = await supabase
    .from('rd_cards')
    .update({ result_metric: metric, needs_metric: false })
    .eq('id', id)
    .select('*')
    .single()
  if (error) throw error
  return data as Card
}

/** 사용자가 손으로 고친 내용(제목·기간·STAR·태그). 상태는 여기서 바꾸지 않는다. */
export type CardPatch = Partial<
  Pick<
    Card,
    | 'title'
    | 'period'
    | 'star_s'
    | 'star_t'
    | 'star_a'
    | 'result_metric'
    | 'result_narrative'
    | 'skill_tags'
    | 'competency_tags'
  >
>

export async function updateCard(id: string, patch: CardPatch): Promise<Card> {
  const { data, error } = await supabase
    .from('rd_cards')
    .update(patch)
    .eq('id', id)
    .select('*')
    .single()
  if (error) throw error
  return data as Card
}

/** 후보를 버린다(검토 후 쓰지 않기로 한 카드). */
export async function deleteCard(id: string): Promise<void> {
  const { error } = await supabase.from('rd_cards').delete().eq('id', id)
  if (error) throw error
}

export async function approveCard(id: string): Promise<Card> {
  const { data, error } = await supabase
    .from('rd_cards')
    .update({ status: 'approved', approved_at: new Date().toISOString() })
    .eq('id', id)
    .select('*')
    .single()
  if (error) throw error
  return data as Card
}
