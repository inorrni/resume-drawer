import { supabase } from '@/lib/supabase'

// ALIO 첨부파일 — 프록시 다운로드 · 화면에 띄울 blob URL · 전체 zip 묶음.
//
// 왜 프록시인가: opendata.alio.go.kr 은 **Referer 검사**로 외부에서 온 다운로드를 302 로 튕긴다
// (실측 2026-07-28). 브라우저는 Referer 를 위조할 수 없어 `<a href>` 로는 절대 안 받아진다.
// www.alio.go.kr 의 공고문 PDF 는 직링크로 받아지지만, JS 가 **내용을 읽으려면**(iframe 표시·zip
// 묶기) CORS 때문에 역시 EF 를 거쳐야 한다. 그래서 다운로드는 항상 fetch-attachment 를 쓴다.

/** EF 가 돌려준 에러 봉투에서 메시지를 꺼낸다(invoke 는 status≠2xx 를 error 로 던진다). */
async function messageOf(error: unknown, fallback: string): Promise<string> {
  const ctx = (error as { context?: unknown })?.context
  if (ctx instanceof Response) {
    try {
      const body = await ctx.clone().json()
      const e = body?.error
      if (e?.message) return e.hint ? `${e.message} (${e.hint})` : e.message
    } catch {
      /* JSON 이 아니면 아래 fallback */
    }
  }
  return error instanceof Error ? error.message : fallback
}

/** 첨부 1개를 EF 프록시로 받아온다. `fileNo` = `recrutAtchFileNo`. */
export async function fetchAttachment(jobId: string, fileNo: number | string): Promise<Blob> {
  const { data, error } = await supabase.functions.invoke('fetch-attachment', {
    body: { jobId, fileNo },
  })
  if (error) throw new Error(await messageOf(error, '첨부파일을 받지 못했어요.'))
  // EF 는 application/octet-stream 으로 돌려주므로 supabase-js 가 Blob 을 준다.
  if (!(data instanceof Blob)) throw new Error('첨부 응답 형식이 올바르지 않아요.')
  return data
}

/** 받은 첨부를 파일로 저장시킨다(원래 파일명 유지). */
export async function downloadAttachment(
  jobId: string,
  fileNo: number | string,
  fileName: string,
): Promise<void> {
  const blob = await fetchAttachment(jobId, fileNo)
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName || 'attachment'
  document.body.appendChild(a)
  a.click()
  a.remove()
  // 즉시 revoke 하면 다운로드가 취소되는 브라우저가 있어 한 틱 뒤에 정리한다.
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

/**
 * 첨부를 브라우저에서 **바로 볼 수 있는 URL**(blob:)로 만든다.
 *
 * 왜 직링크를 못 쓰는가: ALIO 는 `Content-Disposition: attachment` 로 주기 때문에
 * `<iframe src=직링크>` 는 표시가 아니라 다운로드가 된다(opendata 쪽은 Referer 검사까지 걸린다).
 * 프록시로 받은 바이트를 application/pdf 로 다시 감싸 blob: URL 을 만들면 같은 오리진이 되어
 * 브라우저 내장 PDF 뷰어(확대·검색·페이지 이동)가 그대로 동작한다.
 *
 * 호출자는 다 쓴 뒤 `URL.revokeObjectURL()` 로 해제해야 한다(970KB 짜리가 메모리에 남는다).
 */
export async function attachmentObjectUrl(
  jobId: string,
  fileNo: number | string,
  mime = 'application/pdf',
): Promise<string> {
  const blob = await fetchAttachment(jobId, fileNo)
  return URL.createObjectURL(new Blob([blob], { type: mime }))
}

/** 파일명에 쓸 수 없는 문자를 걸러낸다(윈도우 기준이 가장 엄격하다). */
const safeName = (s: string) => s.replace(/[\\/:*?"<>|]/g, '_').trim() || 'attachment'

/**
 * 첨부 전체를 **zip 하나로 묶어** 내려준다. 파일명은 `<기관명>첨부파일.zip`.
 *
 * - 다운로드는 **순차**로 한다. 동시에 여러 개를 요청하면 프록시 EF 부담이 크고,
 *   실패 원인을 파일 단위로 알 수 없다.
 * - 압축은 **하지 않는다(level 0 = store)**. 첨부가 이미 zip·hwp·pdf 라 다시 압축해도
 *   거의 줄지 않고 시간만 든다.
 * - 한 건이 실패해도 나머지는 담고, 실패 목록을 돌려준다(빈 zip 이면 에러를 던진다).
 */
export async function downloadAttachmentsAsZip(
  jobId: string,
  files: { fileNo: number | string; name: string }[],
  zipBaseName: string,
  onProgress?: (done: number, total: number) => void,
): Promise<{ zipped: number; failed: string[] }> {
  const { zip } = await import('fflate')

  const entries: Record<string, [Uint8Array, { level: 0 }]> = {}
  const failed: string[] = []
  const used = new Set<string>()

  for (const [i, f] of files.entries()) {
    try {
      const blob = await fetchAttachment(jobId, f.fileNo)
      // 같은 이름이 두 번 오면 zip 안에서 덮어써진다 → 뒤에 (2), (3) 을 붙인다.
      let name = safeName(f.name)
      if (used.has(name)) {
        const dot = name.lastIndexOf('.')
        const stem = dot > 0 ? name.slice(0, dot) : name
        const ext = dot > 0 ? name.slice(dot) : ''
        let n = 2
        while (used.has(`${stem}(${n})${ext}`)) n++
        name = `${stem}(${n})${ext}`
      }
      used.add(name)
      entries[name] = [new Uint8Array(await blob.arrayBuffer()), { level: 0 }]
    } catch {
      failed.push(f.name)
    }
    onProgress?.(i + 1, files.length)
  }

  const zipped = Object.keys(entries).length
  if (!zipped) throw new Error('첨부파일을 하나도 받지 못했어요.')

  const bytes = await new Promise<Uint8Array>((resolve, reject) =>
    zip(entries, { level: 0 }, (err, data) => (err ? reject(err) : resolve(data))),
  )

  // Blob 은 ArrayBuffer 를 요구한다(fflate 의 Uint8Array 는 ArrayBufferLike 라 그대로 못 넣는다).
  const ab = bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength,
  ) as ArrayBuffer
  const url = URL.createObjectURL(new Blob([ab], { type: 'application/zip' }))
  const a = document.createElement('a')
  a.href = url
  a.download = `${safeName(zipBaseName)}첨부파일.zip`
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)

  return { zipped, failed }
}

// 공고문 PDF 를 AI 로 요약해 `rd_jobs.detail_ai` 를 채우던 `enrichFromNoticePdf()` 는 제거했다
// (2026-07-28). 병합셀 표를 텍스트로 복원할 수 없어 **공고문 PDF 를 화면에 직접 띄우는 방식**으로
// 갈아탔다. EF `enrich-job-detail` 과 `rd_jobs.detail_ai` 컬럼은 아직 남아 있으므로,
// 되살릴 때는 `readPdfPages(buf, { layout: true })` 로 페이지 텍스트를 만들어
// `supabase.functions.invoke('enrich-job-detail', { body: { jobId, fileName, pages } })` 하면 된다.
