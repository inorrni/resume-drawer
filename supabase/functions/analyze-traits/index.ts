// 성향 분석 — **업로드 파일 + 승인 경험카드**를 함께 근거로 Solar 가 평가한다.
//
// ⚠️ 이력: v1 "승인 카드 기반" → v2 "파일 기반"(2026-07-27) → **v3 둘을 합산**(2026-07-29).
//    v1 을 되살린 것이 아니라, v2 의 파일 근거에 카드의 역량 태그 + STAR 를 더한 것이다.
//    (교체는 주석 처리 후 확인·삭제 — 리포 CLAUDE.md "코드 교체 규칙")
//
// 설계 요지(EF1 과 같은 원칙):
//  - 파일의 파싱·마스킹은 **브라우저에서** 끝내고 서버는 발췌만 받는다. 원문·경로는 오지 않는다.
//  - 카드는 클라이언트가 실어 보내지 않는다. 서버가 사용자 토큰으로 `rd_cards` 를 직접 읽는다
//    (RLS 로 본인 것만 보이고, 페이로드도 커지지 않는다).
//  - 각 지표는 **−5 ~ +5 정수**. 근거가 없으면 **0 + "근거를 찾지 못함"** 으로 정직하게 남긴다.
//  - 지표마다 근거/판단/결과물 3단을 받아 화면의 지표 아래에 그대로 붙인다.
//  - 분석 한 번 = **버전 한 벌**. `trait_meta.history` 에 최근 10개를 쌓아 화면에서 골라 본다
//    (별도 테이블을 만들지 않기로 결정 — 2026-07-29).
import { userClient } from '../_shared/supabaseClient.ts'
import { chatFull, type ChatResult } from '../_shared/llm.ts'
import { detectSensitive } from '../_shared/mask.ts'
import { ok, err } from '../_shared/response.ts'
import { cors } from '../_shared/cors.ts'

/** 고정 10축. 화면(TraitView / traitData.traitRows)과 이름이 일치해야 한다. */
const TRAITS = [
  '성취지향',
  '문제해결',
  '협업/소통',
  '정서안정',
  '유연성',
  '분석적 사고',
  '주도성',
  '책임감',
  '학습지향',
  '창의성',
] as const

