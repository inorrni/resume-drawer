// EF3 collect-jobs — 공식 채용 API를 어댑터로 조회 → 정규화 → rd_jobs upsert(중복 방지).
// 크롤링 금지·공식 API only. 개별 어댑터 실패는 부분 성공(partial:true). 기획 §EF3.
import { userClient } from '../_shared/supabaseClient.ts'
import { ok, err } from '../_shared/response.ts'
import { cors } from '../_shared/cors.ts'
import { ADAPTERS, type AdapterQuery, type NormalizedJob } from './adapters.ts'

const keyOf = (j: { source: string; external_id: string }) => `${j.source}|${j.external_id}`

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    if (req.method !== 'POST') return err('VALIDATION_FAILED', 'POST only', 400)
    if (!req.headers.get('Authorization'))
      return err('UNAUTHORIZED', 'Authorization 헤더가 없습니다.', 401)

    const body = await req.json().catch(() => ({}))
    const requested: string[] = Array.isArray(body.adapters) && body.adapters.length
      ? body.adapters
      : ['alio']
    const query: AdapterQuery = body.query ?? {}

    const sb = userClient(req)
    const { data: auth } = await sb.auth.getUser()
    const userId = auth?.user?.id
    if (!userId) return err('UNAUTHORIZED', '사용자를 확인할 수 없습니다.', 401)

    // action='preview': 저장하지 않고 원본 응답(목록 1건 + 상세)만 확인한다.
    // AI 설정 > 연동 서비스의 "응답 미리보기"가 쓴다.
    if (body.action === 'preview') {
      const adapter = ADAPTERS[requested[0]]
      if (!adapter?.preview)
        return err('VALIDATION_FAILED', `미리보기를 지원하지 않는 어댑터: ${requested[0]}`, 400)
      try {
        return ok({ adapter: adapter.key, preview: await adapter.preview(query) })
      } catch (e) {
        return err('INTERNAL', String(e).slice(0, 300), 502)
      }
    }

    // 1) 어댑터별 수집(실패는 부분 성공).
    const errors: { adapter: string; message: string }[] = []
    const fetched: NormalizedJob[] = []
    for (const k of requested) {
      const adapter = ADAPTERS[k]
      if (!adapter) {
        errors.push({ adapter: k, message: '알 수 없는 어댑터' })
        continue
      }
      try {
        fetched.push(...(await adapter.fetch(query)))
      } catch (e) {
        errors.push({ adapter: k, message: String(e).slice(0, 200) })
      }
    }
    const partial = errors.length > 0

    // 2) 배치 내 중복 제거.
    const seen = new Set<string>()
    const rows = fetched.filter((j) => {
      const kk = keyOf(j)
      if (seen.has(kk)) return false
      seen.add(kk)
      return true
    })

    if (rows.length === 0)
      return ok({ collected: 0, deduped: 0, jobs: [], partial, errors })

    // 3) 기존 보유분(중복 수집 표시용).
    const { data: existing } = await sb
      .from('rd_jobs')
      .select('source, external_id')
      .in('external_id', rows.map((r) => r.external_id))
    const existingKeys = new Set((existing ?? []).map(keyOf))
    const deduped = rows.filter((r) => existingKeys.has(keyOf(r))).length

    // 4) upsert(unique(user_id,source,external_id)).
    const { data: upserted, error: ue } = await sb
      .from('rd_jobs')
      .upsert(
        rows.map((r) => ({ ...r, user_id: userId })),
        { onConflict: 'user_id,source,external_id' },
      )
      .select('id, title, company, origin_url, location_text')
    if (ue) return err('INTERNAL', ue.message, 500)

    return ok({ collected: rows.length, deduped, jobs: upserted ?? [], partial, errors })
  } catch (e) {
    return err('INTERNAL', String(e), 500)
  }
})
