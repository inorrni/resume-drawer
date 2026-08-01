// 이력서랍 AI 챗봇 — 사용자의 저장된 데이터(경험 카드·공고·지원)에 대해서만 답한다.
//
// 설계 요지:
//  - **검색은 서버에서 DB 로** 한다(RLS 그대로). 클라이언트가 데이터를 실어 보내지 않는다.
//  - LLM 에는 **요약된 목록만** 넘긴다(카드 본문 전체·공고 원문은 보내지 않는다).
//  - 근거가 없으면 지어내지 말고 "저장된 자료에서 찾지 못했다"고 답하게 강제한다.
//    이 프로젝트의 전제(환각을 만들지 않는다)가 챗봇에서 무너지면 나머지 주장도 무너진다.
import { userClient } from '../_shared/supabaseClient.ts'
import { chatFull } from '../_shared/llm.ts'
import { ok, err } from '../_shared/response.ts'
import { cors } from '../_shared/cors.ts'

interface Turn {
  role: 'user' | 'assistant'
  text: string
}

const RULES = `
[역할]
당신은 '이력서랍' 앱의 도우미다. 사용자가 이 앱에 저장해 둔 자료에 대해서만 답한다.

[절대 규칙]
- 아래 [내 자료] 에 없는 사실을 말하지 말 것. 일반 상식·추측·창작 금지.
- 자료에서 답을 찾을 수 없으면 솔직히 "저장된 자료에서는 찾지 못했어요"라고 말하고,
  어느 화면에서 그 자료를 만들 수 있는지 한 줄로 안내한다.
- 숫자(카드 수·공고 수·마감일)는 아래 자료에 적힌 값을 그대로 쓴다. 어림잡지 말 것.
- 답은 한국어로 3~6문장. 목록이 자연스러우면 "- " 로 나열한다.
- 마스킹 자리표시자({담당자}, {IP} 등)는 그대로 두고 복원하려 하지 말 것.`

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    if (req.method !== 'POST') return err('VALIDATION_FAILED', 'POST only', 400)
    if (!req.headers.get('Authorization'))
      return err('UNAUTHORIZED', 'Authorization 헤더가 없습니다.', 401)

    const body = await req.json().catch(() => ({}))
    const question: string = String(body.question ?? '').trim().slice(0, 500)
    if (!question) return err('VALIDATION_FAILED', '질문이 비어 있습니다.', 400)

    // 직전 대화 몇 턴만 (페이지를 옮겨도 이어지도록 클라이언트가 보낸다).
    const history: Turn[] = (Array.isArray(body.history) ? body.history : [])
      .filter((t: Turn) => t && (t.role === 'user' || t.role === 'assistant') && t.text)
      .slice(-6)
    const page: string = String(body.page ?? '').slice(0, 20)

    const sb = userClient(req)

    // ── 자료 조회 (RLS — 본인 것만) ────────────────────────
    const [cardsRes, jobsRes, appsRes] = await Promise.all([
      sb
        .from('rd_cards')
        .select('title,period,status,skill_tags,competency_tags,result_metric,result_narrative')
        .order('created_at', { ascending: false })
        .limit(40),
      sb
        .from('rd_jobs')
        .select('title,company,location_text,deadline,requirements,job_titles')
        .order('deadline', { ascending: true })
        .limit(40),
      sb
        .from('rd_applications')
        .select('status,updated_at,job:rd_jobs(title,company)')
        .order('updated_at', { ascending: false })
        .limit(20),
    ])

    const cards = (cardsRes.data ?? []) as Record<string, unknown>[]
    const jobs = (jobsRes.data ?? []) as Record<string, unknown>[]
    const apps = (appsRes.data ?? []) as Record<string, unknown>[]

    const approved = cards.filter((c) => c.status === 'approved')
    const today = new Date().toISOString().slice(0, 10)

    const arr = (v: unknown) =>
      Array.isArray(v) ? (v.filter((x) => typeof x === 'string') as string[]) : []

    // LLM 에 넘길 요약. 본문(STAR 전문)은 넣지 않는다 — 목록 질문에 필요하지 않다.
    const cardLines = cards.map((c) => {
      const tags = [...arr(c.skill_tags), ...arr(c.competency_tags)].join(', ')
      const r = (c.result_metric as string) || (c.result_narrative as string) || ''
      return `- [${c.status === 'approved' ? '승인' : '검토대기'}] ${c.title}` +
        `${c.period ? ` (${c.period})` : ''}${tags ? ` · 태그: ${tags}` : ''}` +
        `${r ? ` · 결과: ${String(r).slice(0, 60)}` : ''}`
    })

    const jobLines = jobs.map((j) => {
      const req = (j.requirements ?? {}) as Record<string, unknown>
      const skills = [...arr(req.skills), ...arr(req.keywords)].slice(0, 6).join(', ')
      const dday =
        typeof j.deadline === 'string'
          ? Math.ceil((new Date(j.deadline).getTime() - Date.now()) / 86400000)
          : null
      return `- ${j.company ?? '기관미상'} · ${j.title}` +
        `${j.location_text ? ` · ${j.location_text}` : ''}` +
        `${j.deadline ? ` · 마감 ${j.deadline}${dday !== null ? `(D-${dday})` : ''}` : ' · 상시'}` +
        `${skills ? ` · 요구: ${skills}` : ''}`
    })

    const appLines = apps.map((a) => {
      const j = (a.job ?? {}) as Record<string, unknown>
      return `- ${j.company ?? ''} ${j.title ?? '(삭제된 공고)'} · 상태 ${a.status}`
    })

    const context = [
      `오늘 날짜: ${today}`,
      `[경험 카드] 총 ${cards.length}장 (승인 ${approved.length}장)`,
      cardLines.join('\n') || '- (없음)',
      `[저장된 공고] ${jobs.length}건`,
      jobLines.join('\n') || '- (없음)',
      `[지원] ${apps.length}건`,
      appLines.join('\n') || '- (없음)',
      page ? `[사용자가 보고 있는 화면] ${page}` : '',
    ]
      .filter(Boolean)
      .join('\n\n')

    const messages = [
      { role: 'system' as const, content: `${RULES}\n\n[내 자료]\n${context}` },
      ...history.map((t) => ({
        role: t.role === 'user' ? ('user' as const) : ('assistant' as const),
        content: t.text.slice(0, 800),
      })),
      { role: 'user' as const, content: question },
    ]

    let answer: string
    try {
      const llm = await chatFull(messages, { temperature: 0.2, maxTokens: 700 })
      answer = llm.content.trim()
    } catch (e) {
      return err('UPSTREAM_ERROR', 'AI 응답에 실패했어요.', 502, String(e).slice(0, 200))
    }

    if (!answer) answer = '답을 만들지 못했어요. 질문을 조금 더 구체적으로 적어 주시겠어요?'

    return ok({
      answer,
      counts: { cards: cards.length, approved: approved.length, jobs: jobs.length, applications: apps.length },
    })
  } catch (e) {
    return err('INTERNAL', String(e), 500)
  }
})
