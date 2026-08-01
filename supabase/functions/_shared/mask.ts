// 서버측 마스킹 재검증 (K7 의 마지막 방어선).
//
// ⚠️ 이 규칙표는 `app/src/lib/ingest/mask.ts` 의 RULES 를 **이식한 사본**이다.
//    브라우저용 TS 를 Edge(Deno) 번들이 그대로 가져올 수 없어 복사했다.
//    **둘 중 한쪽만 고치지 말 것** — 클라이언트가 가리는 것과 서버가 검사하는 것이
//    어긋나면, 실제로 마스킹된 입력을 서버가 거부하거나(오탐) 새는 값을 통과시킨다(미탐).
//
// 역할 분담(기획 §2-3):
//   클라이언트 = 가린다(치환) · 서버 = **가려졌는지 검사만 한다**(복원 매핑을 보지 않는다).
// 여기서 잡히면 EF6 은 LLM 을 호출하지 않고 422 MASKING_MISSING 으로 거부한다.

export interface MaskHit {
  kind: string
  /** 원문 일부(앞 12자). 값 전체는 로그·응답에 남기지 않는다. */
  sample: string
}

interface Rule {
  kind: string
  re: RegExp
}

const RULES: Rule[] = [
  { kind: 'llm_key', re: /sk-[A-Za-z0-9_-]{12,}/g },
  { kind: 'aws_key', re: /AKIA[0-9A-Z]{16}/g },
  { kind: 'bearer', re: /(?:Bearer|token|apikey|api_key)\s*[:=]\s*\S{12,}/gi },
  { kind: 'rrn', re: /\b\d{6}-[1-4]\d{6}\b/g },
  { kind: 'phone', re: /\b01\d-?\d{3,4}-?\d{4}\b/g },
  { kind: 'email', re: /\b[\w.+-]+@[\w-]+\.[\w.]{2,}\b/g },
  { kind: 'ip', re: /\b(?:\d{1,3}\.){3}\d{1,3}(?::\d{2,5})?\b/g },
  { kind: 'jdbc', re: /jdbc:[a-z]+:[^\s"';]+/gi },
  { kind: 'win_path', re: /\b[a-zA-Z]:\\[^\s"'`)\]]{3,}/g },
  {
    kind: 'unix_path',
    re: /(?:^|[\s"'(=])\/(?:home|data\d?|usr\/local|var\/www|opt|Users)\/[^\s"'`)\],;]{2,}/g,
  },
  { kind: 'credential', re: /(?:비밀번호|비번|passwd|password|pw)\s*[:=]\s*\S+/gi },
  {
    kind: 'credential_pair',
    re: /^[ \t]*[A-Za-z][\w-]{2,20}\/(?!\S*\.[a-z]{2,4}\s*$)[^\s/]{4,30}[ \t]*$/gm,
  },
  { kind: 'ssh', re: /ssh\s+[\w.-]+@[\w.-]+/g },
  {
    kind: 'person',
    re: /[가-힣]{2,4}\s?(?:사원|주임|대리|과장|차장|부장|수석|책임|팀장|이사|대표|선임|실장|전임|위원|사장)(?:님|입니다)?/g,
  },
]

const trunc = (s: string) => (s.length > 12 ? `${s.slice(0, 12)}…` : s)

/** 마스킹하지 않고 **감지만** 한다. 한 종류당 첫 히트만 모은다(응답을 짧게 유지). */
export function detectSensitive(text: string): MaskHit[] {
  const hits: MaskHit[] = []
  const seen = new Set<string>()
  for (const { kind, re } of RULES) {
    for (const m of text.matchAll(re)) {
      if (seen.has(kind)) break
      seen.add(kind)
      hits.push({ kind, sample: trunc(m[0]) })
    }
  }
  return hits
}
