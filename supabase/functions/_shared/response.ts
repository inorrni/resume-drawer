import { cors } from './cors.ts'

// 기획 §0 공통 응답 봉투: 성공 {ok:true,data}, 실패 {ok:false,error:{code,message,hint}}.
const json = { ...cors, 'Content-Type': 'application/json' }

export function ok(data: unknown): Response {
  return new Response(JSON.stringify({ ok: true, data }), { headers: json })
}

// 에러 코드: UNAUTHORIZED 401 · FORBIDDEN 403 · VALIDATION_FAILED 400 ·
// MASKING_MISSING 422 · UPSTREAM_ERROR 502 · RATE_LIMITED 429 · INTERNAL 500
export function err(
  code: string,
  message: string,
  status = 400,
  hint?: string,
): Response {
  return new Response(
    JSON.stringify({ ok: false, error: { code, message, hint } }),
    { status, headers: json },
  )
}
