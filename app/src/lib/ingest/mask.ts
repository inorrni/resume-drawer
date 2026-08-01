// P2 마스킹 — LLM으로 나가기 전 로컬에서 식별자·시크릿을 가린다.
// 기획 §2-3 "마스킹은 클라이언트에서" 원칙. K7 마스킹 미들웨어도 이 모듈을 재사용한다.
//
// 마스킹하지 않는 것(의도적): DB 스키마·테이블·컬럼명. 개인정보가 아니고,
// 가리면 STAR 카드의 기술적 실체가 사라진다. 회사·현장명 익명화(`{A사}`)는
// 자소서 생성(EF6) 단계의 관심사이므로 여기서 하지 않는다.

export interface MaskHit {
  kind: string
  /** 원문 일부(앞 12자). 로그·검증용이며 전체 값은 남기지 않는다. */
  sample: string
}

export interface MaskResult {
  text: string
  hits: MaskHit[]
}

interface Rule {
  kind: string
  re: RegExp
  to: string
}

const RULES: Rule[] = [
  { kind: 'llm_key', re: /sk-[A-Za-z0-9_-]{12,}/g, to: '{LLM_KEY}' },
  { kind: 'aws_key', re: /AKIA[0-9A-Z]{16}/g, to: '{AWS_KEY}' },
  { kind: 'bearer', re: /(?:Bearer|token|apikey|api_key)\s*[:=]\s*\S{12,}/gi, to: '{TOKEN}' },
  { kind: 'rrn', re: /\b\d{6}-[1-4]\d{6}\b/g, to: '{주민번호}' },
  { kind: 'phone', re: /\b01\d-?\d{3,4}-?\d{4}\b/g, to: '{연락처}' },
  { kind: 'email', re: /\b[\w.+-]+@[\w-]+\.[\w.]{2,}\b/g, to: '{이메일}' },
  { kind: 'ip', re: /\b(?:\d{1,3}\.){3}\d{1,3}(?::\d{2,5})?\b/g, to: '{IP}' },
  { kind: 'jdbc', re: /jdbc:[a-z]+:[^\s"';]+/gi, to: '{DB_URL}' },
  { kind: 'win_path', re: /\b[a-zA-Z]:\\[^\s"'`)\]]{3,}/g, to: '{로컬경로}' },
  {
    kind: 'unix_path',
    re: /(?:^|[\s"'(=])\/(?:home|data\d?|usr\/local|var\/www|opt|Users)\/[^\s"'`)\],;]{2,}/g,
    to: ' {서버경로}',
  },
  { kind: 'credential', re: /(?:비밀번호|비번|passwd|password|pw)\s*[:=]\s*\S+/gi, to: '{비밀번호}' },
  // 드라이런에서 실제로 평문 노출된 형태다. 확장자로 끝나는 경로(`src/index.ts`)는 제외.
  {
    kind: 'credential_pair',
    re: /^[ \t]*[A-Za-z][\w-]{2,20}\/(?!\S*\.[a-z]{2,4}\s*$)[^\s/]{4,30}[ \t]*$/gm,
    to: '{계정}/{비밀번호}',
  },
  { kind: 'ssh', re: /ssh\s+[\w.-]+@[\w.-]+/g, to: 'ssh {계정}@{호스트}' },
  // 직급이 붙은 한국 인명. 붙여쓰기와 띄어쓰기 모두.
  {
    kind: 'person',
    re: /[가-힣]{2,4}\s?(?:사원|주임|대리|과장|차장|부장|수석|책임|팀장|이사|대표|선임|실장|전임|위원|사장)(?:님|입니다)?/g,
    to: '{담당자}',
  },
]

const trunc = (s: string) => (s.length > 12 ? `${s.slice(0, 12)}…` : s)

/**
 * 참석자 메타에서 얻은 실명 목록으로 안정적인 별칭({동료A}, {동료B})을 부여하는 마스커.
 * 같은 사람이 여러 문서에 나와도 같은 별칭이 되도록 볼트 단위로 하나만 만들어 쓴다.
 */
export function createMasker(knownNames: string[] = []) {
  const alias = new Map<string, string>()
  let seq = 0
  const nextAlias = () => `{동료${String.fromCharCode(65 + seq++)}}`

  // 참석자 필드에는 `업체`·`전체`처럼 사람이 아닌 값도 섞인다 — 인명 형태만 받는다.
  const looksLikeName = (n: string) =>
    /^[가-힣]{2,4}(?:사원|주임|대리|과장|차장|부장|수석|책임|팀장|이사|대표|선임|실장|전임|위원|사장|씨)?님?$/.test(
      n,
    ) && n.length >= 3

  // 긴 이름부터 치환해야 부분 일치로 잘리지 않는다.
  const names = [
    ...new Set(knownNames.map((n) => n.normalize('NFC').trim()).filter((n) => n && looksLikeName(n))),
  ].sort((a, b) => b.length - a.length)
  for (const n of names) alias.set(n, nextAlias())

  const maskText = (input: string): MaskResult => {
    let text = input
    const hits: MaskHit[] = []

    for (const [name, as] of alias) {
      if (text.includes(name)) {
        hits.push({ kind: 'person', sample: trunc(name) })
        text = text.split(name).join(as)
      }
    }
    for (const { kind, re, to } of RULES) {
      text = text.replace(re, (m) => {
        hits.push({ kind, sample: trunc(m) })
        return to
      })
    }
    return { text, hits }
  }

  return { maskText, aliases: alias }
}

/** 마스킹 없이 감지만 한다. EF6 서버측 재검증(`MASKING_MISSING`)에서 사용. */
export function detectSensitive(text: string): MaskHit[] {
  const hits: MaskHit[] = []
  for (const { kind, re } of RULES) {
    for (const m of text.matchAll(re)) hits.push({ kind, sample: trunc(m[0]) })
  }
  return hits
}

/** 별칭 사전 없이 한 번만 쓰는 단순 마스킹. */
export function maskText(input: string): MaskResult {
  return createMasker().maskText(input)
}
