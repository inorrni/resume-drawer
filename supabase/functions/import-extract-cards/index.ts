// EF1 import-extract-cards — 경험 클러스터 → STAR 카드 후보 1장(Solar).
//
// 설계 요지(기획 §6 경험추출):
//  - 클라이언트가 **로컬에서** 파싱·마스킹·클러스터링·검색을 끝내고, 검색된 청크(passages)만 보낸다.
//    따라서 이 함수는 원문 전체를 보지 않는다. Solar의 역할은 추론이 아니라
//    "확정된 사실 묶음을 S/T/A/R 4칸에 재배열·문장화"하는 것뿐이다.
//  - 근거 인용(evidence)은 서버에서 **원문 대조 검증**한다. 전달된 청크에 없는 인용은 버린다.
//  - 저장은 하지 않고 후보만 반환(승인 게이트는 FE).
//
// 문서는 서버에 보관하지 않는다 — 발췌(passages)는 클라이언트가 로컬 파일에서 만들어 보낸다.
import { userClient } from '../_shared/supabaseClient.ts'
import { chatFull } from '../_shared/llm.ts'
import { ok, err } from '../_shared/response.ts'
import { cors } from '../_shared/cors.ts'

interface Passage {
  /** 볼트 경로의 비가역 해시. 경로·파일명은 서버로 오지 않는다. */
  ref?: string
  date?: string | null
  text: string
}

interface ClusterHint {
  label?: string
  project?: string
  period?: string
  kind?: 'topic' | 'troubleshoot'
  tech_tags?: string[]
  competency_tags?: string[]
  markers?: string[]
  metric_candidates?: string[]
  cluster_key?: string
}

const OUTPUT_CONTRACT = `
반드시 아래 형태의 JSON 배열만 출력하라(코드블록·설명·주석 금지). 카드는 1장만 만든다:
[{"title":"","period":"","star_s":"","star_t":"","star_a":"",
  "result_metric":null,"result_narrative":"","needs_metric":false,
  "interview_question":null,"skill_tags":[],"competency_tags":[],
  "evidence":[{"ref":"","quote":""}]}]`

const RULES = `
[절대 규칙]
- 제공된 발췌(발췌 목록) 안에 없는 사실은 쓰지 말 것. 추측·창작·일반론 금지.
- evidence[].quote 는 발췌에서 **그대로 복사한 문장**이어야 한다(요약·수정 금지). 최소 1개, 최대 3개.
  **한 줄만** 담는다(최대 120자). 여러 줄을 이어붙이지 말고, 핵심이 담긴 한 줄을 고른다.
- evidence[].ref 는 그 인용이 나온 발췌의 [ref:...] 값을 그대로 쓴다.
- period 는 주어진 기간을 그대로 쓴다. 날짜를 새로 만들지 말 것.
- 경험으로 쓸 내용이 없으면 빈 배열 [] 만 출력한다.
- **title·star_s·star_t·star_a·result_metric·result_narrative·interview_question 은 모두 문자열 하나다.**
  배열로 쓰지 말 것. star_a 에 여러 조치를 담을 때는 한 문자열 안에서 ① ② ③ 으로 잇는다.
- 아래 예시의 문장·질문을 그대로 베끼지 말 것. 예시는 형식만 보여준다.

[STAR 작성 지침]
- 개조식 한국어 업무로그·인라인 에러 표기(오류ㅣ, ORA-xxxxx, Uncaught, SQL Error)도 모두 유효한 경험 근거다.
- 여러 날짜의 발췌가 한 주제면 **하나의 경험으로 병합**해 시간 흐름(문제→조치→결과)으로 서술한다.
- S: 어떤 맥락에서 무엇이 문제/요구였는지. T: 본인이 맡은 목표. A: 본인이 한 진단·조치를 순서대로(3~5개).
- R: 발췌나 "수치·규모 후보"에 성과를 나타내는 수치가 있으면 **result_metric 에 그 값을 넣는다**.
  수치가 없으면 result_metric 은 null 로 두고, result_narrative 에 **규모**(건수·화면 수·기간·대상 수)로 쓰고
  needs_metric:true 로 표시한 뒤, interview_question 에 질문 1개를 쓴다.
- interview_question 은 **발췌에 없는 값만** 물어야 한다. 이미 발췌에 적힌 수치를 되묻지 말 것.
  없는 것 위주로 고른다 — 소요 시간, 처리한 데이터 건수, 개선 전/후 비교, 재발 여부, 영향 받은 사용자 수.
- 마스킹 자리표시자({담당자}, {IP}, {서버경로}, {계정}/{비밀번호} 등)는 그대로 두고 복원하려 하지 말 것.
- skill_tags 는 발췌에서 실제로 확인되는 기술만. competency_tags 는 협업·문제해결·문서화 등 역량.`

