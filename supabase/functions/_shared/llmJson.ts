// LLM 응답 → JSON 객체. 코드블록 제거 + 문자열 안 제어문자 보정.
//
// 왜 공유로 두는가: 한국어 서술을 여러 항목으로 받는 EF 는 전부 같은 함정을 밟는다
// (실측 2026-07-28, enrich-job-detail): 모델이 finish_reason='stop' 으로 정상 종료해도
// 프롬프트에서 `\n` 을 쓰라고 지시해도 **문자열 안에 실제 개행을 넣어** JSON.parse 가 터진다.
// JSON 문법상 문자열 리터럴 안의 제어문자는 불법이다. 내용은 손대지 않고 문법만 고친다.
//
// 원본은 enrich-job-detail/index.ts 안에 있고 **그대로 남겨 뒀다** — 이미 배포된 함수라
// import 를 바꾸면 재배포가 필요해지고, 이 작업 범위(공고 캡처 추가) 밖이다.
// 나중에 그 함수를 손볼 일이 있으면 여기로 옮기면 된다.

/** 코드블록·앞뒤 잡소리를 걷어내고 JSON 객체 부분만 남긴다. */
export function extractJsonObject(raw: string): string {
  const text = raw.replace(/```(?:json)?/gi, '').trim()
  const s = text.indexOf('{')
  const e = text.lastIndexOf('}')
  return s >= 0 && e > s ? text.slice(s, e + 1) : text
}

/** 문자열 리터럴 안의 날 줄바꿈·탭을 이스케이프한다(문자열 밖은 건드리지 않는다). */
export function escapeControlCharsInStrings(json: string): string {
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

/** 원본 우선 → 제어문자 보정 순으로 시도한다. */
export function parseLlmObject(raw: string): Record<string, unknown> {
  const text = extractJsonObject(raw)
  try {
    return JSON.parse(text) as Record<string, unknown>
  } catch {
    return JSON.parse(escapeControlCharsInStrings(text)) as Record<string, unknown>
  }
}
