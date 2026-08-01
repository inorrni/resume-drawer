// EF enrich-job-detail — 공고문 PDF 텍스트 → 상세내용(지원자격·전형절차·결격사유…) 구조화.
//
// 왜 필요한가: ALIO detail.do 는 aplyQlfcCn(지원자격)·scrnprcdrMthdExpln(전형절차)·
// disqlfcRsn(결격사유)을 **빈 값으로 주는 기관이 많다**. 그 내용은 첨부 공고문 PDF 안에 있다.
// 실측(한국해양교통안전공단 제3차, 2026-07-28): 20페이지 22,307자, 텍스트 레이어 정상,
// p2 응시자격·임용결격사유 / p3 채용분야별 자격기준 전문이 그대로 들어 있었다.
//
// 역할 분담(EF1 import-extract-cards 와 같은 원칙): **파싱은 클라이언트**가 한다.
//   FE: fetch-attachment 로 PDF 를 받아 pdf.js 로 페이지별 텍스트 추출 → pages[] 로 전달
//   여기: 관련 페이지 선별 → Solar 로 필드 재배열 → rd_jobs.detail_ai 저장
// 서버는 추론만 하고 원문 PDF 를 보관하지 않는다.
//
// 환각 방어: 원본 `detail` 은 절대 건드리지 않고 `detail_ai` 에만 쓴다. 프롬프트에서
// "발췌에 없는 내용 금지·없으면 빈 문자열"을 강제하고, 근거 페이지 번호를 함께 받아 저장한다.
import { userClient } from '../_shared/supabaseClient.ts'
import { chatFull } from '../_shared/llm.ts'
import { ok, err } from '../_shared/response.ts'
import { cors } from '../_shared/cors.ts'

/**
 * LLM 에 넣을 본문 예산(자).
 * 처음엔 14,000자로 잘랐는데 20페이지 중 7페이지가 누락돼 요약이 부실해졌다(실측 2026-07-28).
 * 공고문 전문은 좌표 복원 후에도 2만자 남짓이고 Solar Pro 3 컨텍스트에 충분히 들어간다 —
 * 애초에 자를 필요가 없었다. 그래도 상한은 둔다(비정상적으로 긴 첨부 방어).
 */
const CHAR_BUDGET = 30000

/** 이 말이 있는 페이지가 우리가 원하는 서술이 적힌 페이지다(실측 p1~p5 에 집중). */
const RELEVANT =
  /(응시\s*자격|지원\s*자격|자격\s*기준|자격\s*요건|우대|가점|전형|절차|시험|면접|평가|배점|가중치|선발\s*배수|결격|제출\s*서류|구비\s*서류|일정|접수\s*기간|채용\s*분야|직렬|직급|인원|근무지|연봉)/

/** 채울 수 있는 항목과 그 정의(프롬프트에 그대로 들어간다). */
const FIELD_DEF = {
  // roles(채용분야 표)·evaluation(전형 배점 표) 는 **뺐다**(2026-07-28 결정).
  // 좌표 복원으로 셀 경계는 찾아도 병합셀의 행 소속(rowspan)은 PDF 텍스트 레이어에 없다
  // — 그 정보는 표의 선에만 있다. 실제로 모델이 조각을 합치지 못해 열 수가 행마다 다른
  // 깨진 표가 나왔고(연봉이 별도 행으로 떠 그럴듯하게 틀린 값이 보였다), 합치라고 시키는 것은
  // 추측을 요구하는 일이라 환각 위험으로 되돌아간다. 표는 화면에서 **원문 PDF 를 직접 띄워** 보여준다.
  // 되살릴 경우의 정의는 아래와 같았다:
  //   roles: '채용 분야 표. 마크다운 표로. 열은 원문 그대로(직렬|채용분야|직급|인원|근무지|연봉|임용일).'
  //   evaluation: '전형 단계별 평가 항목과 배점·가중치(선발배수 포함). 표면 마크다운 표로.'
  qualifications:
    'qualifications: 응시자격·자격기준(공통 자격 + 채용분야별 자격요건). 분야별 요건이 표면 **마크다운 표**로, 서술이면 "분야명: 요건" 으로 줄바꿈해 나열.',
  preferred: 'preferred: 우대사항·가점 대상(가점율 포함).',
  process: 'process: 전형 절차·단계별 평가 방법.',
  disqualification: 'disqualification: 임용 결격사유.',
  documents: 'documents: 제출 서류.',
  schedule: 'schedule: 접수기간·전형 일정.',
} as const
type Field = keyof typeof FIELD_DEF
const FIELDS = Object.keys(FIELD_DEF) as Field[]

