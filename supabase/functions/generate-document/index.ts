// EF6 generate-document — 승인 경험카드를 근거로 자소서/이력서 초안 생성(그라운딩).
//
// 설계 요지(기획 §EF6 · AI설계 §3):
//  - Solar 의 역할은 **창작이 아니라 재배열**이다. 사실은 전부 [근거 카드] 에서 온다.
//  - 문단마다 `[C#]` 인용을 강제하고, 서버가 **번호 유효성까지 검사**한다
//    (없는 카드를 가리키는 인용은 근거가 아니라 환각이므로 본문에서 제거한다).
//  - 근거가 없는 요구항목은 있는 것처럼 쓰지 않고 `needs_supplement` 로 정직 반환한다.
//  - **마스킹 재검증(K7)**: 카드 본문이 마스킹된 상태인지 서버에서 다시 확인하고,
//    새는 값이 있으면 **LLM 을 호출하지 않고** 422 로 거부한다.
//
// 출력을 JSON 으로 받지 않는 이유: 본문이 길어 JSON 안에 넣으면 이스케이프·잘림으로
// 파싱이 깨진다(EF1 에서 실제로 겪었다). 그래서 **본문 + 구분선** 형식으로 받는다.
import { userClient } from '../_shared/supabaseClient.ts'
import { chatFull } from '../_shared/llm.ts'
import { detectSensitive } from '../_shared/mask.ts'
import { narrativeRules, pickGuide, renderGuide } from '../_shared/coverletterItems.ts'
import { SPLIT, splitDraft, verifyCitations } from '../_shared/draft.ts'
import { maskOrgNames } from '../_shared/orgMask.ts'
import { ok, err } from '../_shared/response.ts'
import { cors } from '../_shared/cors.ts'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

type DocType = 'coverletter' | 'resume' | 'career'
const PROMPT_KEY: Record<DocType, string> = {
  coverletter: 'generate_coverletter',
  resume: 'generate_resume',
  career: 'generate_resume',
}

interface CardRow {
  id: string
  title: string
  period: string | null
  star_s: string | null
  star_t: string | null
  star_a: string | null
  result_metric: string | null
  result_narrative: string | null
  skill_tags: string[]
  competency_tags: string[]
  status: string
}

