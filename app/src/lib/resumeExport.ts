import type { ResumeSections } from '@/types/domain'

// 이력서 내보내기 — 의존성 없이 브라우저 기능만 쓴다.
//
//  · 텍스트/Markdown : Blob 다운로드
//  · Word(.doc)      : HTML 을 Word 가 여는 형식으로 감싼 Blob (docx 라이브러리 불필요)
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

/** Word 가 여는 HTML 문서(.doc). docx 라이브러리 없이 서식이 유지된다. */
export function exportWord(md: string, name: string) {
  const html =
    `<html xmlns:o="urn:schemas-microsoft-com:office:office" ` +
    `xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">` +
    `<head><meta charset="utf-8"><title>${esc(name)}</title>` +
    `<style>body{font-family:'맑은 고딕',sans-serif;font-size:11pt;line-height:1.7}` +
    `h1{font-size:20pt;margin:0 0 4pt}h2{font-size:13pt;color:#3a5a40;margin:14pt 0 6pt}` +
    `p{margin:3pt 0}</style></head><body>${toHtml(md)}</body></html>`
  download(new Blob([html], { type: 'application/msword;charset=utf-8' }), `${name}.doc`)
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
