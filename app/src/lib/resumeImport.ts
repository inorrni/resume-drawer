import type { ResumeSections } from '@/types/domain'

// 이력서 가져오기 — 마크다운 1장 → ResumeSections. `resumeExport.toMarkdown` 의 역방향이다.
//
// 대상은 "볼트에 정리해 둔 이력서 항목 문서"다. 실제 파일이 이렇게 생겼다:
//
//   ---            ← YAML frontmatter
//   tags: [...]
//   ---
//   > [!info] 사용법   ← 콜아웃(본문이 아니다)
//   ## 3. 경력사항     ← 번호가 붙은 섹션 제목
//   | 구분 | 근무기간 | ... |   ← 표
//
// 섹션 본문은 textarea(평문)에 들어가므로 표·강조·위키링크를 **평문으로 눕혀서** 넣는다.
// 완전한 마크다운 파서는 필요 없다 — 위 네 가지 형태만 다룬다.

/** 화면의 섹션 이름 ← 문서에서 쓰일 법한 제목들. 공백을 지우고 비교한다. */
const SECTION_ALIASES: Record<string, string[]> = {
  기본정보: ['기본정보', '인적사항', '개인정보', '기본인적사항'],
  핵심역량: ['핵심역량', '핵심강점', '강점', '역량'],
  경력사항: ['경력사항', '경력', '경력기술서', '근무경력'],
  프로젝트: ['프로젝트', '주요프로젝트', '프로젝트경험'],
  기술스택: ['기술스택', '보유기술', '기술', '스킬', '사용기술'],
  학력: ['학력', '학력사항'],
  자격증: ['자격증', '자격사항', '자격면허', '면허'],
  수상: ['수상', '수상내역', '수상경력', '수상실적'],
  교육: ['교육', '교육사항', '교육이수', '교육훈련'],
  기타활동: ['기타활동', '기타', '대외활동', '활동', '기타사항'],
}

/** 소개문으로 받을 제목. 섹션 이름이 아니라 `intro` 로 들어간다. */
const INTRO_ALIASES = ['소개', '자기소개', '한줄소개', '요약', '프로필']

/** 기본정보 표/목록의 라벨 ← ResumeSections.basic 의 키. */
const BASIC_LABELS: Record<string, keyof NonNullable<ResumeSections['basic']>> = {
  이름: 'name',
  성명: 'name',
  직함: 'title',
  포지션: 'title',
  직무: 'title',
  이메일: 'email',
  메일: 'email',
  연락처: 'phone',
  전화: 'phone',
  휴대폰: 'phone',
  주소: 'address',
  거주지: 'address',
  링크: 'link',
  깃허브: 'link',
  github: 'link',
  포트폴리오: 'link',
  생년월일: 'birth',
  생일: 'birth',
}

const squash = (s: string) => s.replace(/\s+/g, '').toLowerCase()