/**
 * 각 항목에 대응하는 **API 원본 필드**(detail.do). 여기에 이미 내용이 있으면 AI 에게 요청하지 않는다.
 * 왜: 같은 내용이 원본 서술 섹션과 AI 섹션에 두 번 나와 화면이 두 배로 길어진다(실측 2026-07-28
 * 한국해양교통안전공단 — API 가 준 disqlfcRsn 과 AI 결격사유가 거의 동일했다).
 * 부수 효과로 프롬프트·출력 토큰도 준다.
 * documents·schedule 은 API 에 대응 필드가 없다(접수기간 날짜뿐이라 전형일정을 대신하지 못한다).
 */
const API_COUNTERPART: Record<Field, string[]> = {
  // documents·schedule 은 API 에 대응 필드가 없다(접수기간 날짜뿐이라 전형일정을 대신 못 한다).
  qualifications: ['aplyQlfcCn'],
  preferred: ['prefCn', 'prefCondCn'],
  process: ['scrnprcdrMthdExpln'],
  disqualification: ['disqlfcRsn'],
  documents: [],
  schedule: [],
}

/** API 필드가 이 길이는 되어야 '이미 있다'고 본다('-', '해당없음' 같은 값을 걸러낸다). */
const API_MIN_CHARS = 20

const contractOf = (want: Field[]): string => `
반드시 아래 형태의 JSON 객체 하나만 출력하라(코드블록·설명·주석 금지):
{${want.map((f) => `"${f}":""`).join(',')},"source_pages":[]}`

const rulesOf = (want: Field[], covered: Field[]): string => `
[절대 규칙]
- 제공된 [공고문 발췌] 안에 있는 내용만 쓴다. 추측·창작·일반론·다른 기관 관행 금지.
- 해당 내용이 발췌에 없으면 그 항목은 **빈 문자열 ""** 로 둔다. 채우려고 만들어내지 말 것.
- 원문 표현을 최대한 유지한다. 요약할 때도 조건·숫자·기간·자격증명은 **그대로** 옮긴다.
- source_pages 에는 근거가 된 페이지 번호(발췌의 [p번호])만 숫자로 담는다.
- 위에 적힌 키만 출력한다. 다른 키는 만들지 말 것.

[표 다루기]
- 발췌의 ' | ' 는 **원문 표의 셀 경계**다(좌표로 복원한 것).
- 열 수가 일정한 단순 표(구분|일정, 구분|제출서류 등)는 마크다운 표로 옮긴다.
- **병합셀이 섞여 조각이 세로로 쪼개진 표는 옮기지 말 것**(행 소속을 알 수 없어 틀린 표가 된다).
  그런 표는 그 항목을 빈 문자열로 두면 된다 — 화면이 원문 PDF 를 직접 띄워 보여준다.
- 옮기는 표에서 어떤 칸이 확실하지 않으면 **그 칸만 빈칸**으로 두고 임의의 값을 넣지 말 것.

[항목 정의]
- 같은 내용을 두 항목에 중복해서 쓰지 말 것. 각 내용은 가장 알맞은 항목 **한 곳에만** 넣는다.
${want.map((f) => `- ${FIELD_DEF[f]}`).join('\n')}
${
  covered.length
    ? `\n[제외 항목] 아래 내용은 **이미 확보되어 있다**. 출력에 포함하지 말고, 다른 항목에도 옮겨 적지 말 것:\n` +
      covered.map((f) => `- ${FIELD_DEF[f]}`).join('\n')
    : ''
}

[형식]
- 각 항목은 문자열 하나다(배열·객체 금지). 여러 줄·표는 한 문자열 안에서 \\n 으로 잇는다.
- 각 항목 3,000자 이내. 그보다 길면 조건을 빠뜨리지 않는 선에서 줄인다.`

