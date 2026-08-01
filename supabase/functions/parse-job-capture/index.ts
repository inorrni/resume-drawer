// EF parse-job-capture — 공고 화면 **캡처 이미지** → 텍스트(Document Parse) → 공고 필드(Solar).
//
// 왜 캡처인가(실측 2026-07-28~29, 사람인 rec_idx=54568479):
//   ① 오비시디언 웹클리퍼로 받은 공고 md 의 `## 상세요강` 은 **iframe** 이라 본문이 안 담긴다.
//   ② 그 iframe 안의 「모집 분야 및 자격요건」은 기업이 올린 **이미지**다 — 텍스트 레이어가 없다.
//   그래서 `Java Spring Boot`·`RDBMS`·`RESTful API` 같은 요구용어는 캡처 말고는 얻을 길이 없다.
//   웹클리퍼를 고쳐도 마찬가지다(이미지라서).
//
// 왜 이미지 처리를 서버에서 하나: 7/28에 세운 원칙은 "파싱은 브라우저, 추론은 EF" 였다.
//   여기서 이미지→텍스트는 로컬 파싱이 아니라 **키가 필요한 외부 유료 API 호출**이다.
//   키는 FE 노출 금지(_shared/llm.ts 주석)라 EF 가 맡는다.
//
// Document Parse 를 쓰는 이유: 7/28 에 pdf.js 좌표로 표를 복원하려다 **병합셀의 행 소속(rowspan)이
//   텍스트 레이어에 없어** 실패했다. Document Parse 는 표를 <table> 로 복원한다 —
//   실측(캡처 PNG 156KB): 「직무/구분 | 담당업무 | 자격요건 및 우대사항」 3열이 행 소속까지 정확히 복원됐다.
//   다만 **줄 조각 순서가 섞인다**(우대사항 2개 항목이 재배열됐다) → 아래 프롬프트에서
//   문장을 그대로 옮기지 말고 **용어(skills)만** 뽑게 하고, 문장은 화면 표시용으로만 쓴다.
//
// **저장하지 않는다.** 결과를 FE 로 돌려주고, 사람이 프리필 폼에서 확인·수정한 뒤 rd_jobs 에 넣는다
// (환각 차단: AI 추출이 확인 없이 공식 정보로 들어가지 않게).
// 캡처 이미지 원본도 보관하지 않는다(2026-07-29 결정) — 대신 파싱 텍스트를 FE 가 detail 에 남긴다.
import { chatFull } from '../_shared/llm.ts'
import { parseLlmObject } from '../_shared/llmJson.ts'
import { ok, err } from '../_shared/response.ts'
import { cors } from '../_shared/cors.ts'
import { htmlToText } from './htmlText.ts'

/** Document Parse 엔드포인트. LLM_BASE_URL 이 다른 공급자(Groq 등)로 바뀌어도 여기는 Upstage 고정. */
const DOC_PARSE_URL =
  Deno.env.get('DOC_PARSE_URL') ?? 'https://api.upstage.ai/v1/document-digitization'
const DOC_PARSE_MODEL = Deno.env.get('DOC_PARSE_MODEL') ?? 'document-parse'

/** 캡처 1장 상한(바이트). FE 가 긴 변 2000px·JPEG 0.85 로 줄여 보내면 보통 300KB 안쪽이다. */
const MAX_IMAGE_BYTES = 8 * 1024 * 1024
/** LLM 에 넣을 본문 예산(자). 캡처 여러 장을 합쳐도 이 안에 들어온다. */
const CHAR_BUDGET = 30000

/** dataURL(`data:image/png;base64,...`) → 바이트 + MIME. */
function decodeDataUrl(dataUrl: string): { bytes: Uint8Array<ArrayBuffer>; mime: string } {
  const m = /^data:([^;,]+);base64,(.+)$/s.exec(dataUrl.trim())
  if (!m) throw new Error('dataURL 형식이 아닙니다(data:<mime>;base64,... 이어야 합니다).')
  const mime = m[1]
  const bin = atob(m[2])
  // ArrayBuffer 를 명시해 만든다 — `new Uint8Array(len)` 는 SharedArrayBuffer 가능성 때문에
  // Blob 생성자(BlobPart)에 그대로 넘길 수 없다(deno check TS2322).
  const bytes = new Uint8Array(new ArrayBuffer(bin.length))
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return { bytes, mime }
}