const RULES = `
[역할]
당신은 사용자의 자료를 읽고 아래 10개 성향 항목을 평가한다. 자료는 두 종류다.
 · [업로드 자료] 성격·강점 검사 결과, 동료 피드백, 자기서술 등
 · [경험카드] 사용자가 **직접 검토해 승인한** 경험 기록. 역량 태그와 STAR(상황·과제·행동·결과)로 되어 있다.

[절대 규칙]
- 아래 [업로드 자료] 와 [경험카드] 에 실제로 적힌 내용만 근거로 삼는다. 추측·일반론·창작 금지.
- 두 종류를 **함께** 본다. 한쪽에만 근거가 있어도 된다.
  · 경험카드 절은 **태그 빈도(전체 집계) + STAR 전문(최근 일부) + 제목 목록** 순서로 온다.
    카드가 많으면 전문은 일부만 실리지만, **태그 빈도는 전체 카드를 센 값**이다.
  · **역량 태그 빈도**는 사용자가 승인한 역량이므로 그 항목의 양수 근거로 본다.
    횟수가 많을수록 그 성향이 뚜렷하다고 본다(예: "문제해결 23회" → 강한 근거).
  · 경험카드의 **STAR 본문**(특히 행동 A 와 결과 R)에서 성향이 드러나는 서술을 찾는다.
  · 업로드 자료와 경험카드가 **엇갈리면** 그 사실을 geun 에 적고, 검사 결과보다
    실제 행동 기록(카드)에 더 무게를 둔다.
- geun(근거)에는 어디서 나온 근거인지 밝힌다(예: "경험카드 「…」의 행동", "강점검사 결과").
- 각 항목의 value 는 **−5 ~ +5 정수**다.
  · 자료가 그 성향을 **강점**으로 말하면 **양수(+1 ~ +5)**
  · 자료가 그 성향을 **약점·보완 필요**로 말하면 **반드시 음수(−1 ~ −5)**. 0 으로 두지 말 것.
  · 자료에 언급이 **아예 없을 때만** 0.
- **근거가 자료에 없을 때만** value 0 + geun "자료에서 근거를 찾지 못함". 억지 점수 금지.
- 반대로 **근거가 있으면 0 을 주지 말 것.** geun 을 쓸 수 있는데 value 가 0 이면 모순이다.
- 항목 10개를 **하나씩 자료 전체에서 찾아본 뒤** 답하라. 자료에 소제목·목록으로 적힌 항목명
  (예: "분석적 사고", "학습 태도")을 놓치지 말 것.
- geun(근거): 어느 자료의 어떤 서술을 보고 그렇게 판단했는지. 자료의 표현을 살려 40자 내외.
- pan(판단): 그 근거가 이 성향에 대해 무엇을 말하는지. 40자 내외.
- gyeol(결과물): 실제 업무·지원 상황에서 어떻게 나타날지. 40자 내외.
- comment(종합 코멘트): 전체를 아우르는 서술을 **480~520자**로. 강점과 보완점을 함께 담는다.
  · **글자 수·분량을 본문에 적지 말 것**("(500자)" 같은 표기 금지).
  · 위에서 매긴 value 와 **모순되지 않게** 쓴다. 0 으로 둔 항목을 강점이라고 말하지 말 것.
- 마스킹 자리표시자({담당자}, {이메일} 등)는 그대로 두고 복원하려 하지 말 것.
- **마크다운을 쓰지 말 것.** 굵게(**...**)·목록 기호·표를 넣지 않는다. 값은 그냥 문자열이다.
  (강조 기호는 화면에 그대로 노출되고, 길이만 늘려 응답이 잘리게 만든다.)
- 각 필드의 글자 수를 지켜라. 길게 쓰면 JSON 이 끝까지 나오지 못해 결과가 버려진다.

[출력 형식]
아래 JSON 객체 **하나만** 출력한다(코드블록·설명 금지):
{"traits":{"성취지향":{"value":0,"geun":"","pan":"","gyeol":""}, ... 10개 전부 ...},
 "comment":"..."}`

