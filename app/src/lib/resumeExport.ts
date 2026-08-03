import type { ResumeSections } from '@/types/domain'

// 이력서 내보내기 — 새 의존성 없이 브라우저 기능 + 이미 있는 fflate 로만 만든다.
//
//  · 텍스트/Markdown : Blob 다운로드
//  · Word(.docx)     : OOXML 패키지를 직접 조립해 zip (아래 exportDocx 주석 참조)
//  · PDF             : 인쇄 창(window.print) — 사용자가 "PDF로 저장"을 고른다
//
// 한글(.hwp)은 제외했다 — 브라우저에서 생성할 방법이 없다(2026-07-27 결정).

/** 켜진 섹션만 순서대로 마크다운으로 만든다. */
export function toMarkdown(s: ResumeSections, sectionNames: string[]): string {
  const on = (n: string) => s.enabled?.[n] ?? false
  const out: string[] = []
  const b = s.basic ?? {}

  if (on('기본정보')) {
    out.push(`# ${b.name ?? ''}`.trim())
    if (b.title) out.push(b.title)
    const meta = [b.email, b.phone, b.address, b.link, b.birth].filter(Boolean)
    if (meta.length) out.push(meta.join(' · '))
  }
  if (s.intro?.trim()) out.push('', s.intro.trim())
  if (on('핵심역량') && s.core?.length) out.push('', '## 핵심역량', s.core.join(' · '))

  for (const name of sectionNames) {
    if (name === '기본정보' || name === '핵심역량') continue
    if (!on(name)) continue
    const body = s.text?.[name]?.trim()
    if (!body) continue
    out.push('', `## ${name}`, body)
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim()
}

function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  // revoke 를 즉시 하면 사파리에서 다운로드가 취소된다 — 한 틱 뒤에.
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

const esc = (t: string) =>
  t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** 마크다운 → 간단 HTML(제목·문단·불릿만). 내보내기용이라 완전한 파서는 필요 없다. */
function toHtml(md: string): string {
  return md
    .split('\n')
    .map((line) => {
      const t = line.trim()
      if (!t) return ''
      if (t.startsWith('## ')) return `<h2>${esc(t.slice(3))}</h2>`
      if (t.startsWith('# ')) return `<h1>${esc(t.slice(2))}</h1>`
      if (t.startsWith('•') || t.startsWith('- '))
        return `<p style="margin:2px 0 2px 12px">${esc(t)}</p>`
      return `<p>${esc(t)}</p>`
    })
    .filter(Boolean)
    .join('\n')
}

export function exportText(md: string, name: string) {
  download(new Blob([md], { type: 'text/plain;charset=utf-8' }), `${name}.txt`)
}

/*
 * 2026-08-01: `.doc`(HTML 위장) 폐기 — 메뉴는 `Word (.docx)` 라고 하는데 실제로는 HTML 을
 * `application/msword` 로 감싼 `.doc` 였다. 확장자와 내용이 달라 최신 Word 는 열기를
 * 거부하고(맥 Pages 는 아예 못 연다) 사용자가 "열리지 않는다"고 보고했다.
 * 아래 원본은 되살릴 판단이 필요할 때를 위해 남긴다.
 *
 *   export function exportWord(md: string, name: string) {
 *     const html =
 *       `<html xmlns:o="urn:schemas-microsoft-com:office:office" ` +
 *       `xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">` +
 *       `<head><meta charset="utf-8"><title>${esc(name)}</title>` +
 *       `<style>body{font-family:'맑은 고딕',sans-serif;font-size:11pt;line-height:1.7}` +
 *       `h1{font-size:20pt;margin:0 0 4pt}h2{font-size:13pt;color:#3a5a40;margin:14pt 0 6pt}` +
 *       `p{margin:3pt 0}</style></head><body>${toHtml(md)}</body></html>`
 *     download(new Blob([html], { type: 'application/msword;charset=utf-8' }), `${name}.doc`)
 *   }
 */

/** XML 텍스트 노드 이스케이프. 제어문자는 XML 이 금지하므로 함께 턴다. */
const xesc = (t: string) =>
  t
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')

/** w:sz 는 **half-point** 다(11pt → 22). 한 곳에서만 환산한다. */
const halfPt = (pt: number) => String(pt * 2)

/**
 * 문단 하나. Word 기본 스타일에 기대지 않고 서식을 런에 직접 준다
 * (그래야 `styles.xml` 없이도 어느 뷰어에서나 같게 보인다).
 */
function para(
  text: string,
  o: { pt: number; bold?: boolean; color?: string; before?: number; after?: number; indent?: number } ,
): string {
  const pPr =
    `<w:pPr><w:spacing w:before="${o.before ?? 0}" w:after="${o.after ?? 60}"` +
    ` w:line="300" w:lineRule="auto"/>` +
    (o.indent ? `<w:ind w:left="${o.indent}"/>` : '') +
    `</w:pPr>`
  const rPr =
    `<w:rPr>` +
    // 한글은 eastAsia 폰트를 따로 지정해야 Word 가 맑은 고딕으로 잡는다.
    `<w:rFonts w:ascii="Malgun Gothic" w:eastAsia="맑은 고딕" w:hAnsi="Malgun Gothic" w:cs="Malgun Gothic"/>` +
    (o.bold ? '<w:b/>' : '') +
    (o.color ? `<w:color w:val="${o.color}"/>` : '') +
    `<w:sz w:val="${halfPt(o.pt)}"/><w:szCs w:val="${halfPt(o.pt)}"/>` +
    `</w:rPr>`
  // xml:space="preserve" 가 없으면 앞뒤 공백이 사라진다.
  return `<w:p>${pPr}<w:r>${rPr}<w:t xml:space="preserve">${xesc(text)}</w:t></w:r></w:p>`
}

/** 마크다운 → OOXML 본문. toHtml 과 같은 규칙(제목·불릿·문단)만 다룬다. */
function toDocxBody(md: string): string {
  return md
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((t) => {
      if (t.startsWith('## ')) return para(t.slice(3), { pt: 13, bold: true, color: '3A5A40', before: 280, after: 120 })
      if (t.startsWith('# ')) return para(t.slice(2), { pt: 20, bold: true, after: 80 })
      if (t.startsWith('•') || t.startsWith('- ')) return para(t, { pt: 11, indent: 240 })
      return para(t, { pt: 11 })
    })
    .join('')
}

const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'

/**
 * 진짜 `.docx`(OOXML 패키지)를 만든다.
 *
 * docx 는 정해진 부품을 담은 zip 이다. Word 가 열려면 최소 세 개가 있어야 한다 —
 * `[Content_Types].xml`(부품별 MIME), `_rels/.rels`(진입점이 word/document.xml 이라는 선언),
 * `word/document.xml`(본문). 서식은 런에 직접 주므로 `styles.xml` 은 없어도 된다.
 * zip 은 이미 쓰고 있는 `fflate` 로 만든다(새 의존성 0).
 */
export async function buildDocx(md: string): Promise<Blob> {
  const { zipSync, strToU8 } = await import('fflate')
  const decl = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'

  const contentTypes =
    `${decl}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
    `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
    `<Default Extension="xml" ContentType="application/xml"/>` +
    `<Override PartName="/word/document.xml" ContentType="${DOCX_MIME}.main+xml"/>` +
    `</Types>`

  const rels =
    `${decl}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    `<Relationship Id="rId1" Target="word/document.xml" ` +
    `Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument"/>` +
    `</Relationships>`

  const document =
    `${decl}<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">` +
    `<w:body>${toDocxBody(md)}` +
    // A4 + 20mm 여백(twip: 1mm ≈ 56.7)
    `<w:sectPr><w:pgSz w:w="11906" w:h="16838"/>` +
    `<w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" ` +
    `w:header="0" w:footer="0" w:gutter="0"/></w:sectPr>` +
    `</w:body></w:document>`

  // `[Content_Types].xml` 을 먼저 넣는다 — 앞쪽에 오길 기대하는 뷰어가 있다.
  const zipped = zipSync({
    '[Content_Types].xml': strToU8(contentTypes),
    '_rels/.rels': strToU8(rels),
    'word/document.xml': strToU8(document),
  })

  // fflate 의 Uint8Array 는 ArrayBufferLike 라 Blob 에 그대로 못 넣는다 — 복사해서 넘긴다.
  const bytes = new Uint8Array(zipped)
  return new Blob([bytes.buffer as ArrayBuffer], { type: DOCX_MIME })
}

/** 생성과 다운로드를 나눈 이유: 패키지가 실제로 Word 에서 열리는지 따로 검증하기 위해. */
export async function exportDocx(md: string, name: string): Promise<void> {
  download(await buildDocx(md), `${name}.docx`)
}

/**
 * PDF — 새 창에 인쇄용 문서를 띄우고 인쇄 대화상자를 연다.
 * 사용자가 "대상: PDF로 저장"을 고르면 그대로 저장된다(추가 의존성 0).
 */
export function exportPdf(md: string, name: string) {
  const w = window.open('', '_blank')
  if (!w) {
    alert('팝업이 차단되었습니다. 이 사이트의 팝업을 허용한 뒤 다시 시도해 주세요.')
    return
  }
  w.document.write(
    `<html><head><meta charset="utf-8"><title>${esc(name)}</title>` +
      `<style>@page{margin:18mm}body{font-family:-apple-system,'Apple SD Gothic Neo',sans-serif;` +
      `font-size:11pt;line-height:1.75;color:#26261f}` +
      `h1{font-size:22pt;margin:0 0 4pt}h2{font-size:13pt;color:#3a5a40;` +
      `margin:16pt 0 6pt;border-bottom:1px solid #d7e0cd;padding-bottom:3pt}` +
      `p{margin:3pt 0}</style></head><body>${toHtml(md)}</body></html>`,
  )
  w.document.close()
  w.focus()
  // 렌더가 끝난 뒤 인쇄 대화상자를 연다.
  setTimeout(() => w.print(), 300)
}