const TROUBLESHOOT_RULE = `
[이 클러스터는 트러블슈팅이다]
에러 마커와 해결 흔적이 함께 있다. 다음 매핑을 따르라:
  S = 발생한 에러와 그때의 맥락(에러 코드·메시지 포함)
  T = 정상 동작 복구 / 원인 규명
  A = 원인 진단 과정과 실제 조치(설정 변경·쿼리 수정·구문 제거 등)
  R = 해결 결과. 수치가 없으면 처리한 대상 규모로 쓴다.`

const FEWSHOT = `
[예시 1 — 트러블슈팅]
발췌: [ref:d1 2023-08-09] "오류ㅣSUPPLEMENTAL LOG GROUP / SQL Error [2261] [42000]: ORA-02261: such unique or primary key already exists in the table / 일단 해당 구문 지우고 테이블 생성"
출력: [{"title":"Oracle DDL 중복 제약 오류 해결","period":"2023.08","star_s":"신규 스키마에 테이블을 생성하던 중 ORA-02261(중복 PK) 오류로 DDL이 실패했다.","star_t":"원인을 찾아 테이블 생성을 완료해야 했다.","star_a":"오류가 난 DDL을 확인해 CDC용 SUPPLEMENTAL LOG GROUP 구문이 중복 제약을 유발한다고 판단하고, 해당 구문을 제거한 뒤 테이블을 생성했다.","result_metric":null,"result_narrative":"문제 구문을 제거해 테이블 생성을 완료했다.","needs_metric":true,"interview_question":"이 방식으로 생성한 테이블이 총 몇 개였나요?","skill_tags":["Oracle","DDL"],"competency_tags":["문제해결"],"evidence":[{"ref":"d1","quote":"오류ㅣSUPPLEMENTAL LOG GROUP"},{"ref":"d1","quote":"일단 해당 구문 지우고 테이블 생성"}]}]

[예시 2 — 기능개발, 수치 있음]
발췌: [ref:d2 2024-11-20] "제니퍼 APM으로 응답 확인 → 3초 내 표출 확인"
출력: [{"title":"API 응답 성능 확인 및 튜닝","period":"2024.11","star_s":"연계 API의 응답 지연 여부를 확인해야 했다.","star_t":"목표 응답 시간 내 표출을 보장한다.","star_a":"제니퍼 APM으로 구간별 응답을 측정해 병목을 확인했다.","result_metric":"3초 내 표출","result_narrative":"목표 응답 시간 내 표출을 확인했다.","needs_metric":false,"interview_question":null,"skill_tags":["APM"],"competency_tags":["성능개선"],"evidence":[{"ref":"d2","quote":"3초 내 표출 확인"}]}]

[예시 3 — 근거 없음]
발췌: [ref:d3] "오늘 날씨가 좋다. 커피 마심."
출력: []`

/**
 * 응답에서 카드 JSON 배열을 꺼낸다. 다음을 모두 흡수한다:
 *  - 코드블록(```json)·앞뒤 설명문
 *  - **배열 대신 객체 하나**로 답하는 경우 → 배열로 감싼다
 *  - 잘린 응답(max_tokens 초과) → 마지막으로 완결된 객체까지 살린다
 *
 * ⚠️ "첫 `[` 를 찾는" 방식이었을 때 실제로 깨졌다(2026-07-26 UI E2E):
 *    모델이 `{...}` 객체로 답하면 첫 `[` 가 카드 안쪽의 **evidence 배열**이어서,
 *    파싱 결과가 인용 목록이 되고 전부 `title` 없음으로 탈락했다.
 *    그래서 `{` 와 `[` 중 **먼저 나오는 것**을 최상위로 삼는다.
 */