// 2026-07-29: 여기 있던 "내부 식별자(테이블명·컬럼명·경로…)를 풀어 쓴다" 규칙은 지웠다 —
// 삭제가 아니라 `_shared/coverletterItems.ts` 의 `narrativeRules()` 로 **옮긴** 것이다.
// 이 함수는 이력서·경력기술서(generate_resume)와도 공유되는데, 그 문서에서는 기술 세부와 식별자가
// 오히려 평가 근거다. 그래서 식별자 규칙은 자소서 경로에만 붙도록 자리를 옮겼다.
function lockedRules(maxChars: number, cardCount: number): string {
  return `
[절대 규칙 — 잠금 영역]
- 아래 [근거 카드] 에 적힌 사실만 쓴다. 카드에 없는 수치·기술·기간·조직·직무를 만들어내지 말 것.
- 카드 문장을 그대로 베끼지 말고 문항에 답하는 글로 재구성한다. 단, **사실과 수치는 바꾸지 않는다**.
- 문단이 끝날 때마다 근거 카드 번호를 [C1] 형식으로 붙인다(여러 장이면 [C1][C3]).
  근거를 댈 수 없는 문단은 아예 쓰지 않는다.
- 쓸 수 있는 번호는 [C1] ~ [C${cardCount}] 뿐이다. 없는 번호를 쓰지 말 것.
- 마스킹 자리표시자({담당자}, {동료A}, {IP}, {서버경로}, {계정} 등)는 그대로 둔다. 복원·추측 금지.
- 요구항목에 대응하는 카드가 없으면 본문에서 있는 것처럼 쓰지 말고, 구분선 아래 "보완 필요"에 적는다.
- 지원자를 1인칭("저는")으로 서술하고, 과장·수식어보다 사실과 수치를 앞세운다.
- **어투는 "~습니다 / ~입니다" 로 끝나는 존댓말 서술체다.** "~했다"·"~함"·"~임" 같은 평서체·개조식
  종결이나 불릿(-, •) 나열을 쓰지 않는다. 모든 문장을 완결된 문장으로 쓴다.
- 보고서를 옮겨 놓은 듯한 딱딱한 문투 대신, **말로 풀어내듯 자연스럽게 이어지는 문장**으로 쓴다.
  앞뒤 문장을 접속으로 잇고, 왜 그렇게 했는지가 읽는 사람에게 자연스럽게 전해지게 한다.
  다만 부드럽게 쓴다고 미사여구·감상·다짐을 늘리지 않는다 — 근거는 그대로 사실과 수치다.
- **분량은 공백 포함 ${maxChars}자 이내다.** 넘으면 덜 중요한 문장을 덜어내 반드시 맞춘다.
  자소서 문항은 글자 수가 초과하면 접수 자체가 거부되므로 분량은 타협 대상이 아니다.

[출력 형식]
1) **첫 줄은 헤드라인 한 문장**이다. 본문 전체를 함축하되, 근거 카드에 있는 사실에서 나온
   40자 이내의 한 문장으로 쓴다(본문과 같은 "~습니다/~입니다" 어투, 마침표 없이,
   따옴표·괄호·번호·기호 없이).
   문항을 그대로 되읊거나 인사말을 쓰지 말고, 이 지시문의 낱말("본문"·"헤드라인"·"마크다운" 등)을
   옮겨 적지 말 것. **헤드라인에는 [C#] 인용을 붙이지 않는다**(인용은 본문 문단의 몫이다).
2) 빈 줄을 하나 두고 그 아래에 자기소개서 본문을 쓴다. 본문 안에는 소제목을 더 넣지 않는다.
3) 본문이 끝나면 다음 줄에 정확히 ${SPLIT} 를 쓴다.
4) 그 아래에 근거가 없어 쓰지 못한 항목을 "- 항목" 으로 나열한다. 없으면 아래를 비워 둔다.`
  // 2026-07-29 이전 형식(주석 보존 — 되살릴 때 위 1)·2) 를 이것으로 되돌린다).
  // 헤드라인을 문항 초안 맨 위에 걸기로 해서(사용자 지시) "제목·소제목 금지"와 정면으로 부딪혔다.
  // 1) **첫 글자부터 곧바로 자기소개서 본문**을 쓴다.
  //    제목·소제목·머리말·인사말·해설을 붙이지 말고, "본문"·"마크다운" 같은 말도 쓰지 않는다.
  //    (이 지시문의 낱말을 제목으로 옮겨 적는 실수를 하지 말 것.)
  // 2) 본문이 끝나면 다음 줄에 정확히 ${SPLIT} 를 쓴다.
  // 3) 그 아래에 근거가 없어 쓰지 못한 항목을 "- 항목" 으로 나열한다. 없으면 아래를 비워 둔다.
}

/**
 * 부분 생성(segment) 규칙 — 우측 패널에서 카드 여러 장을 끌어다 놓았을 때 쓴다.
 *
 * 초안 전체가 아니라 **문단 하나**를 만들어 커서 자리에 끼워 넣는 용도다. 그래서
 * 헤드라인(초안 맨 위 한 줄)도, 보완 필요 구분선도 없다 — 둘 다 초안 전체에 한 번만 붙는 것이다.
 *
 * 식별자·서술 층위 규칙은 여기 두지 않는다 — `narrativeRules('segment')` 가 두 모드 공통으로 담당한다.
 */
