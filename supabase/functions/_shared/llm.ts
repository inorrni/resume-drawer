// OpenAI 호환 챗 컴플리션 래퍼 (Upstage Solar / Groq 공통).
// 시크릿은 Edge Function secrets 로만 보관(FE 노출 금지):
//   LLM_API_KEY_RESUME · LLM_BASE_URL(기본 upstage) · LLM_MODEL_RESUME(기본 solar-pro3)
export interface ChatMessage {
  role: 'system' | 'user' | 'assistant'
  content: string
}

export interface ChatResult {
  content: string
  /** 'stop' = 정상 종료 · 'length' = max_tokens 로 **잘림**(JSON 파싱 실패의 주범) */
  finishReason: string | null
  usage: { prompt?: number; completion?: number }
}

/** 응답 메타까지 필요한 호출용. JSON 을 받는 함수는 잘림 판별이 필요해 이걸 쓴다. */
export async function chatFull(
  messages: ChatMessage[],
  opts: { temperature?: number; maxTokens?: number } = {},
): Promise<ChatResult> {
  const raw = await callChat(messages, opts)
  const choice = raw.choices?.[0]
  return {
    content: choice?.message?.content ?? '',
    finishReason: choice?.finish_reason ?? null,
    usage: {
      prompt: raw.usage?.prompt_tokens,
      completion: raw.usage?.completion_tokens,
    },
  }
}

export async function chat(
  messages: ChatMessage[],
  opts: { temperature?: number; maxTokens?: number } = {},
): Promise<string> {
  return (await chatFull(messages, opts)).content
}

// deno-lint-ignore no-explicit-any
async function callChat(
  messages: ChatMessage[],
  opts: { temperature?: number; maxTokens?: number },
): Promise<any> {
  const key = Deno.env.get('LLM_API_KEY_RESUME')
  const base = Deno.env.get('LLM_BASE_URL') ?? 'https://api.upstage.ai/v1'
  // 기본 상향: Solar Pro 3(102B MoE, 한국어 추론급) — STAR 추출 품질용. 배포 LLM_MODEL_RESUME 이 우선.
  // 정확한 id 는 console.upstage.ai 확인(별칭 'solar-pro3' 또는 'solar-pro3-260323').
  const model = Deno.env.get('LLM_MODEL_RESUME') ?? 'solar-pro3'
  if (!key) throw new Error('LLM_API_KEY_RESUME 가 설정되지 않았습니다.')

  const res = await fetch(`${base}/chat/completions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      messages,
      temperature: opts.temperature ?? 0.2,
      max_tokens: opts.maxTokens ?? 2000,
    }),
  })
  if (!res.ok) {
    throw new Error(`LLM ${res.status}: ${(await res.text()).slice(0, 300)}`)
  }
  return await res.json()
}
