// EF5 match-cards — 공고 요구역량 ↔ 승인 경험카드 매칭.
//
// 설계 요지(기획 §EF5):
//  - 점수 계산은 **Postgres RPC(`rd_match_cards`)** 가 한다. 이 함수는 인증·검증·응답 봉투만 맡는다
//    (왕복 최소화 + 점수 정의를 DB 한 곳에 둔다).
//  - LLM 을 호출하지 않는다. 매칭은 태그 교집합이므로 환각의 여지가 없고, 비용도 0 이다.
//  - **억지로 채우지 않는다**: 겹치는 태그가 없으면 빈 배열을 주고, 못 덮은 요구항목을
//    `unmet` 으로 그대로 돌려준다. 이것이 자소서 "보완 필요" 목록의 근거가 된다.
//  - 0건일 때는 반드시 `note` 로 사유를 준다(EF1 에서 "0장인데 왜인지 모른다"로 네 번 헤맸다).
import { userClient } from '../_shared/supabaseClient.ts'
import { ok, err } from '../_shared/response.ts'
import { cors } from '../_shared/cors.ts'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** 숫자 파라미터를 범위 안으로 눌러 담는다(잘못된 값이 SQL 까지 내려가지 않게). */
function clampNum(v: unknown, def: number, min: number, max: number): number {
  const n = typeof v === 'number' ? v : Number(v)
  if (!Number.isFinite(n)) return def
  return Math.min(max, Math.max(min, n))
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    if (req.method !== 'POST') return err('VALIDATION_FAILED', 'POST only', 400)
    if (!req.headers.get('Authorization'))
      return err('UNAUTHORIZED', 'Authorization 헤더가 없습니다.', 401)

    const body = await req.json().catch(() => ({}))
    const jobId: string = body.job_id ?? ''
    if (!UUID_RE.test(jobId))
      return err('VALIDATION_FAILED', 'job_id(uuid)가 필요합니다.', 400)

    const topK = Math.round(clampNum(body.top_k, 4, 1, 20))
    const threshold = clampNum(body.threshold, 0.1, 0, 1)
    // 자소서 문항 키워드. 공고 요구역량에 더해 "이 문항이 묻는 것"으로도 매칭한다
    // (문항마다 다른 카드가 추천되어야 하므로).
    const extra: string[] = Array.isArray(body.question_keywords)
      ? body.question_keywords
          .filter((t: unknown): t is string => typeof t === 'string')
          .map((t: string) => t.trim())
          .filter(Boolean)
          .slice(0, 20)
      : []

    // RLS 가 그대로 걸린다(요청자 JWT) — 남의 공고·카드는 애초에 보이지 않는다.
    const sb = userClient(req)
    const { data, error } = await sb.rpc('rd_match_cards', {
      p_job_id: jobId,
      p_top_k: topK,
      p_threshold: threshold,
      p_extra_terms: extra,
    })

    if (error) {
      // 함수가 없으면(마이그레이션 미반영) 원인을 바로 알 수 있게 힌트로 알린다.
      const missing = /rd_match_cards|does not exist|schema cache/i.test(error.message ?? '')
      return err(
        'INTERNAL',
        '매칭 계산에 실패했습니다.',
        500,
        missing
          ? `RPC rd_match_cards 를 찾을 수 없습니다 — 마이그레이션(match_engine)을 원격에 반영하세요. ${error.message}`
          : String(error.message ?? error).slice(0, 300),
      )
    }

    const result = (data ?? {}) as Record<string, unknown>
    return ok({
      matches: result.matches ?? [],
      unmet: result.unmet ?? [],
      req_terms: result.req_terms ?? [],
      approved_cards: result.approved_cards ?? 0,
      threshold: result.threshold ?? threshold,
      note: result.note ?? null,
    })
  } catch (e) {
    return err('INTERNAL', String(e), 500)
  }
})