function segmentRules(maxChars: number, cardCount: number): string {
  return `
[절대 규칙 — 잠금 영역]
- 아래 [근거 카드] 에 적힌 사실만 쓴다. 카드에 없는 수치·기술·기간·조직·직무를 만들어내지 말 것.
- 카드 문장을 그대로 베끼지 말고, 카드(들)를 관통하는 하나의 이야기로 재구성한다.
  단, **사실과 수치는 바꾸지 않는다**.
- [지원 공고]·[문항] 이 주어졌으면 **그 직무가 요구하는 바에 맞게 강조점을 고른다** —
  같은 경험이라도 무엇을 앞세울지가 달라진다. 강조점을 고르는 것이지 사실을 바꾸는 것이 아니다.
- 마스킹 자리표시자({담당자}, {동료A}, {IP}, {서버경로}, {계정} 등)는 그대로 둔다. 복원·추측 금지.
- 지원자를 1인칭("저는")으로 서술하고, 과장·수식어보다 사실과 수치를 앞세운다.
- **어투는 "~습니다 / ~입니다" 로 끝나는 존댓말 서술체다.** "~했다"·"~함" 같은 종결이나 불릿 나열을
  쓰지 않고, 말로 풀어내듯 앞뒤가 자연스럽게 이어지는 완결된 문장으로 쓴다(미사여구는 늘리지 않는다).
- 쓸 수 있는 인용 번호는 [C1] ~ [C${cardCount}] 뿐이다. 없는 번호를 쓰지 말 것.

[출력 형식]
1) **문단 하나만** 쓴다(2~5문장, 공백 포함 ${maxChars}자 이내). 앞뒤에 빈 줄·제목·소제목·해설을 붙이지 않는다.
2) 문단 끝에 근거 카드 번호를 [C1] 형식으로 모두 붙인다(여러 장이면 [C1][C2][C3]).
3) 구분선(${SPLIT})·"보완 필요" 목록은 쓰지 않는다. 이 출력은 초안의 일부이지 완성본이 아니다.`
}