/** `## 3. 경력사항` · `**경력사항**` → `경력사항` */
function headingKey(raw: string): string {
  return squash(
    raw
      .replace(/[*_`]/g, '')
      .replace(/^\s*(\d+|[IVX]+|[ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩ])+\s*[.)、]\s*/, '')
      .trim(),
  )
}

/** 섹션 제목 → 화면의 섹션 이름. 못 찾으면 null. */
function matchSection(heading: string): string | null {
  const k = headingKey(heading)
  if (!k) return null
  for (const [name, aliases] of Object.entries(SECTION_ALIASES)) {
    if (aliases.some((a) => k === a)) return name
  }
  // 완전 일치가 없으면 포함으로 한 번 더(`경력사항 (상세)` 같은 제목).
  for (const [name, aliases] of Object.entries(SECTION_ALIASES)) {
    if (aliases.some((a) => a.length >= 2 && k.includes(a))) return name
  }
  return null
}

/** 인라인 마크다운을 걷어낸다. 표시할 글자만 남긴다. */
function inline(s: string): string {
  return s
    .replace(/!?\[\[([^\]|]+)\|([^\]]+)\]\]/g, '$2') // [[경로|별칭]]
    .replace(/!?\[\[([^\]]+)\]\]/g, '$1') // [[경로]]
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1') // [글자](링크)
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/(^|[^*])\*([^*]+)\*/g, '$1$2')
    .replace(/`([^`]+)`/g, '$1')
    .trim()
}

/** `| a | b |` → ['a','b']. 표 줄이 아니면 null. */
function tableCells(line: string): string[] | null {
  const t = line.trim()
  if (!t.startsWith('|')) return null
  return t
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => inline(c))
}

const isSeparatorRow = (cells: string[]) => cells.every((c) => /^:?-{2,}:?$/.test(c.trim()))

/** 값이 없는 칸(빈칸·`-`) 은 버린다 — 평문으로 눕히면 그냥 노이즈다. */
const hasValue = (c: string) => c !== '' && c !== '-' && c !== '−'

// ── 짧게 끊기 ────────────────────────────────────────────
// 이력서는 긴 문장이 아니라 **짧은 항목**으로 읽힌다. 표 한 행을 통째로 이어붙이면
// 185자짜리 줄이 나온다(실측) — 머리줄 + 짧은 항목들로 쪼갠다.

/** 항목 한 줄의 목표 길이. 넘으면 쪼갤 자리를 찾는다. */
const LINE_LIMIT = 40
/** 표 행의 머리줄(기업명 · 기간 · 직급 …) 최대 길이. */
const HEAD_LIMIT = 60

/**
 * 괄호 **밖**의 쉼표·세미콜론·마침표에서만 쪼갠다.
 * `(Spring 백엔드, React 프런트)` 안의 쉼표는 목록이 아니라 부연이라 건드리면 짝이 깨진다.
 */
function splitTop(s: string): string[] {
  const out: string[] = []
  let depth = 0
  let buf = ''
  for (let i = 0; i < s.length; i++) {
    const c = s[i]
    if ('([{（'.includes(c)) depth++
    else if (')]}）'.includes(c)) depth = Math.max(0, depth - 1)
    // 문장 끝 마침표만 자른다 — `2023.02`·`C++.` 처럼 숫자 뒤나 공백이 없는 점은 아니다.
    const sentenceEnd =
      c === '.' && /[가-힣a-zA-Z]/.test(s[i - 1] ?? '') && /\s/.test(s[i + 1] ?? '')
    if (depth === 0 && (c === ',' || c === ';' || sentenceEnd)) {
      out.push(buf.trim())
      buf = ''
      continue
    }
    buf += c
  }
  out.push(buf.trim())
  return out.filter(Boolean)
}

/** 쪼갤 필요가 없는 짧은 조각인가. */
const isShort = (s: string) => s.length <= LINE_LIMIT && splitTop(s).length === 1

/**
 * 긴 조각 → 짧은 줄 여러 개.
 *
 *  · `머리 — 항목, 항목, 항목`      → 머리 / 항목 / 항목 / 항목
 *  · `문장 (항목, 항목, 항목)`      → 문장 / 항목 / 항목 / 항목
 *  · `항목, 항목`                   → 항목 / 항목
 *
 * 쪼갤 자리가 없으면(기술 나열 `A · B · C`) 그대로 둔다 — 문장이 아니라 목록이라 읽힌다.
 */
function shorten(raw: string): string[] {
  const t = raw.trim()
  if (t.length <= LINE_LIMIT) return t ? [t] : []

  // `머리 — 항목, 항목` / `머리: 항목, 항목`.
  // 항목이 하나뿐이어도(`교육과정 — 프로젝트명`) 줄이 이미 길므로 끊는 편이 읽기 좋다.
  const stem = t.match(/^(.{2,40}?)\s*[—–:]\s+(.+)$/)
  if (stem) return [stem[1].trim(), ...splitTop(stem[2])]

  // `문장 (항목, 항목, 항목)` — 항목이 3개 이상일 때만 괄호를 벗긴다
  // (`(CANoe·CAPL·DBC, 5인 팀)` 같은 부연까지 뜯지 않도록).
  const paren = t.match(/^(.+?)\s*[(（]([^()（）]{4,})[)）]$/)
  if (paren) {
    const items = splitTop(paren[2])
    if (items.length >= 3) return [paren[1].trim(), ...items]
  }

  const items = splitTop(t)
  return items.length >= 2 ? items : [t]
}

/** 표 한 행 → `• 머리줄` + `  - 항목` 들. */
function rowLines(cells: string[]): string[] {
  const head: string[] = []
  const rest: string[] = []
  for (const c of cells) {
    // 긴 칸이 한 번 나오면 그 뒤는 전부 항목으로 — 원문 순서를 지킨다.
    const fits = isShort(c) && [...head, c].join(' · ').length <= HEAD_LIMIT
    if (fits && rest.length === 0) head.push(c)
    else rest.push(c)
  }
  if (head.length === 0) head.push(rest.shift()!)
  return [`• ${head.join(' · ')}`, ...rest.flatMap(shorten).map((l) => `  - ${l}`)]
}

/**
 * 섹션 본문 → textarea 에 넣을 평문.
 *
 *  · 표      → 데이터 행마다 `• 셀 · 셀 · 셀` 한 줄 (헤더 행과 구분선은 버린다)
 *  · 목록    → `• 내용`
 *  · 콜아웃  → 버린다(`> [!info] 사용법` 은 문서 사용법이지 이력이 아니다)
 *  · 수평선  → 버린다
 */
function toPlain(lines: string[]): string {
  const out: string[] = []
  let headers: string[] = []
  let inTable = false

  for (const raw of lines) {
    const line = raw.trimEnd()
    const cells = tableCells(line)

    if (cells) {
      if (isSeparatorRow(cells)) {
        // 구분선 = 바로 앞 줄이 헤더였다는 뜻. 그 줄을 결과에서 빼고 라벨로만 쓴다.
        headers = out.length && !inTable ? (tableCells(out.pop()!) ?? []) : headers
        inTable = true
        continue
      }
      if (!inTable) {
        // 헤더 후보 — 구분선이 뒤따르면 위에서 회수한다.
        out.push(line)
        continue
      }
      // `#`·`번호` 열은 표에서만 의미가 있다(평문에서는 앞의 숫자가 거슬린다).
      const kept = cells.filter(
        (c, i) => hasValue(c) && !['#', '번호', 'no'].includes(squash(headers[i] ?? '')),
      )
      // 한 줄로 이어붙이던 것을 머리줄+항목으로 바꿨다(2026-08-02) — 185자 줄이 나왔다.
      // if (kept.length) out.push(`• ${kept.join(' · ')}`)
      if (kept.length) out.push(...rowLines(kept))
      continue
    }

    inTable = false
    headers = []
    const t = inline(line)
    if (!t) {
      out.push('')
      continue
    }
    if (/^>/.test(line.trim())) continue // 콜아웃·인용
    if (/^([-*_])\1{2,}$/.test(t.replace(/\s/g, ''))) continue // ---
    // 목록·문단도 길면 끊는다. 첫 줄은 원래 자리에, 뒤따르는 조각은 하위 항목으로.
    if (/^[-*+]\s+/.test(t)) {
      const [first, ...more] = shorten(t.replace(/^[-*+]\s+/, ''))
      out.push(`• ${first}`, ...more.map((l) => `  - ${l}`))
      continue
    }
    const [first, ...more] = shorten(t)
    out.push(first, ...more.map((l) => `  - ${l}`))
  }

  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim()
}

/**
 * 기술스택 전용 — 화면에서 **칩**으로 그린다(핵심역량과 같은 모양).
 * 칩 파서가 `구분: A · B · C` 를 보므로, 표(구분 | 기술)를 그 한 줄 꼴로 눕힌다.
 * 여기서는 `• 구분` / `  - 기술…` 로 쪼개지 않는다 — 쪼개면 칩의 묶음이 사라진다.
 */
function toSkillText(lines: string[]): string {
  const out: string[] = []
  let inTable = false
  for (const raw of lines) {
    const cells = tableCells(raw)
    if (cells) {
      if (isSeparatorRow(cells)) {
        if (!inTable) out.pop() // 바로 앞 줄은 헤더였다
        inTable = true
        continue
      }
      const kept = cells.filter(hasValue)
      if (!kept.length) continue
      out.push(inTable && kept.length >= 2 ? `${kept[0]}: ${kept.slice(1).join(' · ')}` : kept.join(' · '))
      continue
    }
    inTable = false
    if (/^>/.test(raw.trim())) continue
    const t = inline(raw).replace(/^[-*+]\s+/, '')
    if (!t || /^([-*_])\1{2,}$/.test(t.replace(/\s/g, ''))) continue
    out.push(t)
  }
  return out.join('\n').trim()
}

/**
 * 기술스택 본문 → 칩 묶음. `toSkillText` 가 만든 형식을 되읽는 짝이라 여기에 둔다.
 * `백엔드: Spring Boot · MyBatis` → 라벨 `백엔드` + 칩 2개.
 * 콜론이 없으면 줄 전체를 칩으로 쪼갠다(직접 쓴 `Java, Python` 같은 줄).
 */
export function skillGroups(text: string): { label: string; items: string[] }[] {
  return text
    .split('\n')
    .map((l) => l.trim().replace(/^[•\-*+]\s*/, ''))
    .filter(Boolean)
    .map((line) => {
      const m = line.match(/^([^:：]{1,14})[:：]\s*(.+)$/)
      return {
        label: m ? m[1].trim() : '',
        // 구분자는 ` · `(앞뒤 공백)와 쉼표뿐 — `C/C++`·`데이터·실시간` 처럼 붙은 가운뎃점은 이름의 일부다.
        items: (m ? m[2] : line)
          .split(/\s·\s|,/)
          .map((s) => s.trim())
          .filter(Boolean),
      }
    })
    .filter((g) => g.items.length > 0 || g.label)
}

/** 목록·표에서 `라벨: 값` 짝을 긁어 기본정보를 채운다. */
function readBasic(lines: string[]): NonNullable<ResumeSections['basic']> {
  const basic: NonNullable<ResumeSections['basic']> = {}
  for (const raw of lines) {
    const cells = tableCells(raw)
    let label = ''
    let value = ''
    if (cells && cells.length >= 2 && !isSeparatorRow(cells)) {
      label = cells[0]
      value = cells.slice(1).filter(hasValue).join(' ')
    } else {
      const m = inline(raw).match(/^[-*+•]?\s*([^:：]{1,10})\s*[:：]\s*(.+)$/)
      if (!m) continue
      label = m[1]
      value = m[2]
    }
    const key = BASIC_LABELS[squash(label)]
    if (key && value.trim()) basic[key] = value.trim()
  }
  return basic
}

/** 우리 내보내기 형식의 연락처 줄(`메일 · 전화 · 주소 · 링크 · 생일`)을 되읽는다. */
function readContactLine(line: string): NonNullable<ResumeSections['basic']> {
  const basic: NonNullable<ResumeSections['basic']> = {}
  for (const part of line.split('·').map((p) => p.trim())) {
    if (!part) continue
    if (part.includes('@')) basic.email ??= part
    else if (/^https?:\/\//.test(part)) basic.link ??= part
    else if (/^[\d\s()+-]{9,}$/.test(part)) basic.phone ??= part
    else if (/^\d{4}[.\-/]\d{1,2}[.\-/]\d{1,2}$/.test(part)) basic.birth ??= part
    else basic.address ??= part
  }
  return basic
}

/** 쉼표·가운뎃점·줄바꿈 어느 것으로 나뉘어 있어도 역량 목록으로 읽는다. */
const splitList = (s: string) =>
  s
    .split(/[,·\n]/)
    .map((x) => x.replace(/^[-*+•]\s*/, '').trim())
    .filter(Boolean)

export interface ResumeImport {
  sections: Partial<ResumeSections>
  /** 실제로 내용이 들어간 섹션 이름 — 사용자에게 "무엇이 채워졌는지" 알려준다. */
  filled: string[]
}

/**
 * 마크다운 1장 → 이력서 섹션.
 *
 * 문서에 없는 섹션은 **건드리지 않는다**(빈 문자열로 지우지 않는다).
 * 호출부에서 기존 초안 위에 얹기만 하면 된다.
 */
export function parseResumeMarkdown(raw: string): ResumeImport {
  const text = raw.normalize('NFC').replace(/\r\n/g, '\n')
  // YAML frontmatter 는 문서 메타지 이력이 아니다.
  const body = text.replace(/^---\n[\s\S]*?\n---\n?/, '')

  // 제목(`#`~`###`) 기준으로 자른다. 제목 앞부분은 머리말(제목·연락처 줄)로 따로 본다.
  const lines = body.split('\n')
  const head: string[] = []
  const blocks: { heading: string; lines: string[] }[] = []
  let cur: { heading: string; lines: string[] } | null = null
  for (const line of lines) {
    const h = line.match(/^(#{1,3})\s+(.*)$/)
    if (h) {
      cur = { heading: h[2], lines: [] }
      blocks.push(cur)
      continue
    }
    ;(cur ? cur.lines : head).push(line)
  }

  const sections: Partial<ResumeSections> = {}
  const text_: Record<string, string> = {}
  const filled: string[] = []
  let basic: NonNullable<ResumeSections['basic']> = {}

  // 머리말: 우리 내보내기(`# 이름` / 직함 / 연락처) 를 되읽는다.
  const firstH1 = blocks.find((b) => !matchSection(b.heading) && !INTRO_ALIASES.includes(headingKey(b.heading)))
  if (firstH1 && body.startsWith(`# ${firstH1.heading}`)) {
    const rest = firstH1.lines.map((l) => inline(l)).filter(Boolean)
    basic.name = inline(firstH1.heading)
    if (rest[0] && !rest[0].includes('·')) basic.title = rest[0]
    const contact = rest.find((l) => l.includes('·') || l.includes('@'))
    if (contact) basic = { ...readContactLine(contact), ...basic }
  }

  for (const b of blocks) {
    const key = headingKey(b.heading)
    if (INTRO_ALIASES.includes(key)) {
      const v = toPlain(b.lines)
      if (v) {
        sections.intro = v
        filled.push('소개문')
      }
      continue
    }

    const name = matchSection(b.heading)
    if (!name) continue

    if (name === '기본정보') {
      const found = readBasic(b.lines)
      if (Object.keys(found).length) {
        basic = { ...basic, ...found }
        filled.push('기본정보')
      }
      continue
    }
    if (name === '핵심역량') {
      const items = splitList(toPlain(b.lines).replace(/^•\s*/gm, ''))
      if (items.length) {
        sections.core = items
        filled.push('핵심역량')
      }
      continue
    }

    const v = name === '기술스택' ? toSkillText(b.lines) : toPlain(b.lines)
    if (v) {
      // 같은 섹션 제목이 두 번 나오면 이어 붙인다(`## 프로젝트` / `### 프로젝트 상세`).
      text_[name] = text_[name] ? `${text_[name]}\n\n${v}` : v
      if (!filled.includes(name)) filled.push(name)
    }
  }

  if (Object.keys(basic).length) {
    sections.basic = basic
    // 머리말(`# 이름` + 연락처 줄)에서만 나온 경우도 "채운 섹션"에 넣는다.
    if (!filled.includes('기본정보')) filled.unshift('기본정보')
  }
  if (Object.keys(text_).length) sections.text = text_
  return { sections, filled }
}

/** 가져온 내용을 현재 초안 위에 얹는다. 문서에 있던 섹션은 자동으로 켠다. */
export function mergeResumeImport(
  base: ResumeSections,
  imported: Partial<ResumeSections>,
): ResumeSections {
  const next: ResumeSections = {
    ...base,
    basic: imported.basic ? { ...base.basic, ...imported.basic } : base.basic,
    intro: imported.intro ?? base.intro,
    core: imported.core ?? base.core,
    text: { ...base.text, ...imported.text },
  }
  const on = { ...base.enabled }
  if (imported.basic) on['기본정보'] = true
  if (imported.core?.length) on['핵심역량'] = true
  for (const name of Object.keys(imported.text ?? {})) on[name] = true
  next.enabled = on
  return next
}
