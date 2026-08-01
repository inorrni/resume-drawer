// P1 파싱 — 볼트 md 1개 → 제목·메타·본문·파일명 토큰.
// ⚠️ macOS 파일시스템은 한글 파일명을 NFD(분해형)로 준다. NFC 정규화를 먼저 하지 않으면
//    파일명 토큰 매칭이 전부 조용히 실패한다(`grep "테이블"` 0개 vs NFC 후 8개).
import { STOP_TOKENS, TOPIC_SYNONYMS } from './dict.ts'

export interface ParsedDoc {
  /** 볼트 상대경로(NFC). 로컬 전용 — DB로 나가지 않는다(해시만 나간다). */
  path: string
  /** 문서 제목(첫 H1 또는 파일명) */
  title: string
  /** 파일명에서 뽑은 주제 토큰(정규화·불용어 제거 후) */
  tokens: string[]
  project: string | null
  category: string | null
  keywords: string[]
  attendees: string[]
  /** 메타 또는 파일명에서 뽑은 대표 날짜(YYYY-MM-DD) */
  docDate: string | null
  /** 메타 블록을 제거한 본문 */
  body: string
}

const META_KEYS = ['상태', '날짜', '카테고리', '키워드', '프로젝트', '참석자'] as const

/** 파일명 앞머리의 날짜 표기를 걷어낸다. `23 08 09`·`23.08.09.`·`23 06 29 -06 30`·`24.11.14.` 등. */
const DATE_PREFIX = /^\s*\d{2}[\s.]+\d{1,2}[\s.]+\d{1,2}\.?(\s*-\s*\d{2}[\s.]+)?([\s.]*\d{1,2}[\s.]+\d{1,2}\.?)?/

/** 파일명 안의 첫 날짜(yy mm dd) — 메타에 날짜가 없을 때 폴백. */
const DATE_IN_NAME = /(\d{2})[\s.]+(\d{1,2})[\s.]+(\d{1,2})/

/** 메타 `날짜: 08/09/2023` 또는 `06/27/2023 → 06/28/2023` */
const META_DATE = /(\d{1,2})\/(\d{1,2})\/(\d{4})/

const pad = (n: string) => n.padStart(2, '0')

/** 라틴은 소문자, 한글은 그대로. 동의어 사전을 통과시켜 대표 토큰으로 바꾼다. */
export function normalizeToken(raw: string): string | null {
  const t = raw.normalize('NFC').trim().replace(/^[[(«"']+|[\])»"'.,:]+$/g, '')
  if (!t) return null
  const lower = /^[a-zA-Z0-9./+-]+$/.test(t) ? t.toLowerCase() : t
  const canon = TOPIC_SYNONYMS[lower] ?? TOPIC_SYNONYMS[t] ?? lower
  if (STOP_TOKENS.has(canon) || STOP_TOKENS.has(lower)) return null
  if (canon.length < 2) return null
  return canon
}

/** 파일명 → 주제 토큰. 날짜 접두 + 현장 접두를 제거한 뒤 쪼갠다. */
export function filenameTokens(fileName: string): string[] {
  let base = fileName.normalize('NFC').replace(/\.(md|txt)$/i, '')
  base = base.replace(DATE_PREFIX, '')
  // 접두 구분자가 있으면 뒤쪽만 주제로 본다.
  const sep = base.search(/[ㅣ|\]]/)
  if (sep >= 0) base = base.slice(sep + 1)
  const out: string[] = []
  for (const piece of base.split(/[,/·]|\s+/)) {
    const tok = normalizeToken(piece)
    if (tok && !out.includes(tok)) out.push(tok)
  }
  return out
}

/**
 * 표시용 제목 — 날짜 접두와 현장 접두를 걷어낸다.
 */
export function displayTitle(raw: string): string {
  let t = raw.normalize('NFC').replace(/\.(md|txt)$/i, '').trim()
  t = t.replace(DATE_PREFIX, '').trim()
  // 접두가 두 겹인 경우가 있어 두 번까지 걷어낸다.
  for (let i = 0; i < 2; i++) {
    const sep = t.search(/[ㅣ|\]]/)
    if (sep < 0 || sep >= 12) break
    t = t.slice(sep + 1).trim()
  }
  return t.replace(/^[.\-–\s,]+/, '').trim()
}

/** 평문 메타(Notion export) 또는 YAML frontmatter를 읽고 본문과 분리한다. */
export function parseDoc(relPath: string, rawText: string): ParsedDoc {
  const path = relPath.normalize('NFC')
  const fileName = path.split('/').pop() ?? path
  const text = rawText.normalize('NFC').replace(/\r\n/g, '\n')

  const meta: Record<string, string> = {}
  let body = text

  // YAML frontmatter (볼트 265개 중 5개)
  const ym = text.match(/^---\n([\s\S]*?)\n---\n?/)
  if (ym) {
    for (const line of ym[1].split('\n')) {
      const m = line.match(/^([^:]+):\s*(.*)$/)
      if (m) meta[m[1].trim()] = m[2].trim()
    }
    body = text.slice(ym[0].length)
  }

  // 평문 메타: H1 아래 `키: 값` 이 이어지는 블록
  const lines = body.split('\n')
  let cut = 0
  for (let i = 0; i < Math.min(lines.length, 20); i++) {
    const m = lines[i].match(/^([가-힣]+):\s*(.+)$/)
    if (m && (META_KEYS as readonly string[]).includes(m[1])) {
      meta[m[1]] = m[2].trim()
      cut = i + 1
    }
  }
  if (cut > 0) body = lines.slice(cut).join('\n')

  const h1 = body.match(/^#\s+(.+)$/m) ?? text.match(/^#\s+(.+)$/m)
  const title = (h1?.[1] ?? fileName.replace(/\.(md|txt)$/i, '')).trim()

  const split = (v?: string) =>
    (v ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)

  // 날짜: 메타(`08/09/2023`) 우선, 없으면 파일명(`23 08 09`)
  let docDate: string | null = null
  const md = meta['날짜']?.match(META_DATE)
  if (md) docDate = `${md[3]}-${pad(md[1])}-${pad(md[2])}`
  else {
    const fd = fileName.normalize('NFC').match(DATE_IN_NAME)
    if (fd) docDate = `20${fd[1]}-${pad(fd[2])}-${pad(fd[3])}`
  }

  return {
    path,
    title,
    tokens: filenameTokens(fileName),
    project: meta['프로젝트'] || null,
    category: meta['카테고리'] || null,
    keywords: split(meta['키워드']),
    attendees: split(meta['참석자']),
    docDate,
    body: body.trim(),
  }
}