/** 카드를 프롬프트용 블록으로. 번호(C1..)가 곧 인용 마커가 된다. */
function renderCards(cards: CardRow[]): string {
  return cards
    .map((c, i) => {
      const result = c.result_metric ?? c.result_narrative ?? ''
      const tags = [...c.skill_tags, ...c.competency_tags].join(', ')
      return [
        `[C${i + 1}] ${c.title}${c.period ? ` (${c.period})` : ''}`,
        c.star_s && `- 상황: ${c.star_s}`,
        c.star_t && `- 과제: ${c.star_t}`,
        c.star_a && `- 행동: ${c.star_a}`,
        result && `- 결과: ${result}`,
        tags && `- 태그: ${tags}`,
      ]
        .filter(Boolean)
        .join('\n')
    })
    .join('\n\n')
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    if (req.method !== 'POST') return err('VALIDATION_FAILED', 'POST only', 400)
    if (!req.headers.get('Authorization'))
      return err('UNAUTHORIZED', 'Authorization 헤더가 없습니다.', 401)

    const body = await req.json().catch(() => ({}))
    const docType: DocType = PROMPT_KEY[body.doc_type as DocType]
      ? (body.doc_type as DocType)
      : 'coverletter'

    const cardIds: string[] = (Array.isArray(body.card_ids) ? body.card_ids : [])
      .filter((v: unknown): v is string => typeof v === 'string' && UUID_RE.test(v))
      .slice(0, 8)
    if (cardIds.length === 0)
      return err(
        'VALIDATION_FAILED',
        '근거 카드(card_ids)가 필요합니다.',
        400,
        '먼저 매칭(EF5)으로 근거 카드를 고르세요. 근거 없이 초안을 만들지 않습니다.',
      )

    // 부분 생성 모드 — 우측 패널에서 카드 여러 장을 에디터로 끌어다 놓았을 때.
    // 초안 전체가 아니라 문단 하나를 만들어 커서 자리에 끼워 넣는다.
    const mode: 'full' | 'segment' = body.mode === 'segment' ? 'segment' : 'full'

    const question = (body.question ?? {}) as {
      no?: number
      text?: string
      max_chars?: number
    }
    const maxChars = Math.min(
      3000,
      Math.max(200, Number(question.max_chars ?? body.max_chars ?? 800) || 800),
    )
    const temperature = Math.min(
      0.7,
      Math.max(0, Number(body.params?.temperature ?? 0.3) || 0.3),
    )
    // EF5 가 알려준 "근거 카드가 없는 요구항목". 모델이 이것을 있는 것처럼 쓰지 않게 명시한다.
    // segment 는 문단 하나짜리 부분 생성이라 "보완 필요"를 판단할 자리가 아니다(초안 전체의 몫).
    const unmet: string[] =
      mode === 'segment'
        ? []
        : (Array.isArray(body.unmet) ? body.unmet : [])
            .filter((v: unknown): v is string => typeof v === 'string')
            .slice(0, 20)

    const sb = userClient(req)

    // ── 근거 카드 조회 (RLS + 승인 카드만) ─────────────────
    const { data: cardData, error: cardErr } = await sb
      .from('rd_cards')
      .select(
        'id,title,period,star_s,star_t,star_a,result_metric,result_narrative,skill_tags,competency_tags,status',
      )
      .in('id', cardIds)
      .eq('status', 'approved')
    if (cardErr) return err('INTERNAL', '카드 조회 실패', 500, String(cardErr.message))

    // 요청 순서(=매칭 점수 순서)를 유지한다. 번호 C1..CN 이 그 순서로 붙는다.
    const byId = new Map((cardData as CardRow[]).map((c) => [c.id, c]))
    const cards = cardIds.map((id) => byId.get(id)).filter((c): c is CardRow => !!c)
    if (cards.length === 0)
      return err(
        'VALIDATION_FAILED',
        '승인된 근거 카드를 찾을 수 없습니다.',
        400,
        '카드가 삭제되었거나 아직 승인(approved)되지 않았습니다. 초안은 승인 카드만 근거로 씁니다.',
      )
    const missing = cardIds.length - cards.length

    // ── 마스킹 재검증 (K7 — 여기서 걸리면 LLM 을 호출하지 않는다) ──
    // 검사 범위는 **카드에서 온 텍스트**다. 카드는 사용자의 사적인 볼트에서 왔고
    // 클라이언트 마스킹을 통과했어야 하므로, 새는 값이 있다면 파이프라인 결함이다.
    // 공고 필드(제목·기관명)는 공식 API 의 공개 정보이므로 검사 대상이 아니다 —
    // 검사하면 "○○보안 팀장 채용" 같은 정상 공고명이 person 규칙에 걸려 생성이 막힌다.
    const cardText = cards
      .map((c) =>
        [
          c.title,
          c.period,
          c.star_s,
          c.star_t,
          c.star_a,
          c.result_metric,
          c.result_narrative,
          ...c.skill_tags,
          ...c.competency_tags,
        ]
          .filter(Boolean)
          .join('\n'),
      )
      .join('\n')
    const leaks = detectSensitive(cardText)
    if (leaks.length > 0)
      return err(
        'MASKING_MISSING',
        '근거 카드에 마스킹되지 않은 민감정보가 남아 있어 생성을 중단했습니다.',
        422,
        `감지 유형: ${leaks.map((h) => h.kind).join(', ')} — ` +
          '임포트 단계의 마스킹을 다시 실행하거나 해당 카드를 수정해 주세요. ' +
          '(값은 서버에 기록하지 않습니다)',
      )

    // ── 공고 맥락 (있으면) ────────────────────────────────
    let jobId: string | null = UUID_RE.test(body.job_id ?? '') ? body.job_id : null
    if (!jobId && UUID_RE.test(body.application_id ?? '')) {
      const { data: app } = await sb
        .from('rd_applications')
        .select('job_id')
        .eq('id', body.application_id)
        .maybeSingle()
      jobId = app?.job_id ?? null
    }
    let jobBlock = ''
    let jobCompany: string | null = null
    if (jobId) {
      const { data: job } = await sb
        .from('rd_jobs')
        .select('title,company,requirements')
        .eq('id', jobId)
        .maybeSingle()
      if (job) {
        jobCompany = typeof job.company === 'string' ? job.company : null
        const req = (job.requirements ?? {}) as Record<string, unknown>
        const list = (k: string) =>
          Array.isArray(req[k]) ? (req[k] as unknown[]).filter((x) => typeof x === 'string') : []
        jobBlock = [
          '[지원 공고]',
          job.title && `직무: ${job.title}`,
          job.company && `기관: ${job.company}`,
          list('skills').length && `요구 기술: ${list('skills').join(', ')}`,
          list('keywords').length && `요구 키워드: ${list('keywords').join(', ')}`,
        ]
          .filter(Boolean)
          .join('\n')
      }
    }

    // ── 프롬프트 조립 ─────────────────────────────────────
    const { data: prompt } = await sb
      .from('rd_prompts')
      .select('content')
      .eq('key', PROMPT_KEY[docType])
      .eq('is_active', true)
      .maybeSingle()

    const base =
      prompt?.content ??
      '당신은 지원자의 승인된 경험 카드만 근거로 문서 초안을 씁니다. 창작하지 않습니다.'

    // 항목 가이드(지원동기·직무역량·강점·포부)는 문항 텍스트로 고른다. 못 고르면 넣지 않는다.
    // 부분 생성(segment)에는 붙이지 않는다 — 문단 하나에 항목 전체의 흐름을 요구하면 글이 겹친다.
    const guide = mode === 'full' && docType === 'coverletter' ? pickGuide(question.text ?? '') : null
    // 문항에 답하는 법·서술 층위·문단 골격. 항목 가이드와 달리 **full·segment 양쪽 모두**에 붙는다
    // (끼워 넣는 문단이라고 층위가 달라질 이유가 없다). 이력서·경력기술서에는 붙이지 않는다.
    const level = docType === 'coverletter' ? narrativeRules(mode) : ''
    const rules =
      mode === 'segment'
        ? segmentRules(maxChars, cards.length)
        : lockedRules(maxChars, cards.length)

    const system = [base, guide ? renderGuide(guide) : '', level, rules]
      .filter(Boolean)
      .join('\n')

    const userText = [
      jobBlock,
      question.text
        ? `[문항${question.no ? ` ${question.no}` : ''}]\n${question.text}\n(권장 분량: ${maxChars}자)`
        : `[요청]\n${docType === 'coverletter' ? '자기소개서' : '이력서·경력기술서'} 초안을 작성하라.`,
      mode === 'segment'
        ? `[요청]\n위 문항의 초안에 끼워 넣을 문단 하나를, 아래 근거 카드 ${cards.length}장을 묶어 작성하라.`
        : '',
      typeof body.style === 'string' && body.style.trim()
        ? `[문체 요청]\n${body.style.trim().slice(0, 200)}`
        : '',
      `[근거 카드] (총 ${cards.length}장)\n${renderCards(cards)}`,
      unmet.length
        ? `[근거 카드가 없는 요구항목]\n${unmet.join(', ')}\n` +
          '→ 이 항목들은 경험 근거가 없다. 본문에서 있는 것처럼 쓰지 말고 보완 필요에 그대로 남겨라.'
        : '',
    ]
      .filter(Boolean)
      .join('\n\n')

    let llm: { content: string; finishReason: string | null; usage: Record<string, unknown> }
    try {
      llm = await chatFull(
        [
          { role: 'system', content: system },
          { role: 'user', content: userText },
        ],
        // 분량(자) → 토큰 여유. 한국어는 대략 1자≈1토큰보다 조금 적게 잡히지만 넉넉히 준다.
        { temperature, maxTokens: Math.min(4000, Math.round(maxChars * 2.2) + 400) },
      )
    } catch (e) {
      return err('UPSTREAM_ERROR', 'LLM 호출 실패', 502, String(e).slice(0, 200))
    }

    // ── 후처리: 본문 / 보완 필요 분리 + 인용 검증 ──────────
    const split = splitDraft(llm.content)
    // EF5 가 준 unmet 과 모델이 스스로 밝힌 항목을 합친다(중복 제거).
    const needsSupplement = [...new Set([...unmet, ...split.supplement])].slice(0, 20)

    const cited = verifyCitations(split.draft, cards.length)

    // 조직 고유명칭을 성격으로 바꾼다. 프롬프트에 "쓰지 말라"고 적어 두었는데도 그대로 나온 적이
    // 있어(2026-07-29) 출력에서 한 겹 더 건다 — 프롬프트는 요청이고 보증이 아니다.
    // 지원 대상 기업 이름은 그 회사에 내는 글이므로 건드리지 않는다.
    const masked = maskOrgNames(cited.draft, [jobCompany].filter((v): v is string => !!v))
    const draft = masked.text
    const citations = cited.used.map((i) => ({
      marker: `C${i}`,
      card_id: cards[i - 1].id,
      title: cards[i - 1].title,
    }))

    // 0건·이상 상황은 반드시 사유를 남긴다(EF1 의 교훈).
    const notes: string[] = []
    if (missing > 0)
      notes.push(`요청한 카드 ${missing}장은 미승인·삭제 상태여서 근거에서 제외했습니다.`)
    if (citations.length === 0)
      notes.push(
        '본문에 [C#] 인용이 없습니다 — 근거 역추적이 불가능한 초안이므로 그대로 확정하지 마세요.',
      )
    if (cited.bogus > 0)
      notes.push(`존재하지 않는 카드 번호를 가리킨 인용 ${cited.bogus}건을 본문에서 제거했습니다.`)
    // 모델이 규칙을 어기고 조직 이름을 쓴 경우 — 고쳤다는 사실을 숨기지 않는다.
    if (masked.hits.length > 0)
      notes.push(
        `본문에 남은 조직 이름 ${masked.hits.length}건을 그 기관의 성격으로 바꿨습니다(${[
          ...new Set(masked.hits.map((h) => h.from)),
        ]
          .slice(0, 3)
          .join(', ')}).`,
      )
    // 분량 초과는 자소서에서 치명적이다(접수가 거부된다) — 조용히 넘기지 않는다.
    const charCount = draft.replace(/\[C\d+\]/g, '').length
    if (charCount > maxChars)
      notes.push(
        `권장 분량 ${maxChars}자를 ${charCount - maxChars}자 초과했습니다(현재 ${charCount}자). 제출 전 줄여 주세요.`,
      )
    if (llm.finishReason === 'length')
      notes.push(
        `분량 제한(max_tokens)에 걸려 문장이 끊겼을 수 있습니다(finish_reason=length, completion_tokens=${llm.usage.completion ?? '?'}).`,
      )
    // segment 는 구분선을 쓰지 말라고 지시한 모드다 — 없는 게 정상이므로 경고하지 않는다.
    if (mode === 'full' && !split.hadSplit)
      notes.push('모델이 구분선을 출력하지 않아 "보완 필요"는 EF5 의 unmet 만 반영했습니다.')

    return ok({
      draft_md: draft,
      char_count: charCount,
      max_chars: maxChars,
      citations,
      needs_supplement: needsSupplement,
      ai_generated: true,
      doc_type: docType,
      mode,
      /** 어떤 항목 가이드를 적용했는지(문항이 4항목 중 무엇으로 읽혔는지 확인용). */
      item_guide: guide?.label ?? null,
      question_no: question.no ?? null,
      note: notes.length ? notes.join(' ') : null,
    })
  } catch (e) {
    return err('INTERNAL', String(e), 500)
  }
})