/** 코드블록·앞뒤 설명을 흡수하고 최상위 객체만 꺼낸다(EF1 파서와 같은 방식). */
function extractJsonObject(raw: string): string {
  const text = raw.replace(/```(?:json)?/gi, '').trim()
  const start = text.indexOf('{')
  if (start < 0) return text
  let depth = 0
  let inStr = false
  let esc = false
  for (let i = start; i < text.length; i++) {
    const ch = text[i]
    if (inStr) {
      if (esc) esc = false
      else if (ch === '\\') esc = true
      else if (ch === '"') inStr = false
      continue
    }
    if (ch === '"') inStr = true
    else if (ch === '{') depth++
    else if (ch === '}') {
      depth--
      if (depth === 0) return text.slice(start, i + 1)
    }
  }
  return text.slice(start)
}

/**
 * **잘린 JSON 을 살린다.**
 *
 * 2026-07-29: 카드 7장 + 파일 4개로 분석했더니 출력이 길어져 객체를 닫지 못한 채 끝났다
 * (tail 이 `…필요하다."` 로 끝나고 `}` 가 없었다). 그대로 두면 멀쩡히 나온 앞쪽 9개 항목까지
 * 통째로 버려진다 — 열린 문자열·괄호를 닫아 **받은 데까지는 쓴다**.
 * 근거가 안 온 항목은 어차피 뒤에서 0 + "근거를 찾지 못함" 으로 정직하게 남는다.
 */
function repairTruncatedJson(text: string): string {
  let inStr = false
  let esc = false
  let depth = 0
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (inStr) {
      if (esc) esc = false
      else if (ch === '\\') esc = true
      else if (ch === '"') inStr = false
      continue
    }
    if (ch === '"') inStr = true
    else if (ch === '{') depth++
    else if (ch === '}') depth--
  }

  let out = text
  if (inStr) out += '"' // 문자열 한가운데서 끊긴 경우
  // 값이 오다 만 꼬리 정리: `…, "학습지향":` / `…,` 는 그대로 두면 파싱이 안 된다.
  out = out.replace(/,\s*$/, '')
  out = out.replace(/(?:,\s*)?"[^"]*"\s*:\s*$/, '')
  out = out.replace(/,\s*$/, '')
  for (let i = 0; i < depth; i++) out += '}'
  return out
}

const clampValue = (n: unknown): number => {
  const v = typeof n === 'number' ? n : Number(n)
  if (!Number.isFinite(v)) return 0
  return Math.max(-5, Math.min(5, Math.round(v)))
}
/** 문자열 정리 — 모델이 넣는 마크다운 강조(**...**)를 걷어낸다. 화면에 그대로 노출되기 때문. */
const str = (v: unknown, max = 120): string =>
  typeof v === 'string' ? v.replace(/\*\*/g, '').trim().slice(0, max) : ''

interface Passage {
  name?: string
  date?: string
  text?: string
}

/** rd_cards 에서 성향 판단에 쓰는 열만. 원문 인용·해시는 읽지 않는다. */
interface CardRow {
  title: string | null
  period: string | null
  star_s: string | null
  star_t: string | null
  star_a: string | null
  result_metric: string | null
  result_narrative: string | null
  competency_tags: string[] | null
  skill_tags: string[] | null
}

/**
 * 카드가 늘어나도(100장·500장) 프롬프트가 터지지 않게 하는 상한.
 *
 * 카드 한 장 전문이 400~600자라 100장이면 4~6만 자(3~5만 토큰)다. 컨텍스트·비용·지연이
 * 모두 감당이 안 되고, 긴 입력의 중간은 모델이 잘 읽지도 않는다. 그래서 **두 갈래**로 나눈다.
 *  · 역량/기술 태그 → **전체 카드를 세어** 빈도로 넣는다(토큰 거의 안 든다. 성향 신호의 핵심).
 *  · STAR 전문   → **최근 승인 N장만**. 나머지는 제목 + 역량 태그 한 줄로.
 */
const FULL_CARDS = 15
const LIST_CARDS = 60
/** 카드 한 필드의 글자 상한 — 유난히 긴 카드 하나가 프롬프트를 독점하지 않게. */
const FIELD_MAX = 300

const cut = (s: string | null, n = FIELD_MAX) => (s ?? '').trim().slice(0, n)

/** 카드 한 장 → STAR 전문 블록. 빈 칸은 줄째로 뺀다(빈 라벨은 모델을 헷갈리게 한다). */
function cardBlock(c: CardRow, i: number): string {
  const head = `[경험카드 ${i + 1}] ${cut(c.title, 80) || '제목 없음'}${
    c.period ? ` (${cut(c.period, 40)})` : ''
  }`
  const lines = [
    c.competency_tags?.length ? `역량 태그: ${c.competency_tags.join(', ')}` : '',
    c.skill_tags?.length ? `기술 태그: ${c.skill_tags.join(', ')}` : '',
    c.star_s ? `S(상황): ${cut(c.star_s)}` : '',
    c.star_t ? `T(과제): ${cut(c.star_t)}` : '',
    c.star_a ? `A(행동): ${cut(c.star_a)}` : '',
    c.result_metric ? `R(정량): ${cut(c.result_metric, 120)}` : '',
    c.result_narrative ? `R(서술): ${cut(c.result_narrative)}` : '',
  ].filter(Boolean)
  return `${head}\n${lines.join('\n')}`
}

/** 태그 빈도 집계 → `문제해결 23회 · 주도성 15회` (많은 순). */
function tally(cards: CardRow[], key: 'competency_tags' | 'skill_tags'): string {
  const m = new Map<string, number>()
  for (const c of cards)
    for (const t of c[key] ?? []) {
      const k = String(t).trim()
      if (k) m.set(k, (m.get(k) ?? 0) + 1)
    }
  return [...m.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 40)
    .map(([t, n]) => `${t} ${n}회`)
    .join(' · ')
}

/** 승인 카드 전체 → 프롬프트에 넣을 [경험카드] 절. 카드 수와 무관하게 크기가 일정하다. */
function buildCardsSection(cards: CardRow[]): string {
  const comp = tally(cards, 'competency_tags')
  const skill = tally(cards, 'skill_tags')
  const full = cards.slice(0, FULL_CARDS)
  const rest = cards.slice(FULL_CARDS, LIST_CARDS)

  return [
    `[경험카드] 승인 ${cards.length}장`,
    comp ? `· 역량 태그 빈도(전체 ${cards.length}장 집계): ${comp}` : '',
    skill ? `· 기술 태그 빈도(전체 ${cards.length}장 집계): ${skill}` : '',
    '',
    `— STAR 전문 (최근 ${full.length}장) —`,
    full.map(cardBlock).join('\n\n'),
    rest.length
      ? `\n— 제목만 (그 밖의 ${rest.length}장) —\n` +
        rest
          .map(
            (c, i) =>
              `${FULL_CARDS + i + 1}. ${cut(c.title, 60) || '제목 없음'}` +
              (c.competency_tags?.length ? ` [${c.competency_tags.join(', ')}]` : ''),
          )
          .join('\n')
      : '',
    cards.length > LIST_CARDS
      ? `\n(그 밖 ${cards.length - LIST_CARDS}장은 제목을 생략했다. 위 태그 빈도에는 전부 포함돼 있다.)`
      : '',
  ]
    .filter(Boolean)
    .join('\n')
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    if (req.method !== 'POST') return err('VALIDATION_FAILED', 'POST only', 400)
    if (!req.headers.get('Authorization'))
      return err('UNAUTHORIZED', 'Authorization 헤더가 없습니다.', 401)

    const body = await req.json().catch(() => ({}))
    const raw: Passage[] = Array.isArray(body.passages) ? body.passages : []
    const passages = raw
      .filter((p) => typeof p?.text === 'string' && p.text.trim().length > 20)
      // 파일당 상한 — 검사 결과 PDF 는 길어질 수 있고, 전부 보낼 이유가 없다.
      .map((p) => ({
        name: str(p.name, 80) || '이름 없는 파일',
        date: str(p.date, 20),
        text: p.text!.slice(0, 6000),
      }))
      .slice(0, 8)

    // 마스킹 재검증(K7 과 같은 방어선) — 로컬에서 가렸어야 할 값이 남아 있으면 LLM 을 부르지 않는다.
    // 카드는 서버가 DB 에서 직접 읽으므로 이 검사 대상이 아니다(이미 저장된 본인 데이터).
    const joined = passages.map((p) => p.text).join('\n')
    const leaks = detectSensitive(joined)
    if (leaks.length > 0)
      return err(
        'MASKING_MISSING',
        '자료에 마스킹되지 않은 민감정보가 남아 있어 분석을 중단했습니다.',
        422,
        `감지 유형: ${[...new Set(leaks.map((h) => h.kind))].join(', ')} — ` +
          '파일을 다시 선택하거나 해당 부분을 지운 뒤 시도해 주세요. (값은 서버에 기록하지 않습니다)',
      )

    const sb = userClient(req)
    const { data: auth } = await sb.auth.getUser()
    const userId = auth?.user?.id
    if (!userId) return err('UNAUTHORIZED', '사용자를 확인할 수 없습니다.', 401)

    // 승인 카드(역량 태그 + STAR)를 근거에 더한다. 후보(pending)는 사용자가 아직
    // 확인하지 않은 AI 추출물이라 성향 점수에 넣지 않는다(2026-07-29 결정).
    const { data: cardData, error: cardErr } = await sb
      .from('rd_cards')
      .select(
        'title,period,star_s,star_t,star_a,result_metric,result_narrative,competency_tags,skill_tags',
      )
      .eq('status', 'approved')
      .order('created_at', { ascending: false })
      // 태그 빈도는 **전체 카드**로 세야 의미가 있어서 넉넉히 읽는다.
      // 프롬프트 크기는 buildCardsSection 이 잡으므로 여기서 줄일 필요가 없다.
      .limit(500)
    if (cardErr) return err('INTERNAL', '경험카드를 읽지 못했습니다.', 500, String(cardErr.message))
    const cards = (cardData ?? []) as CardRow[]

    if (passages.length === 0 && cards.length === 0)
      return err(
        'VALIDATION_FAILED',
        '분석할 자료가 없습니다.',
        400,
        '성향이 드러나는 파일(검사 결과·동료 피드백·자기서술 등)을 올리거나, ' +
          '경험카드를 승인해 주세요. 근거 없이 점수를 만들지 않습니다.',
      )

    const fileBlock = passages
      .map((p, i) => `[업로드 자료 ${i + 1}] ${p.name}${p.date ? ` (${p.date})` : ''}\n${p.text}`)
      .join('\n\n')
    const userMsg = [
      passages.length
        ? `[업로드 자료] (총 ${passages.length}개)\n${fileBlock}`
        : '[업로드 자료] 없음 — 경험카드만으로 판단한다.',
      cards.length ? buildCardsSection(cards) : '[경험카드] 없음 — 업로드 자료만으로 판단한다.',
    ].join('\n\n')

    // 잘림 진단에 completion_tokens 이 필요해 usage 까지 받는다(ChatResult 전체).
    let llm: ChatResult
    try {
      llm = await chatFull(
        [
          { role: 'system', content: `${RULES}\n\n[평가 항목]\n${TRAITS.join(' · ')}` },
          { role: 'user', content: userMsg },
        ],
        // 10항목 × 3단(각 40자) + 종합 코멘트 500자 = 한국어 기준 3000 토큰에 아슬아슬하다.
        // 카드까지 붙으면 모델이 더 길게 쓰다가 객체를 못 닫고 끊긴다(2026-07-29 실제 발생) — 넉넉히 준다.
        { temperature: 0.2, maxTokens: 6000 },
      )
    } catch (e) {
      return err('UPSTREAM_ERROR', 'LLM 호출 실패', 502, String(e).slice(0, 200))
    }

    const jsonText = extractJsonObject(llm.content)
    let parsed: Record<string, unknown>
    /** 잘린 응답을 복구해서 썼는지 — 사용자에게 숨기지 않고 알린다. */
    let truncated = false
    try {
      parsed = JSON.parse(jsonText)
    } catch {
      try {
        parsed = JSON.parse(repairTruncatedJson(jsonText))
        truncated = true
      } catch {
        return err(
          'UPSTREAM_ERROR',
          '성향 분석 응답을 해석하지 못했습니다.',
          502,
          `finish_reason=${llm.finishReason} len=${llm.content.length} ` +
            `completion_tokens=${llm.usage.completion ?? '?'} ` +
            `tail=${JSON.stringify(llm.content.slice(-220))}`,
        )
      }
    }

    const rawTraits = (parsed.traits ?? {}) as Record<string, Record<string, unknown>>
    const results: Record<string, { value: number; geun: string; pan: string; gyeol: string }> = {}
    const scores: Record<string, number> = {}
    let missing = 0
    for (const name of TRAITS) {
      const t = rawTraits[name] ?? {}
      const value = clampValue(t.value)
      const geun = str(t.geun) || '자료에서 근거를 찾지 못함'
      if (!str(t.geun)) missing++
      results[name] = { value, geun, pan: str(t.pan), gyeol: str(t.gyeol) }
      scores[name] = value
    }

    // 모델이 분량 지시를 본문에 적어 버리는 일이 잦다("(500자)", "약 500자") — 결정적으로 제거한다.
    // 프롬프트로 여러 번 막아도 새 나와서, 후처리로 확실히 끊는다.
    const comment = str(parsed.comment, 900)
      .replace(/[（(]\s*(약\s*)?\d{2,4}\s*자\s*[)）]\s*$/g, '')
      .replace(/\s*[-—·]?\s*(약\s*)?\d{2,4}\s*자\s*$/g, '')
      .trim()
    const computed_at = new Date().toISOString()
    const model = Deno.env.get('LLM_MODEL_RESUME') ?? 'solar-pro3'
    const evidence = passages.map((p) => ({ name: p.name, date: p.date }))

    // ── 버전 적립 ──
    // 새 분석은 **major +1**(v2 → v3), 사용자가 슬라이더로 고쳐 저장하면 **minor +1**(v3 → v3.1).
    // minor 는 클라이언트(useSaveTraitScores)가 올린다. 소수(2.1)로 담지 않는 이유:
    // 2.9 다음이 2.10 인데 숫자로는 2.1 과 같아져 정렬·비교가 깨진다.
    const { data: prof } = await sb
      .from('rd_profiles')
      .select('trait_meta')
      .eq('user_id', userId)
      .maybeSingle()
    const prevMeta = (prof?.trait_meta ?? {}) as Record<string, unknown>
    const prevHistory = Array.isArray(prevMeta.history)
      ? (prevMeta.history as Record<string, unknown>[])
      : []
    const version =
      prevHistory.reduce((m, h) => Math.max(m, Number(h.version) || 0), 0) + 1

    const snapshot = {
      version,
      revision: 0,
      computed_at,
      model,
      source: 'files+cards',
      file_count: passages.length,
      card_count: cards.length,
      evidence,
      results,
      comment,
      values: scores,
    }

    const meta = {
      ...snapshot,
      /** AI 가 낸 값. 사용자가 슬라이더로 고치면 trait_scores 만 바뀌고 이건 남는다. */
      ai_values: scores,
      /** 최신이 앞. 프로필 row 가 무한정 커지지 않게 10개만 남긴다. */
      history: [snapshot, ...prevHistory].slice(0, 10),
    }

    const { error: upErr } = await sb
      .from('rd_profiles')
      .update({ trait_scores: scores, trait_meta: meta, updated_at: computed_at })
      .eq('user_id', userId)
    if (upErr) return err('INTERNAL', '성향 저장 실패', 500, String(upErr.message))

    return ok({
      results,
      comment,
      evidence,
      model,
      computed_at,
      version,
      revision: 0,
      card_count: cards.length,
      file_count: passages.length,
      values: scores,
      note:
        [
          `근거: 업로드 파일 ${passages.length}개 · 승인 경험카드 ${cards.length}장` +
            (cards.length > FULL_CARDS
              ? ` (역량 태그는 ${cards.length}장 전체를 집계하고, STAR 전문은 최근 ${FULL_CARDS}장을 읽었습니다)`
              : ''),
          truncated
            ? 'AI 응답이 끝까지 오지 않아 받은 데까지만 반영했습니다. 다시 분석하면 채워질 수 있어요.'
            : '',
          missing > 0
            ? `${missing}개 항목은 자료에서 근거를 찾지 못해 0(기본값)으로 두었습니다.`
            : '',
          // 분량은 모델이 잘 지키지 못한다 — 숨기지 않고 알린다.
          comment.length < 400
            ? `종합 코멘트가 ${comment.length}자로 짧게 나왔습니다(목표 500자). 자료를 더 올리면 길어집니다.`
            : '',
        ]
          .filter(Boolean)
          .join(' ') || null,
    })
  } catch (e) {
    return err('INTERNAL', String(e), 500)
  }
})
