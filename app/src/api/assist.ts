import { supabase } from '@/lib/supabase'

// 전역 챗봇(EF `assist`) 클라이언트. 질문·직전 대화만 보내고, 자료 조회는 서버가 RLS 로 한다.

export interface AssistTurn {
  role: 'user' | 'assistant'
  text: string
}

export interface AssistResult {
  answer: string
  counts: { cards: number; approved: number; jobs: number; applications: number }
}

export async function askAssistant(
  question: string,
  history: AssistTurn[],
  page: string,
): Promise<AssistResult> {
  const { data, error } = await supabase.functions.invoke('assist', {
    body: { question, history: history.slice(-6), page },
  })

  if (error) {
    // 비-2xx 면 supabase-js 가 data 를 null 로 만들어 봉투의 message·hint 가 사라진다.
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
    throw new Error(error instanceof Error ? error.message : 'AI 응답에 실패했어요.')
  }
  if (!data?.ok) {
    const e = data?.error
    throw new Error([e?.message, e?.hint].filter(Boolean).join(' — ') || 'AI 응답에 실패했어요.')
  }
  return data.data as AssistResult
}
