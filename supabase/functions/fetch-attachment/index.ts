// EF fetch-attachment — ALIO 첨부파일 프록시(바이트를 그대로 되돌려준다).
//
// 왜 프록시가 필요한가 (2026-07-28 실측):
//   opendata.alio.go.kr 의 다운로드 경로는 **Referer 검사**를 한다.
//     Referer: https://opendata.alio.go.kr/...  → 200 (파일)
//     Referer: http://localhost:5173/ · Referer 없음 · 쿠키만 → 302 → /new  (홈으로 튕김)
//   브라우저는 Referer 를 위조할 수 없고 화면 링크는 rel="noreferrer" 라 100% 막힌다.
//   그래서 서버에서 Referer 를 붙여 받아 프록시한다(핫링크 차단 우회이지 인증 우회가 아니다 —
//   공개 오픈데이터이고 URL 은 공식 API 가 준 값이다). 공고당 필요할 때 1회만 부른다.
//   ※ www.alio.go.kr 의 공고문 PDF 는 Referer 검사가 없어 직링크로도 받아지지만,
//     브라우저 JS 가 **내용을 읽으려면**(pdf.js 파싱) CORS 때문에 여기를 거쳐야 한다.
//
// SSRF 방어: 클라이언트는 `fileNo` 만 보낸다. 실제 URL 은 그 사용자의 rd_jobs.detail.files
// (RLS 적용)에서 찾고, 호스트가 alio.go.kr 계열인지 한 번 더 확인한 뒤 요청한다.
import { userClient } from '../_shared/supabaseClient.ts'
import { err } from '../_shared/response.ts'
import { cors } from '../_shared/cors.ts'

/** 첨부 하나가 이 크기를 넘으면 받지 않는다(EF 메모리·응답 한계). */
const MAX_BYTES = 25 * 1024 * 1024

const UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 ' +
  '(KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36'

interface FileRow {
  url?: unknown
  atchFileNm?: unknown
  recrutAtchFileNo?: unknown
}

/** alio.go.kr 및 그 서브도메인만 허용. */
function isAllowedHost(host: string): boolean {
  return host === 'alio.go.kr' || host.endsWith('.alio.go.kr')
}

/** 그 호스트의 페이지에서 온 요청처럼 보이게 한다(핫링크 차단 통과). */
function refererFor(u: URL): string {
  return u.host === 'opendata.alio.go.kr' ? 'https://opendata.alio.go.kr/new' : `${u.origin}/`
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    if (req.method !== 'POST') return err('VALIDATION_FAILED', 'POST only', 400)
    if (!req.headers.get('Authorization'))
      return err('UNAUTHORIZED', 'Authorization 헤더가 없습니다.', 401)

    const body = await req.json().catch(() => ({}))
    const jobId = typeof body.jobId === 'string' ? body.jobId : ''
    const fileNo = body.fileNo
    if (!jobId || fileNo == null)
      return err('VALIDATION_FAILED', 'jobId·fileNo 가 필요합니다.', 400)

    const sb = userClient(req)
    const { data: auth } = await sb.auth.getUser()
    if (!auth?.user?.id) return err('UNAUTHORIZED', '사용자를 확인할 수 없습니다.', 401)

    // RLS 로 본인 공고만 조회된다.
    const { data: job, error: je } = await sb
      .from('rd_jobs')
      .select('detail')
      .eq('id', jobId)
      .single()
    if (je) return err('INTERNAL', je.message, 500)

    const detail = (job?.detail ?? {}) as Record<string, unknown>
    const files: FileRow[] = Array.isArray(detail.files) ? (detail.files as FileRow[]) : []
    const row = files.find((f) => String(f.recrutAtchFileNo) === String(fileNo))
    if (!row?.url)
      return err('VALIDATION_FAILED', '그 공고의 첨부 목록에 없는 파일입니다.', 400)

    let url: URL
    try {
      url = new URL(String(row.url))
    } catch {
      return err('VALIDATION_FAILED', '첨부 URL 형식이 올바르지 않습니다.', 400)
    }
    if (url.protocol !== 'https:' || !isAllowedHost(url.host))
      return err('FORBIDDEN', `허용되지 않은 첨부 호스트: ${url.host}`, 403)

    const upstream = await fetch(url.toString(), {
      headers: { 'User-Agent': UA, Referer: refererFor(url), Accept: '*/*' },
      redirect: 'manual', // 302(=차단)를 성공으로 오인하지 않기 위해 따라가지 않는다.
    })
    if (upstream.status >= 300 && upstream.status < 400) {
      // Referer 정책이 바뀌면 여기로 온다 — 조용히 빈 파일을 주지 않고 원인을 알린다.
      return err(
        'UPSTREAM_ERROR',
        'ALIO 가 다운로드를 거부했습니다(홈으로 리다이렉트).',
        502,
        `location=${upstream.headers.get('location') ?? '?'}`,
      )
    }
    if (!upstream.ok)
      return err('UPSTREAM_ERROR', `ALIO ${upstream.status}`, 502, url.host)

    const declared = Number(upstream.headers.get('content-length') ?? '0')
    if (declared > MAX_BYTES)
      return err('VALIDATION_FAILED', `첨부가 너무 큽니다(${declared} bytes).`, 413)

    const buf = await upstream.arrayBuffer()
    if (buf.byteLength > MAX_BYTES)
      return err('VALIDATION_FAILED', `첨부가 너무 큽니다(${buf.byteLength} bytes).`, 413)

    // ALIO 는 Content-Type 을 zip·hwp 에도 text/html 로 준다 — 신뢰할 수 없다.
    // 형식 판별은 호출자가 atchFileNm 확장자로 한다. 여기서는 octet-stream 으로 고정한다
    // (supabase-js invoke 는 이 타입을 Blob 으로 돌려준다).
    return new Response(buf, {
      headers: {
        ...cors,
        'Content-Type': 'application/octet-stream',
        'Content-Length': String(buf.byteLength),
        'X-File-Name': encodeURIComponent(String(row.atchFileNm ?? 'attachment')),
        'Access-Control-Expose-Headers': 'X-File-Name',
      },
    })
  } catch (e) {
    return err('INTERNAL', String(e), 500)
  }
})