function extractJsonArray(raw: string): string {
  const text = raw.replace(/```(?:json)?/gi, '').trim()
  const iArr = text.indexOf('[')
  const iObj = text.indexOf('{')
  if (iArr < 0 && iObj < 0) return text

  const start = iArr < 0 ? iObj : iObj < 0 ? iArr : Math.min(iArr, iObj)
  const isObject = start === iObj && (iArr < 0 || iObj < iArr)

  // 문자열 리터럴 안의 괄호를 세지 않도록 상태를 추적하며 균형점을 찾는다.
  let depth = 0
  let inStr = false
  let esc = false
  let lastComplete = -1
  for (let i = start; i < text.length; i++) {
    const ch = text[i]
    if (inStr) {
      if (esc) esc = false
      else if (ch === '\\') esc = true
      else if (ch === '"') inStr = false
      continue
    }
    if (ch === '"') inStr = true
    else if (ch === '[' || ch === '{') depth++
    else if (ch === ']' || ch === '}') {
      depth--
      if (depth === 0) {
        const body = text.slice(start, i + 1)
        return isObject ? `[${body}]` : body
      }
      // 배열 안에서 객체 하나가 완결된 지점(잘림 복구용)
      if (depth === 1 && ch === '}' && !isObject) lastComplete = i
    }
  }
  // 닫히지 않았다 = 잘린 응답.
  if (!isObject && lastComplete > 0) return `${text.slice(start, lastComplete + 1)}]`
  return text.slice(start)
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    if (req.method !== 'POST') return err('VALIDATION_FAILED', 'POST only', 400)
    if (!req.headers.get('Authorization'))
      return err('UNAUTHORIZED', 'Authorization 헤더가 없습니다.', 401)

    const body = await req.json().catch(() => ({}))
    const promptKey: string = body.prompt_key ?? 'extract_card'
    const cluster: ClusterHint = body.cluster ?? {}
    const rawPassages: Passage[] = Array.isArray(body.passages) ? body.passages : []

    // 발췌는 클라이언트가 **로컬 파일에서** 만들어 보낸다. 서버는 문서를 보관하지 않으므로
    // 조회할 것이 없다(볼트 경로·본문을 DB에 두지 않는 설계 — 기획 §3-2a).
    // 요청자 JWT 로만 인증하고, 함수는 받은 발췌 안에서만 동작한다(타인 데이터 접근 경로 없음).
    const passages: Passage[] = rawPassages.filter((p) => p.text?.trim())
    if (passages.length === 0)
      return err('VALIDATION_FAILED', 'passages(발췌)가 필요합니다. 볼트 폴더를 선택해 주세요.', 400)

    const sb = userClient(req)

    const { data: prompt } = await sb
      .from('rd_prompts')
      .select('content')
      .eq('key', promptKey)
      .eq('is_active', true)
      .maybeSingle()

    const base =
      prompt?.content ??
      '당신은 사용자의 업무 기록에서 STAR 경험 카드를 사실만 근거로 작성합니다. 창작하지 않습니다.'

    const system = [
      base,
      RULES,
      cluster.kind === 'troubleshoot' ? TROUBLESHOOT_RULE : '',
      FEWSHOT,
      OUTPUT_CONTRACT,
    ]
      .filter(Boolean)
      .join('\n')

    const hint = [
      cluster.label ? `주제: ${cluster.label}` : '',
      cluster.project ? `프로젝트: ${cluster.project}` : '',
      cluster.period ? `기간: ${cluster.period}` : '',
      cluster.tech_tags?.length ? `확인된 기술: ${cluster.tech_tags.join(', ')}` : '',
      cluster.competency_tags?.length ? `역량 신호: ${cluster.competency_tags.join(', ')}` : '',
      cluster.markers?.length ? `발견된 에러: ${cluster.markers.join(' | ')}` : '',
      cluster.metric_candidates?.length
        ? `수치·규모 후보: ${cluster.metric_candidates.join(', ')}`
        : '',
    ]
      .filter(Boolean)
      .join('\n')

    const userText = [
      hint && `[클러스터 정보]\n${hint}`,
      '[발췌 목록]',
      ...passages.map(
        (p, i) => `[ref:${p.ref ?? `p${i}`}${p.date ? ` ${p.date}` : ''}]\n${p.text}`,
      ),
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
        { temperature: 0.2, maxTokens: 4000 },
      )
    } catch (e) {
      return err('UPSTREAM_ERROR', 'LLM 호출 실패', 502, String(e).slice(0, 200))
    }
    const content = llm.content

    let parsed: unknown
    try {
      parsed = JSON.parse(extractJsonArray(content))
    } catch {
      // 진단에 필요한 것은 앞머리가 아니라 **왜 끊겼는지**다.
      // finish_reason='length' 면 max_tokens 초과이고, 꼬리를 보면 어디서 끊겼는지 보인다.
      return err(
        'UPSTREAM_ERROR',
        'LLM 응답 JSON 파싱 실패',
        502,
        `finish_reason=${llm.finishReason} len=${content.length} ` +
          `completion_tokens=${llm.usage.completion ?? '?'} tail=${JSON.stringify(content.slice(-220))}`,
      )
    }

    // 환각 방어: 인용이 실제로 발췌 안에 있는지 서버에서 대조한다.
    const norm = (s: string) => s.replace(/\s+/g, ' ').trim()
    const haystack = passages.map((p) => ({ id: p.ref, text: norm(p.text) }))
    const verifyQuote = (q: string, docId?: string) => {
      const n = norm(q)
      if (n.length < 4) return false
      const scope = docId ? haystack.filter((h) => h.id === docId) : haystack
      return (scope.length ? scope : haystack).some((h) => h.text.includes(n))
    }

    const asArray = (v: unknown) => (Array.isArray(v) ? v : [])
    const primaryRef = passages.find((p) => p.ref)?.ref ?? null

    /**
     * 텍스트 칸 정규화. LLM 이 `star_a` 를 문자열이 아니라 **불릿 배열**로 돌려주는 일이
     * 실제로 있었다(라이브 스모크 2026-07-26). DB 컬럼은 text 이므로 배열이 그대로 흘러가면
     * 카드 저장이 깨진다. 여기서 한 문장으로 합친다.
     */
    const asText = (v: unknown): string | null => {
      if (typeof v === 'string') return v.trim() || null
      if (Array.isArray(v)) {
        const joined = v
          .map((x) => (typeof x === 'string' ? x.trim() : ''))
          .filter(Boolean)
          .join(' ')
        return joined || null
      }
      if (typeof v === 'number') return String(v)
      return null
    }

    // 카드가 0장일 때 "왜"를 알 수 없으면 진단이 불가능하다(모델이 []를 냈는지,
    // 근거 검증에서 전부 탈락했는지, 제목이 비었는지). 사유를 세어 응답에 담는다.
    const drop = { noEvidence: 0, noTitle: 0, noStar: 0, quotesRejected: 0 }

    const cards = asArray(parsed)
      .map((raw) => {
        const c = raw as Record<string, unknown>
        const rawEvidence = asArray(c.evidence).map((e) => {
          const ev = e as Record<string, unknown>
          return {
            // 출처는 볼트 경로의 비가역 해시. 모델이 안 채우면 null.
            ref: (ev.ref as string) || null,
            quote: asText(ev.quote) ?? '',
          }
        })
        const evidence = rawEvidence
          .filter((e) => e.quote && verifyQuote(e.quote, e.ref ?? undefined))
          .slice(0, 5)
        drop.quotesRejected += rawEvidence.length - evidence.length

        const usedRefs = [
          ...new Set(evidence.map((e) => e.ref).filter((r): r is string => !!r)),
        ]
        const metric = asText(c.result_metric)

        return {
          title: asText(c.title) ?? '',
          period: asText(c.period) ?? cluster.period ?? null,
          star_s: asText(c.star_s),
          star_t: asText(c.star_t),
          star_a: asText(c.star_a),
          result_metric: metric,
          result_narrative: asText(c.result_narrative),
          // 수치가 비었으면 무조건 보완 대상으로 본다(LLM 판단에 맡기지 않는다).
          needs_metric: !metric || c.needs_metric === true,
          interview_question: asText(c.interview_question),
          skill_tags: asArray(c.skill_tags).filter((t) => typeof t === 'string'),
          competency_tags: asArray(c.competency_tags).filter((t) => typeof t === 'string'),
          evidence,
          // 대표 근거(기존 컬럼) + 복수 근거
          // 문서 테이블을 쓰지 않으므로 uuid 참조는 비운다. 출처는 evidence[].ref(해시)에 있다.
          source_document_id: null,
          source_refs: usedRefs.length ? usedRefs : primaryRef ? [primaryRef] : [],
          source_quote: evidence[0]?.quote ?? null,
          cluster_key: cluster.cluster_key ?? null,
        }
      })
      // 제목이 없거나 검증된 근거가 하나도 없는 카드는 버린다.
      .filter((c) => {
        if (!c.title) {
          drop.noTitle++
          return false
        }
        if (c.evidence.length === 0) {
          drop.noEvidence++
          return false
        }
        if (!c.star_s && !c.star_a) {
          drop.noStar++
          return false
        }
        return true
      })

    let note: string | null = null
    if (cards.length === 0) {
      const arr = asArray(parsed)
      // 스키마가 어긋나면 "제목없음 N"으로만 보여 원인을 못 찾는다(실제로 겪었다).
      // 첫 원소의 키를 함께 보여주면 형태 불일치가 즉시 드러난다.
      const first = arr[0]
      const keys =
        first && typeof first === 'object' && !Array.isArray(first)
          ? Object.keys(first as Record<string, unknown>).slice(0, 10).join(',')
          : Array.isArray(first)
            ? '(배열이 중첩됨)'
            : typeof first
      note =
        arr.length === 0
          ? '모델이 "근거가 되는 경험이 없다"고 판단해 빈 결과를 반환했습니다(발췌에 1인칭 작업 서술이 부족할 수 있습니다).'
          : `모델이 ${arr.length}장을 만들었지만 검증에서 탈락했습니다 — ` +
            `근거없음 ${drop.noEvidence} · 제목없음 ${drop.noTitle} · STAR없음 ${drop.noStar} · ` +
            `원문대조 실패 인용 ${drop.quotesRejected}건. 반환된 키: [${keys}]`
    }

    return ok({ cards, sent_passages: passages.length, note })
  } catch (e) {
    return err('INTERNAL', String(e), 500)
  }
})