/** 코드블록·앞뒤 잡소리를 걷어내고 JSON 객체 부분만 남긴다. */
function extractJsonObject(raw: string): string {
  const text = raw.replace(/```(?:json)?/gi, '').trim()
  const s = text.indexOf('{')
  const e = text.lastIndexOf('}')
  return s >= 0 && e > s ? text.slice(s, e + 1) : text
}

/**
 * 문자열 리터럴 안의 **날 줄바꿈·탭을 이스케이프**한다.
 *
 * 왜 필요한가(실측 2026-07-28): 모델이 finish_reason='stop' 으로 정상 종료했는데도
 * JSON.parse 가 실패했다. 항목 6개가 모두 **여러 줄 한국어 서술**이라 프롬프트에서 `\n` 을
 * 쓰라고 지시해도 실제 개행을 그대로 넣는다 → JSON 문법상 문자열 안에 제어문자는 불법이다.
 * 1차 실행이 통과한 건 운이었고 구조적으로 재발한다. 내용은 손대지 않고 문법만 고친다.
 */
function escapeControlCharsInStrings(json: string): string {
  let out = ''
  let inStr = false
  let esc = false
  for (const ch of json) {
    if (esc) {
      out += ch
      esc = false
      continue
    }
    if (ch === '\\') {
      out += ch
      esc = inStr // 문자열 밖의 백슬래시는 이스케이프 시작이 아니다
      continue
    }
    if (ch === '"') {
      inStr = !inStr
      out += ch
      continue
    }
    if (inStr && (ch === '\n' || ch === '\r' || ch === '\t')) {
      out += ch === '\t' ? '\\t' : ch === '\r' ? '' : '\\n'
      continue
    }
    out += ch
  }
  return out
}

/** 위 두 단계를 순서대로 시도한다(원본 우선 → 제어문자 보정). */
function parseLlmObject(raw: string): Record<string, unknown> {
  const text = extractJsonObject(raw)
  try {
    return JSON.parse(text) as Record<string, unknown>
  } catch {
    return JSON.parse(escapeControlCharsInStrings(text)) as Record<string, unknown>
  }
}

const asText = (v: unknown, max = 3000): string => {
  const s =
    typeof v === 'string'
      ? v
      : Array.isArray(v)
        ? v.map((x) => (typeof x === 'string' ? x : '')).filter(Boolean).join('\n')
        : typeof v === 'number'
          ? String(v)
          : ''
  return s.trim().slice(0, max)
}

/**
 * 페이지 선별. 관련 키워드가 있는 페이지를 앞에서부터 예산까지 담는다.
 * 하나도 안 걸리면(표만 있는 공고문 등) 앞쪽 페이지로 채운다.
 */
function pickPages(pages: string[]): { no: number; text: string }[] {
  const numbered = pages.map((text, i) => ({ no: i + 1, text: (text ?? '').trim() }))
    .filter((p) => p.text.length > 0)
  const hit = numbered.filter((p) => RELEVANT.test(p.text))
  const ordered = [...hit, ...numbered.filter((p) => !hit.includes(p))]

  const out: { no: number; text: string }[] = []
  let used = 0
  for (const p of ordered) {
    if (used + p.text.length > CHAR_BUDGET) continue
    out.push(p)
    used += p.text.length
  }
  // 아무 페이지도 못 담았으면(한 페이지가 예산보다 큰 경우) 첫 페이지를 잘라서라도 넣는다.
  if (!out.length && ordered.length)
    out.push({ no: ordered[0].no, text: ordered[0].text.slice(0, CHAR_BUDGET) })
  return out.sort((a, b) => a.no - b.no)
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    if (req.method !== 'POST') return err('VALIDATION_FAILED', 'POST only', 400)
    if (!req.headers.get('Authorization'))
      return err('UNAUTHORIZED', 'Authorization 헤더가 없습니다.', 401)

    const body = await req.json().catch(() => ({}))
    const jobId = typeof body.jobId === 'string' ? body.jobId : ''
    const fileName = typeof body.fileName === 'string' ? body.fileName : ''
    const pages: string[] = Array.isArray(body.pages)
      ? body.pages.map((p: unknown) => (typeof p === 'string' ? p : ''))
      : []
    if (!jobId) return err('VALIDATION_FAILED', 'jobId 가 필요합니다.', 400)

    const totalChars = pages.reduce((n, p) => n + p.length, 0)
    if (totalChars < 200)
      return err(
        'VALIDATION_FAILED',
        '추출된 텍스트가 너무 짧습니다. 스캔 이미지 PDF 일 수 있습니다(OCR 필요).',
        400,
        `pages=${pages.length} chars=${totalChars}`,
      )

    const sb = userClient(req)
    const { data: auth } = await sb.auth.getUser()
    if (!auth?.user?.id) return err('UNAUTHORIZED', '사용자를 확인할 수 없습니다.', 401)

    // 본인 공고인지 확인(RLS). 제목·기관은 프롬프트 맥락으로, detail 은 중복 판정에 쓴다.
    const { data: job, error: je } = await sb
      .from('rd_jobs')
      .select('id, title, company, detail')
      .eq('id', jobId)
      .single()
    if (je) return err('INTERNAL', je.message, 500)
    if (!job) return err('FORBIDDEN', '공고를 찾을 수 없습니다.', 403)

    // API 원본에 이미 있는 항목은 요청 대상에서 뺀다(화면 중복 제거 + 토큰 절약).
    const apiDetail = (job.detail ?? {}) as Record<string, unknown>
    const covered = FIELDS.filter((f) =>
      API_COUNTERPART[f].some(
        (k) => typeof apiDetail[k] === 'string' && (apiDetail[k] as string).trim().length >= API_MIN_CHARS,
      ),
    )
    const want = FIELDS.filter((f) => !covered.includes(f))
    if (!want.length)
      return err(
        'VALIDATION_FAILED',
        'API 원본에 이미 모든 항목이 들어 있어 채울 것이 없습니다.',
        400,
        `covered=${covered.join(',')}`,
      )

    const picked = pickPages(pages)
    const system = `너는 공공기관 채용공고문에서 지원자가 알아야 할 조건을 정확히 옮겨 적는 도구다.
${contractOf(want)}
${rulesOf(want, covered)}`
    const userText = [
      `[공고] ${job.company ?? ''} ${job.title ?? ''}`.trim(),
      fileName ? `[첨부] ${fileName}` : '',
      '[공고문 발췌]',
      ...picked.map((p) => `[p${p.no}]\n${p.text}`),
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
        // 표 2개(채용분야·전형배점)가 늘어 출력이 길어진다 — 잘림(finish_reason='length') 방어.
        { temperature: 0.1, maxTokens: 8000 },
      )
    } catch (e) {
      return err('UPSTREAM_ERROR', 'LLM 호출 실패', 502, String(e).slice(0, 200))
    }

    let parsed: Record<string, unknown>
    try {
      parsed = parseLlmObject(llm.content)
    } catch {
      // finish_reason='length' 면 max_tokens 초과다. 꼬리를 보면 어디서 끊겼는지 보인다.
      return err(
        'UPSTREAM_ERROR',
        'LLM 응답 JSON 파싱 실패',
        502,
        `finish_reason=${llm.finishReason} len=${llm.content.length} ` +
          `tail=${JSON.stringify(llm.content.slice(-220))}`,
      )
    }

    const srcPages = Array.isArray(parsed.source_pages)
      ? parsed.source_pages
          .map((n) => Number(n))
          .filter((n) => Number.isInteger(n) && n > 0 && n <= pages.length)
      : []

    // 요청하지 않은(=API 원본이 이미 가진) 항목은 모델이 실수로 채워 보내도 버린다.
    const texts = Object.fromEntries(
      FIELDS.map((f) => [f, want.includes(f) ? asText(parsed[f]) : '']),
    ) as Record<Field, string>

    const detailAi = {
      ...texts,
      /** API 원본에 이미 있어 AI 가 건너뛴 항목 — 화면이 "왜 비었나"를 설명할 수 있게 남긴다. */
      skipped_fields: covered,
      source_file: fileName || null,
      // 모델이 근거 페이지를 안 주면 우리가 실제로 넣은 페이지를 기록한다(검증용).
      source_pages: srcPages.length ? srcPages : picked.map((p) => p.no),
      source_chars: totalChars,
      sent_chars: picked.reduce((n, p) => n + p.text.length, 0),
      model: Deno.env.get('LLM_MODEL_RESUME') ?? 'solar-pro3',
      generated_at: new Date().toISOString(),
    }

    const filled = want.filter((f) => texts[f].length > 0)
    if (!filled.length)
      return err(
        'UPSTREAM_ERROR',
        '공고문에서 채울 내용을 찾지 못했습니다.',
        502,
        `pages=${picked.map((p) => p.no).join(',')} sent=${detailAi.sent_chars}자`,
      )

    // select 로 **실제 반영된 행**을 확인한다 — RLS 가 막으면 error 없이 0행이 되어
    // 저장 실패를 성공으로 오인한다.
    const { data: updated, error: ue } = await sb
      .from('rd_jobs')
      .update({ detail_ai: detailAi })
      .eq('id', jobId)
      .select('id')
    if (ue) return err('INTERNAL', ue.message, 500)
    if (!updated?.length)
      return err('FORBIDDEN', '공고에 저장하지 못했습니다(권한 또는 대상 없음).', 403)

    return ok({ detail_ai: detailAi, filled })
  } catch (e) {
    return err('INTERNAL', String(e), 500)
  }
})
