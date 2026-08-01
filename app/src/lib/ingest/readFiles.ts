// 업로드 파일 → 텍스트. **브라우저 안에서만** 읽는다(네트워크 요청 0).
//
// 성향 분석은 검사 결과 PDF(강점검사·성격검사)를 받는 일이 많아 md/txt 로는 부족하다.
// pdf.js 를 쓰되 **동적 import** 한다 — 번들이 이미 630KB 경고 상태라
// 성향 화면에 들어와 파일을 고를 때만 내려받게 한다.

export interface ReadFile {
  /** 파일명(로컬 표시용). 서버로 보낼지는 호출자가 정한다. */
  name: string
  /** 마지막 수정일 YYYY.MM.DD */
  date: string
  text: string
  /** 읽기 실패 사유(있으면 text 는 빈 문자열) */
  error?: string
}

const fmtDate = (ms: number) => {
  const d = new Date(ms)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}.${p(d.getMonth() + 1)}.${p(d.getDate())}`
}

const readAsText = (f: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(String(r.result ?? ''))
    r.onerror = () => reject(r.error)
    r.readAsText(f)
  })

/** pdf.js TextItem 중 우리가 쓰는 부분(좌표·폭·문자열). */
interface PdfTextItem {
  str?: unknown
  width?: unknown
  transform?: unknown
}

/** 같은 줄로 볼 y 오차(pt). 한글 본문 기준으로 실측해 정한 값. */
const Y_TOL = 3.2
/** 이보다 x 가 벌어지면 다른 칸(표의 셀 경계)으로 본다. */
const COL_GAP = 6

/**
 * 한 페이지의 TextItem 들을 **좌표로 줄·칸을 복원**해 텍스트로 만든다.
 *
 * 왜 필요한가(실측 2026-07-28): 좌표를 버리고 str 을 공백으로 이어붙이면 표가 한 줄로 뭉개진다.
 *   기존: `직렬 채용분야 인원 근무지 연봉 임용일 행정직 일반행정 6급 직 무 기술서 2명 본사 …`
 *   복원: `직렬 | 채용분야(직급) | 인원 | 근무지 | 연봉 | 임용일`  ← 헤더와 행이 살아난다
 * 공고문은 자격기준·전형 배점이 전부 표라서, 이게 없으면 LLM 이 쓸 근거가 아예 없다.
 * 병합셀(rowspan)까지 완벽히 복원하지는 못한다 — 세로로 쪼개진 셀은 여러 줄로 남는다.
 */
function layoutPageText(items: PdfTextItem[]): string {
  const cells = items
    .map((it) => ({
      s: typeof it.str === 'string' ? it.str : '',
      w: typeof it.width === 'number' ? it.width : 0,
      t: Array.isArray(it.transform) ? (it.transform as number[]) : null,
    }))
    .filter((c) => c.s.trim() && c.t)
    .map((c) => ({ s: c.s, w: c.w, x: c.t![4], y: c.t![5] }))

  // 1) y 로 줄 묶기(위 → 아래).
  const lines: { y: number; cells: typeof cells }[] = []
  for (const c of [...cells].sort((a, b) => b.y - a.y || a.x - b.x)) {
    const line = lines.find((l) => Math.abs(l.y - c.y) <= Y_TOL)
    if (line) {
      line.cells.push(c)
      line.y = (line.y * (line.cells.length - 1) + c.y) / line.cells.length
    } else lines.push({ y: c.y, cells: [c] })
  }

  // 2) 줄 안에서 x 간격이 벌어지는 지점을 칸 경계로 보고 ' | ' 로 잇는다.
  return lines
    .map((l) => {
      const sorted = l.cells.sort((a, b) => a.x - b.x)
      const parts: string[] = []
      let cur = sorted[0].s
      let end = sorted[0].x + sorted[0].w
      for (const c of sorted.slice(1)) {
        if (c.x - end > COL_GAP) {
          parts.push(cur.trim())
          cur = c.s
        } else cur += c.s
        end = c.x + c.w
      }
      parts.push(cur.trim())
      return parts.filter(Boolean).join(' | ')
    })
    .filter(Boolean)
    .join('\n')
}

/**
 * PDF → **페이지별** 텍스트 배열.
 * 페이지 단위로 돌려주는 이유: 공고문 PDF 는 20페이지가 넘어 필요한 페이지만 골라
 * 보내야 한다(EF enrich-job-detail). 빈 페이지도 자리를 지킨다 —
 * 인덱스가 곧 페이지 번호(i+1)이고 그 번호를 근거로 저장하기 때문이다.
 *
 * `layout: true` 면 좌표로 줄·칸을 복원한다(표가 있는 공고문용).
 * 기본값은 기존 동작(좌표 무시, 공백 이어붙이기) — 성향 분석 등 기존 호출부의 회귀를 막는다.
 */
export async function readPdfPages(
  data: ArrayBuffer,
  opts: { layout?: boolean } = {},
): Promise<string[]> {
  // 워커까지 번들에 포함해 외부 CDN 을 타지 않게 한다(로컬 우선 원칙).
  const pdfjs = await import('pdfjs-dist')
  const workerSrc = (await import('pdfjs-dist/build/pdf.worker.mjs?url')).default
  pdfjs.GlobalWorkerOptions.workerSrc = workerSrc

  const doc = await pdfjs.getDocument({ data }).promise
  const out: string[] = []
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i)
    const content = await page.getTextContent()
    out.push(
      opts.layout
        ? layoutPageText(content.items as PdfTextItem[])
        : content.items
            // TextItem 만 (TextMarkedContent 는 str 이 없다)
            .map((it) => (typeof (it as { str?: unknown }).str === 'string' ? (it as { str: string }).str : ''))
            .join(' ')
            .replace(/[ \t]+/g, ' ')
            .trim(),
    )
  }
  await doc.cleanup()
  return out
}

/** PDF → 텍스트 한 덩이. 빈 페이지는 버리고 페이지 사이를 빈 줄로 잇는다. */
async function readPdf(f: File): Promise<string> {
  const pages = await readPdfPages(await f.arrayBuffer())
  return pages.filter(Boolean).join('\n\n')
}

/** 파일 하나를 텍스트로. 확장자로 처리 방식을 고른다. */
export async function readFileText(f: File): Promise<ReadFile> {
  const base = { name: f.name, date: fmtDate(f.lastModified) }
  try {
    const lower = f.name.toLowerCase()
    if (lower.endsWith('.pdf')) return { ...base, text: await readPdf(f) }
    if (lower.endsWith('.md') || lower.endsWith('.txt'))
      return { ...base, text: await readAsText(f) }
    return { ...base, text: '', error: '지원하지 않는 형식입니다(.md, .txt, .pdf 만).' }
  } catch (e) {
    return { ...base, text: '', error: e instanceof Error ? e.message : '읽기 실패' }
  }
}

export async function readFiles(files: File[]): Promise<ReadFile[]> {
  const out: ReadFile[] = []
  for (const f of files) out.push(await readFileText(f))
  return out
}