/** 캡처 1장 → Document Parse. 실패는 호출자(FE)가 장 단위로 보고받는다. */
async function parseImage(dataUrl: string, name: string) {
  const key = Deno.env.get('DOC_PARSE_API_KEY') ?? Deno.env.get('LLM_API_KEY_RESUME')
  if (!key) throw new Error('LLM_API_KEY_RESUME(또는 DOC_PARSE_API_KEY)가 설정되지 않았습니다.')

  const { bytes, mime } = decodeDataUrl(dataUrl)
  if (bytes.length > MAX_IMAGE_BYTES)
    throw new Error(`이미지가 너무 큽니다(${Math.round(bytes.length / 1024)}KB).`)

  const form = new FormData()
  form.append('document', new Blob([bytes], { type: mime }), name || 'capture.png')
  form.append('model', DOC_PARSE_MODEL)

  const res = await fetch(DOC_PARSE_URL, {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}` },
    body: form,
  })
  if (!res.ok) throw new Error(`Document Parse ${res.status}: ${(await res.text()).slice(0, 300)}`)

  const raw = await res.json()
  const html = typeof raw?.content?.html === 'string' ? raw.content.html : ''
  const text = html ? htmlToText(html) : ''
  // content 를 뺀 나머지를 그대로 넘긴다 — 과금·페이지 필드 이름을 아직 확인하지 못했다(추정 금지).
  // FE 진단 표시에서 사용자가 실제 필드를 보고 판단한다.
  const { content: _content, ...meta } = raw ?? {}
  return { html, text, chars: text.length, meta }
}

// ── 필드 추출(Solar) ─────────────────────────────────────────
const CONTRACT = `
반드시 아래 형태의 JSON 객체 하나만 출력하라(코드블록·설명·주석 금지):
{"title":"","company":"","location_text":"","deadline":"","employment_type":"","education":"","career":"","salary":"","roles":[{"name":"","duties":"","skills":[],"qualifications":[],"preferred":[]}],"common":{"skills":[],"qualifications":[],"preferred":[]},"process":[]}`

const RULES = `
[절대 규칙]
- 제공된 [캡처 텍스트] 안에 있는 내용만 쓴다. 추측·창작·일반론 금지.
- 없는 값은 빈 문자열 "" 또는 빈 배열 [] 로 둔다. 채우려고 만들어내지 말 것.
- 캡처 텍스트의 ' | ' 는 **원문 표의 셀 경계**다. 같은 줄의 값들은 같은 행이다.
- 지원자 통계·경쟁률·"경쟁자들의 역량/Skill"·광고·리뷰는 **이 공고의 요구사항이 아니다**. 전부 무시한다.

[항목 정의]
- title: 공고 제목(포지션). company: 회사명.
- location_text: 근무지역(주소보다 지역 표기 우선, 예 "울산 중구").
- deadline: 접수 마감일을 YYYY-MM-DD 로. 상시·미기재면 "".
- employment_type: 고용형태(정규직·수습기간 등). education: 학력조건. career: 경력조건. salary: 급여.
- roles: **모집 분야(직무)별로 하나씩.** 표가 여러 개면 표 하나가 직무 하나다.
  - name: 직무명(예 "솔루션 개발(팀원)"). duties: 담당업무를 원문 표현으로.
  - skills: 그 직무의 자격요건에 나오는 **기술·도구·자격증·전공 이름만** 짧은 명사구로.
    예: "Java Spring Boot", "RDBMS", "RESTful API", "Git", "Docker", "React", "Python", "정보처리기사".
    문장·서술("~에 대한 기본적인 이해", "협업")은 넣지 말 것. 원문 표기를 그대로 쓴다.
  - qualifications: 자격요건 항목을 원문 문장 그대로 배열로.
  - preferred: 우대사항 항목을 원문 문장 그대로 배열로.
- common: 특정 직무가 아니라 **공통**으로 적힌 자격요건·우대사항(공통 자격요건 등). 형식은 roles 와 같다.
- process: 전형절차 단계(예 ["서류전형","1차면접","최종합격"]).

[주의]
- 자격요건과 우대사항은 캡처 텍스트에 라벨("자격요건", "우대사항")로 구분돼 있다. 라벨 위치를 기준으로 나눈다.
- 캡처 텍스트는 줄 조각 순서가 섞여 있을 수 있다. **문장을 재구성하지 말고** 확실한 것만 옮긴다.
- 각 배열은 20개 이내, 각 문자열은 500자 이내.`

const str = (v: unknown, max = 500): string =>
  (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '').trim().slice(0, max)

const strArr = (v: unknown, maxItems = 20, max = 500): string[] =>
  Array.isArray(v)
    ? v.map((x) => str(x, max)).filter(Boolean).slice(0, maxItems)
    : []

/** "2026.08.26" · "2026/8/26" · "2026-08-26" → "2026-08-26". 그 외는 null. */
function toIsoDate(v: unknown): string | null {
  const s = str(v, 40)
  const m = /(\d{4})[.\-/\s]+(\d{1,2})[.\-/\s]+(\d{1,2})/.exec(s)
  if (!m) return null
  const p = (n: string) => n.padStart(2, '0')
  return `${m[1]}-${p(m[2])}-${p(m[3])}`
}

interface Role {
  name: string
  duties: string
  skills: string[]
  qualifications: string[]
  preferred: string[]
}

const asRole = (v: unknown): Role => {
  const o = (v ?? {}) as Record<string, unknown>
  return {
    name: str(o.name, 120),
    duties: str(o.duties, 2000),
    skills: strArr(o.skills, 30, 80),
    qualifications: strArr(o.qualifications),
    preferred: strArr(o.preferred),
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    if (req.method !== 'POST') return err('VALIDATION_FAILED', 'POST only', 400)
    if (!req.headers.get('Authorization'))
      return err('UNAUTHORIZED', 'Authorization 헤더가 없습니다.', 401)

    const body = await req.json().catch(() => ({}))
    const action = typeof body.action === 'string' ? body.action : ''

    // ── 캡처 1장 → 텍스트 ────────────────────────────────
    // 장 단위로 부르는 이유: 한 장이 실패해도 나머지로 진행할 수 있고,
    // Document Parse 는 장당 과금이라 호출 수가 사용자에게 그대로 보인다.
    if (action === 'parse') {
      const image = typeof body.image === 'string' ? body.image : ''
      if (!image) return err('VALIDATION_FAILED', 'image(dataURL)가 필요합니다.', 400)
      try {
        const out = await parseImage(image, str(body.name, 200))
        if (!out.chars)
          return err(
            'UPSTREAM_ERROR',
            '캡처에서 텍스트를 찾지 못했습니다.',
            502,
            'Document Parse 응답에 content.html 이 비어 있습니다.',
          )
        return ok(out)
      } catch (e) {
        return err('UPSTREAM_ERROR', 'Document Parse 호출 실패', 502, String(e).slice(0, 300))
      }
    }

    // ── 텍스트 합본 → 공고 필드 ──────────────────────────
    if (action === 'extract') {
      const text = str(body.text, CHAR_BUDGET)
      if (text.length < 100)
        return err(
          'VALIDATION_FAILED',
          '캡처 텍스트가 너무 짧습니다. 공고 화면이 담긴 캡처를 넣어주세요.',
          400,
          `chars=${text.length}`,
        )

      const system = `너는 채용공고 화면에서 지원자가 알아야 할 정보를 정확히 옮겨 적는 도구다.
${CONTRACT}
${RULES}`
      const userText = [
        str(body.origin_url, 500) ? `[원문 URL] ${str(body.origin_url, 500)}` : '',
        '[캡처 텍스트]',
        text,
      ]
        .filter(Boolean)
        .join('\n\n')

      let llm
      try {
        llm = await chatFull(
          [
            { role: 'system', content: system },
            { role: 'user', content: userText },
          ],
          // 모집분야가 여러 개면 roles 배열이 길어진다 — 잘림(finish_reason='length') 방어.
          { temperature: 0.1, maxTokens: 6000 },
        )
      } catch (e) {
        return err('UPSTREAM_ERROR', 'LLM 호출 실패', 502, String(e).slice(0, 200))
      }

      let parsed: Record<string, unknown>
      try {
        parsed = parseLlmObject(llm.content)
      } catch {
        return err(
          'UPSTREAM_ERROR',
          'LLM 응답 JSON 파싱 실패',
          502,
          `finish_reason=${llm.finishReason} len=${llm.content.length} ` +
            `tail=${JSON.stringify(llm.content.slice(-220))}`,
        )
      }

      const commonRaw = (parsed.common ?? {}) as Record<string, unknown>
      const fields = {
        title: str(parsed.title, 300),
        company: str(parsed.company, 200),
        location_text: str(parsed.location_text, 200),
        deadline: toIsoDate(parsed.deadline),
        employment_type: str(parsed.employment_type, 200),
        education: str(parsed.education, 200),
        career: str(parsed.career, 200),
        salary: str(parsed.salary, 200),
        roles: (Array.isArray(parsed.roles) ? parsed.roles : [])
          .map(asRole)
          .filter((r) => r.name || r.skills.length || r.qualifications.length)
          .slice(0, 12),
        common: {
          skills: strArr(commonRaw.skills, 30, 80),
          qualifications: strArr(commonRaw.qualifications),
          preferred: strArr(commonRaw.preferred),
        },
        process: strArr(parsed.process, 12, 120),
      }

      return ok({
        fields,
        model: Deno.env.get('LLM_MODEL_RESUME') ?? 'solar-pro3',
        chars: text.length,
        finish_reason: llm.finishReason,
        usage: llm.usage,
      })
    }

    return err('VALIDATION_FAILED', "action 은 'parse' 또는 'extract' 여야 합니다.", 400)
  } catch (e) {
    return err('INTERNAL', String(e), 500)
  }
})
