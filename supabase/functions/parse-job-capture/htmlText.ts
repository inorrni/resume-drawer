// Document Parse 가 준 HTML → 표 구조를 살린 텍스트.
//
// 별도 파일인 이유: 실제 응답 HTML 로 로컬 검증을 하려면 import 가 필요한데,
// index.ts 는 불러오는 순간 Deno.serve 가 뜬다.
//
// 셀 경계를 ' | ' 로 남기는 이유는 7/28 과 같다 — 셀을 공백으로 이어붙이면 표가 한 줄로 뭉개져
// LLM 이 어느 값이 어느 열인지 알 수 없다. 여기서는 <td> 경계가 원문 표 그대로라 더 정확하다.

const ENTITIES: Record<string, string> = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&apos;': "'",
  '&nbsp;': ' ',
}

export function htmlToText(html: string): string {
  let s = html.replace(/\r/g, '')
  s = s.replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, '')
  s = s.replace(/<\/t[dh]>/gi, ' | ')
  s = s.replace(/<\/tr>/gi, '\n')
  s = s.replace(/<br\s*\/?>/gi, '\n')
  s = s.replace(/<\/(p|div|h[1-6]|li|table|thead|tbody|caption)>/gi, '\n')
  s = s.replace(/<[^>]+>/g, '')
  for (const [k, v] of Object.entries(ENTITIES)) s = s.split(k).join(v)
  s = s.replace(/&#(\d+);/g, (_, d) => String.fromCharCode(Number(d)))
  return s
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trim().replace(/\s*\|\s*$/, '').trim())
    .filter(Boolean)
    .join('\n')
}
