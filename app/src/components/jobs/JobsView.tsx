import { useMemo, useState, type ReactNode } from 'react'
import { Icon } from '@/lib/icons'
import { Section } from '@/components/ui/Section'
import { useCreateJob, useDeleteJob, useJobs, useSeedJobs } from '@/hooks/useJobs'
import { useAutoCollect } from '@/hooks/useAutoCollect'
import { friendlyError } from '@/lib/friendlyError'
// 직무 열·필터를 NCS 로 바꿔(2026-07-29 요청) 전형단계 토큰을 쓰지 않게 됐다.
// import 를 남기면 noUnusedLocals 로 빌드가 깨지므로 주석 처리한다(lib/jobRoles.ts 는 그대로 있다).
// import { roleTokens } from '@/lib/jobRoles'
import { BANDS, bandOf, scoreJob, type ScoreBand } from '@/lib/matchScore'
import { useCards } from '@/hooks/useCards'
import { useHashParam } from '@/lib/useHashNav'
import { JobDetail } from '@/components/jobs/JobDetail'
import { JobDetailCapture } from '@/components/jobs/JobDetailCapture'
import { JobCaptureAdd } from '@/components/jobs/JobCaptureAdd'
import type { Job } from '@/types/domain'

/** 캡처로 추가한 공고인가 — 상세 화면이 ALIO(detail.do) 필드를 기대하므로 갈라야 한다. */
const isCapture = (j: Job): boolean =>
  (j.detail as { kind?: unknown } | null)?.kind === 'capture'

// 마감일 · 기업 · 공고 · 요구스킬 · 직무(NCS) · 원문링크 · 삭제 (2026-07-29 개편).
//
// '스킬' 한 열에 NCS 직무분류명이 섞여 나오던 것을 두 열로 갈랐다(2026-07-29 요청).
// 원인: ALIO 어댑터가 `requirements.keywords = NCS직무분류명(ncsCdNmLst) ∪ 전형단계 직무토큰`
// 으로 합쳐 넣고 `skills` 는 빈 배열로 둔다(supabase/functions/collect-jobs/adapters.ts).
//   · 요구스킬  = requirements.skills          ('공고 추가' 폼·캡처로 넣은 공고에 값이 있다)
//   · 직무(NCS) = keywords ∩ NCS 대분류 사전   (전형단계 토큰은 제외 — 2026-07-29 요청)
// 전형단계 토큰(`KDN전공`·`의령2`·`원전발전` …)은 어느 열에도 넣지 않는다: 스킬이 아니고
// NCS 분류도 아니다. 되살릴 땐 아래 `nonNcsTags` 주석을 참고.
// 위치·출처·수집일은 **상세 화면으로 옮겼다** — 좁은 칼럼 5개가 폭을 나눠 먹는 바람에
// 정작 중요한 공고명·기업명이 한 줄에서 잘려 읽히지 않았다(공공기관 공고명은 길다).
//
// 마감일을 맨 앞에 둔 것은 초기 정렬이 **마감 임박순**이어서다 — 정렬 기준이 첫 열에 보여야
// 목록이 왜 이 순서인지 설명이 된다. 스킬은 공고명 아래 태그였는데 별도 열로 뺐다.
// 이전(6열): 'grid-cols-[62px_minmax(96px,1.05fr)_minmax(190px,2.5fr)_minmax(120px,1.5fr)_24px_24px]'
const GRID_COLS =
  'grid-cols-[62px_minmax(92px,1fr)_minmax(180px,2.3fr)_minmax(104px,1.15fr)_minmax(104px,1.25fr)_24px_24px]'

// NCS 대분류 이름. ALIO `ncsCdNmLst` 가 이 이름으로 오는데 구분자가 가운뎃점이 아니라
// 마침표다('경영.회계.사무'). 표기가 흔들려도 걸러지게 구분자·공백을 지우고 비교한다.
const NCS_MAJORS = [
  '사업관리', '경영.회계.사무', '금융.보험', '교육.자연.사회과학',
  '법률.경찰.소방.교도.국방', '보건.의료', '사회복지.종교', '문화.예술.디자인.방송',
  '운전.운송', '영업판매', '경비.청소', '이용.숙박.여행.오락.스포츠', '음식서비스',
  '건설', '기계', '재료', '화학', '화학.바이오', '섬유.의복', '전기.전자', '정보통신',
  '식품가공', '인쇄.목재.가구.공예', '환경.에너지.안전', '농림어업', '연구',
]
const normNcs = (s: string) => s.replace(/[.·‧∙\s]/g, '')
/** 구분자를 지운 이름 → 사전의 표준 표기. (Set 은 Map 으로 대체했다 — 표기 통일이 필요해서) */
const NCS_CANON = new Map(NCS_MAJORS.map((n) => [normNcs(n), n]))

/**
 * 직무(NCS) 열·필터 값 — keywords 중 NCS 대분류만.
 * 사전 표기로 되돌려 담는 이유: 전형단계 토큰에 점 없는 표기('전기전자')가 섞여 있어
 * 그대로 두면 필터 목록에 `전기.전자`와 `전기전자`가 따로 잡힌다(실측 2026-07-29).
 */
function ncsTags(j: Job): string[] {
  const out = new Set<string>()
  for (const k of j.requirements?.keywords ?? []) {
    const canon = NCS_CANON.get(normNcs(k))
    if (canon) out.add(canon)
  }
  return [...out]
}
/**
 * 요구스킬 열 — `requirements.skills` 만 본다.
 * 예전에는 skills 가 비면 keywords 로 대체했는데, 그 바람에 ALIO 공고의 NCS 분류명이
 * '스킬'로 표시됐다(이번 요청의 발단). ALIO 는 skills 를 주지 않으므로 '-' 가 정상이다.
 */
function skillTags(j: Job): string[] {
  return j.requirements?.skills ?? []
}
/* 전형단계에서 뽑은 토큰(= keywords − NCS). 어느 열에도 안 넣기로 했다(2026-07-29 요청).
   되살릴 때: const nonNcsTags = (j: Job) =>
     (j.requirements?.keywords ?? []).filter((k) => !NCS_SET.has(normNcs(k))) */

const PAGE_SIZE = 10

const COMPANY_PALETTE = ['#3a4aa0', '#03693a', '#8a6d1f', '#2a5fb0', '#1f8a86', '#a5443a', '#5a4a8a']
function companyBg(name: string): string {
  const sum = [...name].reduce((a, c) => a + c.charCodeAt(0), 0)
  return COMPANY_PALETTE[sum % COMPANY_PALETTE.length]
}
/** MM.DD HH:mm — 마지막 수집 시각 표시용. */
function fmtDateTime(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${p(d.getMonth() + 1)}.${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}
/** 남은 ms → "12시간 후" / "34분 후" / "곧". */
function fmtDueIn(ms: number): string {
  if (ms <= 0) return '곧'
  const min = Math.round(ms / 60000)
  if (min < 60) return `${min}분 후`
  return `${Math.round(min / 60)}시간 후`
}

/** 마감까지 남은 일수. 마감일이 없으면(상시채용) null. */
function daysLeft(deadline: string | null): number | null {
  if (!deadline) return null
  return Math.ceil((new Date(deadline).getTime() - Date.now()) / 86400000)
}
function deadlineLabel(deadline: string | null): string {
  const d = daysLeft(deadline)
  if (d === null) return '상시'
  return d >= 0 ? `D-${d}` : '마감'
}
function deadlineColor(deadline: string | null): string {
  const d = daysLeft(deadline)
  if (d === null) return '#8a877d'
  if (d < 0) return '#a8a599'
  return d <= 7 ? '#b0553f' : '#3a3830'
}

type DeadlineBucket = 'soon' | 'open' | 'closed' | 'always'
function deadlineBucket(deadline: string | null): DeadlineBucket {
  const d = daysLeft(deadline)
  if (d === null) return 'always'
  if (d < 0) return 'closed'
  return d <= 7 ? 'soon' : 'open'
}
const DEADLINE_OPTS: { key: DeadlineBucket; label: string }[] = [
  { key: 'soon', label: '마감 임박 (D-7)' },
  { key: 'open', label: '진행 중' },
  { key: 'closed', label: '마감' },
  { key: 'always', label: '상시' },
]

// 시·도 정규화. location_text 가 '부산 해운대구 …' / '부산광역시 …' 어느 쪽으로
// 와도(시드 vs ALIO 실데이터) 같은 지역으로 묶이게 접두사 별칭을 둔다.
const SIDO: [string, string[]][] = [
  ['서울', ['서울']], ['부산', ['부산']], ['대구', ['대구']], ['인천', ['인천']],
  ['광주', ['광주']], ['대전', ['대전']], ['울산', ['울산']], ['세종', ['세종']],
  ['경기', ['경기']], ['강원', ['강원']], ['제주', ['제주']],
  ['충북', ['충북', '충청북']], ['충남', ['충남', '충청남']],
  ['전북', ['전북', '전라북']], ['전남', ['전남', '전라남']],
  ['경북', ['경북', '경상북']], ['경남', ['경남', '경상남']],
]
function regionOf(loc: string | null): string {
  const t = (loc ?? '').trim()
  if (!t) return '미지정'
  for (const [name, prefixes] of SIDO) {
    if (prefixes.some((p) => t.startsWith(p))) return name
  }
  return '기타'
}
/** 1 … c-1 c c+1 … N 형태의 페이지 버튼 목록. */
function pageWindow(cur: number, total: number): (number | '…')[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1)
  const out: (number | '…')[] = [1]
  const s = Math.max(2, cur - 1)
  const e = Math.min(total - 1, cur + 1)
  if (s > 2) out.push('…')
  for (let i = s; i <= e; i++) out.push(i)
  if (e < total - 1) out.push('…')
  out.push(total)
  return out
}

// ── 다중 정렬 ─────────────────────────────────────────────
// 헤더를 누르면 오름 → 내림 → 해제로 돌고, 누른 순서가 곧 우선순위다.
// (기업명 먼저 + 그 안에서 마감 임박순 같은 조합이 실제로 필요하다)
// 'role' 은 뺐다(2026-07-29) — 직무 열을 목록에서 제거해 정렬할 대상이 없다.
type SortCol = 'deadline' | 'company' | 'title'
interface SortRule {
  col: SortCol
  dir: 'asc' | 'desc'
}

/** 정렬 비교값. 마감일 없는(상시) 공고는 오름차순에서 항상 뒤로 가게 '9999'. */
function sortValue(j: Job, col: SortCol): string {
  switch (col) {
    case 'title':
      return j.title ?? ''
    case 'company':
      return j.company ?? ''
    case 'deadline':
      return j.deadline ?? '9999-99-99'
  }
}

function compareBy(rules: SortRule[]): (a: Job, b: Job) => number {
  return (a, b) => {
    for (const { col, dir } of rules) {
      // 빈 값은 방향과 무관하게 뒤로 — 오름차순에서만 앞에 몰리면 목록이 쓸모없어진다.
      const va = sortValue(a, col)
      const vb = sortValue(b, col)
      if (!va !== !vb) return va ? -1 : 1
      const c = va.localeCompare(vb, 'ko', { numeric: true })
      if (c !== 0) return dir === 'asc' ? c : -c
    }
    // 동률이면 최근 수집 순(기존 기본 정렬을 최후 타이브레이커로 유지).
    return b.collected_at.localeCompare(a.collected_at)
  }
}

const SORT_LABEL: Record<SortCol, string> = {
  deadline: '마감일',
  company: '기업',
  title: '공고',
}

/** 필터바 셀렉트 — 원본 목업의 "버튼 + 아래 화살표" 크롬을 유지한다. */
function FilterSelect({
  value,
  onChange,
  allLabel,
  allValue = '',
  children,
  minW = 0,
}: {
  value: string
  onChange: (v: string) => void
  allLabel: string
  /** "전체" 항목이 가질 값. 정렬처럼 기본값이 ''가 아닌 경우에 지정. */
  allValue?: string
  children: ReactNode
  minW?: number
}) {
  return (
    <div className="relative">
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        style={minW ? { minWidth: minW } : undefined}
        className="appearance-none h-10 pl-[14px] pr-9 border border-[#e0dccf] rounded-[10px] bg-white text-[12.5px] font-semibold text-[#5a5647] cursor-pointer outline-none hover:bg-[#f3f1ea] focus:border-brand"
      >
        <option value={allValue}>{allLabel}</option>
        {children}
      </select>
      <span className="pointer-events-none absolute right-[11px] top-1/2 -translate-y-1/2 text-[#a8a599] flex">
        <Icon name="chevDown" />
      </span>
    </div>
  )
}

/** 목록의 태그 셀(요구스킬 · 직무(NCS)). 3개까지 보이고 나머지는 +n(툴팁에 전체). */
function TagCell({ tags }: { tags: string[] }) {
  const shown = tags.slice(0, 3)
  const restN = tags.length - shown.length
  if (!shown.length) return <span className="min-w-0 text-[11px] text-[#c4c1b5]">-</span>
  return (
    <div className="min-w-0 flex flex-wrap gap-[4px]">
      {shown.map((tg) => (
        <span
          key={tg}
          className="text-[10px] font-semibold text-muted bg-[#f3f1ea] px-[7px] py-[2px] rounded-[5px]"
        >
          {tg}
        </span>
      ))}
      {restN > 0 && (
        <span className="text-[10px] font-semibold text-[#a8a599] py-[2px]" title={tags.join(', ')}>
          +{restN}
        </span>
      )}
    </div>
  )
}

const EMPTY_JOB = {
  title: '',
  company: '',
  location: '',
  deadline: '',
  origin_url: '',
  skills: '',
  source: 'manual',
}

/** 공고 탐색 (jobs) 중앙 뷰. 목록·필터·정렬은 rd_jobs 실데이터. 지도는 우측 패널로 옮겼다. */
export function JobsView() {
  const { data: jobs, isLoading } = useJobs()
  const createJob = useCreateJob()
  const deleteJob = useDeleteJob()
  const seedJobsM = useSeedJobs()
  const auto = useAutoCollect()
  const { data: cards } = useCards()
  const opError = friendlyError(
    seedJobsM.error ?? createJob.error ?? deleteJob.error,
  )

  const [adding, setAdding] = useState(false)
  const [capturing, setCapturing] = useState(false)
  const [form, setForm] = useState(EMPTY_JOB)

  // 필터·정렬·페이지 (전부 rd_jobs 실데이터 기준으로 계산)
  const [fCompany, setFCompany] = useState('')
  const [fRegion, setFRegion] = useState('')
  const [fSource, setFSource] = useState('')
  const [fDeadline, setFDeadline] = useState('')
  const [fRole, setFRole] = useState('')
  // 초기 정렬 = 마감 임박순(2026-07-29 요청). 마감일 없는(상시) 공고는 sortValue 가
  // '9999-99-99' 를 돌려주므로 오름차순에서 자연히 뒤로 간다.
  const [sorts, setSorts] = useState<SortRule[]>([{ col: 'deadline', dir: 'asc' }])
  const [page, setPage] = useState(1)

  // 목록 ↔ 상세는 해시 쿼리(`#/jobs?job=<id>`)로 오간다 → 뒤로가기가 목록으로 돌아온다.
  const [detailId, setDetailId] = useHashParam('job')

  /** 헤더 클릭: 없음 → 오름 → 내림 → 해제. 누른 순서가 우선순위가 된다. */
  const toggleSort = (col: SortCol) => {
    setSorts((prev) => {
      const i = prev.findIndex((s) => s.col === col)
      if (i < 0) return [...prev, { col, dir: 'asc' }]
      if (prev[i].dir === 'asc') {
        const next = [...prev]
        next[i] = { col, dir: 'desc' }
        return next
      }
      return prev.filter((s) => s.col !== col)
    })
    setPage(1)
  }

  const rows = useMemo(() => jobs ?? [], [jobs])

  // 셀렉트 옵션은 실제 존재하는 값 + 건수로만 만든다(빈 옵션 방지).
  const options = useMemo(() => {
    const tally = (pick: (j: Job) => string) => {
      const m = new Map<string, number>()
      for (const j of rows) {
        const k = pick(j)
        if (k) m.set(k, (m.get(k) ?? 0) + 1)
      }
      return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0], 'ko'))
    }
    // 직무(NCS)는 공고 1건이 여러 개를 가질 수 있어 별도로 센다.
    // 이전에는 roleTokens(j.job_titles)(= 전형단계 제목에서 뽑은 직무)로 셌는데,
    // 목록의 직무 열을 NCS 로 바꿨으므로 필터도 NCS 로 맞춘다(2026-07-29 요청).
    const roleTally = new Map<string, number>()
    for (const j of rows) {
      for (const r of ncsTags(j)) {
        roleTally.set(r, (roleTally.get(r) ?? 0) + 1)
      }
    }
    return {
      companies: tally((j) => j.company ?? ''),
      regions: tally((j) => regionOf(j.location_text)),
      sources: tally((j) => j.source ?? ''),
      deadlines: tally((j) => deadlineBucket(j.deadline)),
      // 많이 걸린 직무부터 — 공공기관 공고는 직무 종류가 길게 늘어진다.
      roles: [...roleTally.entries()].sort(
        (a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ko'),
      ),
    }
  }, [rows])

  const filtered = useMemo(() => {
    const out = rows.filter(
      (j) =>
        (!fCompany || j.company === fCompany) &&
        (!fRegion || regionOf(j.location_text) === fRegion) &&
        (!fSource || j.source === fSource) &&
        (!fDeadline || deadlineBucket(j.deadline) === fDeadline) &&
        // fRole = 직무(NCS) 필터. 이전: roleTokens(j.job_titles).includes(fRole)
        (!fRole || ncsTags(j).includes(fRole)),
    )
    // 정렬 규칙이 없으면 기존 기본값(최근 수집순)을 쓴다.
    return [...out].sort(
      sorts.length
        ? compareBy(sorts)
        : (a, b) => b.collected_at.localeCompare(a.collected_at),
    )
  }, [rows, fCompany, fRegion, fSource, fDeadline, fRole, sorts])

  // ── 하단 3종에 쓰는 실계산 (승인 카드 ∩ 공고 요구용어) ──
  const approvedCards = useMemo(
    () => (cards ?? []).filter((c) => c.status === 'approved'),
    [cards],
  )
  const scored = useMemo(
    () => filtered.map((job) => ({ job, s: scoreJob(job, approvedCards) })),
    [filtered, approvedCards],
  )
  const topMatches = useMemo(
    () =>
      scored
        .filter((x) => x.s.score !== null && x.s.score > 0)
        .sort((a, b) => (b.s.score ?? 0) - (a.s.score ?? 0))
        .slice(0, 6),
    [scored],
  )
  const bandCounts = useMemo(() => {
    const c: Record<ScoreBand, number> = { high: 0, mid: 0, low: 0, none: 0 }
    for (const x of scored) c[bandOf(x.s.score)]++
    return c
  }, [scored])
  const distDonut = useMemo(() => {
    const total = scored.length
    if (!total) return '#eeece4'
    let acc = 0
    const stops = BANDS.map((b) => {
      const pct = (bandCounts[b.key] / total) * 100
      const seg = `${b.color} ${acc}% ${acc + pct}%`
      acc += pct
      return seg
    })
    return `conic-gradient(${stops.join(',')})`
  }, [scored, bandCounts])

  /* 기업별 공고 레이아웃을 제거해(2026-07-29 요청) 쓰는 곳이 없어졌다 — noUnusedLocals 때문에
     주석 처리한다. 화면 JSX 원본도 아래쪽에 주석으로 남겨 뒀다.
  /** 기업별 공고 수 + 평균 커버리지. 별점·재무평가는 근거가 없어 만들지 않는다. *
  const companyRows = useMemo(() => {
    const m = new Map<string, { count: number; sum: number; n: number }>()
    for (const { job, s } of scored) {
      const name = job.company?.trim()
      if (!name) continue
      const cur = m.get(name) ?? { count: 0, sum: 0, n: 0 }
      cur.count++
      if (s.score !== null) {
        cur.sum += s.score
        cur.n++
      }
      m.set(name, cur)
    }
    return [...m.entries()]
      .map(([name, v]) => ({ name, count: v.count, avg: v.n ? v.sum / v.n : null }))
      .sort((a, b) => (b.avg ?? -1) - (a.avg ?? -1) || b.count - a.count)
  }, [scored])
  */

  const activeFilters = [fCompany, fRegion, fSource, fDeadline, fRole].filter(Boolean).length
  const resetFilters = () => {
    setFCompany('')
    setFRegion('')
    setFSource('')
    setFDeadline('')
    setFRole('')
    setPage(1)
  }
  // 필터/삭제로 목록이 줄면 현재 페이지가 범위를 벗어날 수 있어 매 렌더 클램프.
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const curPage = Math.min(page, totalPages)
  const pageRows = filtered.slice((curPage - 1) * PAGE_SIZE, curPage * PAGE_SIZE)
  const rangeFrom = filtered.length === 0 ? 0 : (curPage - 1) * PAGE_SIZE + 1
  const rangeTo = (curPage - 1) * PAGE_SIZE + pageRows.length

  const submitJob = () => {
    if (!form.title.trim()) return
    createJob.mutate(
      {
        source: form.source.trim() || 'manual',
        title: form.title.trim(),
        company: form.company.trim() || null,
        location_text: form.location.trim() || null,
        requirements: {
          skills: form.skills
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
        },
        origin_url: form.origin_url.trim() || 'https://example.com',
        deadline: form.deadline.trim() || null,
      },
      { onSuccess: () => { setForm(EMPTY_JOB); setAdding(false) } },
    )
  }
  const jInput =
    'h-9 border border-[#e0dccf] rounded-lg bg-white px-3 text-[13px] text-ink outline-none focus:border-brand'

  // 상세 화면(해시 `#/jobs?job=<id>`). 목록을 대체해 전체 폭을 쓴다.
  const detailJob = detailId ? rows.find((j) => j.id === detailId) : null
  if (detailId) {
    if (detailJob)
      return isCapture(detailJob) ? (
        <JobDetailCapture job={detailJob} onBack={() => setDetailId(null)} />
      ) : (
        <JobDetail job={detailJob} onBack={() => setDetailId(null)} />
      )
    // 아직 목록을 못 받았으면 로딩, 다 받았는데 없으면 삭제된 공고다.
    return (
      <div className="px-[30px] py-[60px] text-center text-[13px] text-faint">
        {isLoading ? (
          '불러오는 중...'
        ) : (
          <>
            공고를 찾을 수 없습니다(삭제되었을 수 있어요).{' '}
            <button
              onClick={() => setDetailId(null)}
              className="underline text-brand font-semibold cursor-pointer bg-transparent border-none p-0"
            >
              공고 목록으로
            </button>
          </>
        )}
      </div>
    )
  }

  return (
    <div className="px-[30px] pt-[6px] pb-[34px]">
      {/* hero */}
      <div className="flex items-start justify-between gap-6 px-1 pt-[22px] pb-[18px]">
        <div>
          <h1 className="m-0 text-[32px] font-extrabold tracking-[-1px] text-heading">
            공고 탐색
          </h1>
          <p className="mt-[11px] text-[15px] text-muted">
            원하는 공고를 탐색하고, 나에게 맞는 기회를 찾아보세요.
          </p>
        </div>
        {/* 2026-08-03: '저장된 검색'·'맞춤 추천' 버튼 제거(요청).
            둘 다 onClick 이 없는 목업 잔재였다 — 눌러도 아무 일이 없었다.
            맞춤 추천 목록 자체는 아래 '맞춤 추천 공고' 섹션에 그대로 있다.
        <div className="flex gap-[10px]">
          <button className="flex items-center gap-[7px] h-10 px-4 border border-[#e0dccf] rounded-[10px] bg-white text-[13px] font-semibold text-[#4a483f] cursor-pointer hover:bg-[#f3f1ea]">
            <Icon name="bookmark" />
            저장된 검색
          </button>
          <button className="flex items-center gap-[7px] h-10 px-4 border border-[#cdd7c4] rounded-[10px] bg-[#eef2e8] text-[13px] font-bold text-brand cursor-pointer hover:bg-[#e3ecdb]">
            <Icon name="wand" />
            맞춤 추천
          </button>
        </div> */}
      </div>

      {/* 자동수집 상태 — 연동 서비스에서 저장한 조건으로 주기마다 수집 */}
      <div className="flex items-center gap-[10px] px-1 pb-[14px] text-[12px]">
        <span
          className="w-[7px] h-[7px] rounded-full flex-none"
          style={{ background: auto.hours > 0 ? '#5a8a5f' : '#cbccc2' }}
        />
        <span className="text-[#8a877d]">
          {auto.lastAt
            ? `마지막 수집 ${fmtDateTime(auto.lastAt)}`
            : '아직 수집한 적 없음'}
        </span>
        <span className="text-[#cbccc2]">·</span>
        <span className="text-[#8a877d]">
          {auto.hours > 0
            ? `자동수집 ${auto.hours}시간마다${
                auto.dueInMs !== null ? ` · 다음 ${fmtDueIn(auto.dueInMs)}` : ''
              }`
            : '자동수집 꺼짐'}
        </span>
        {auto.lastResult && (
          <span className="text-brand font-semibold">
            수집 {auto.lastResult.collected}건 (중복 {auto.lastResult.deduped})
          </span>
        )}
        {auto.error && (
          <span className="text-[#b0553f] truncate max-w-[420px]" title={auto.error}>
            {auto.error}
          </span>
        )}
        <button
          onClick={auto.collectNow}
          disabled={auto.running}
          className="flex items-center gap-[5px] h-7 px-[10px] rounded-lg border border-[#e0dccf] bg-white text-[11.5px] font-semibold text-[#5a5647] cursor-pointer hover:bg-[#f3f1ea] disabled:opacity-60"
        >
          <Icon name="refresh" size={13} />
          {auto.running ? '수집 중...' : '지금 수집'}
        </button>
      </div>

      {/* filter bar — rd_jobs 실데이터에서 옵션·건수 계산 */}
      <div className="flex items-center gap-[10px] mb-[18px] flex-wrap">
        <FilterSelect
          value={fCompany}
          onChange={(v) => { setFCompany(v); setPage(1) }}
          allLabel="기업 전체"
        >
          {options.companies.map(([name, n]) => (
            <option key={name} value={name}>{`${name} (${n})`}</option>
          ))}
        </FilterSelect>
        <FilterSelect
          value={fRegion}
          onChange={(v) => { setFRegion(v); setPage(1) }}
          allLabel="지역 전체"
        >
          {options.regions.map(([name, n]) => (
            <option key={name} value={name}>{`${name} (${n})`}</option>
          ))}
        </FilterSelect>
        <FilterSelect
          value={fSource}
          onChange={(v) => { setFSource(v); setPage(1) }}
          allLabel="출처 전체"
        >
          {options.sources.map(([name, n]) => (
            <option key={name} value={name}>{`${name} (${n})`}</option>
          ))}
        </FilterSelect>
        <FilterSelect
          value={fRole}
          onChange={(v) => { setFRole(v); setPage(1) }}
          allLabel="직무(NCS) 전체"
        >
          {options.roles.map(([name, n]) => (
            <option key={name} value={name}>{`${name} (${n})`}</option>
          ))}
        </FilterSelect>
        <FilterSelect
          value={fDeadline}
          onChange={(v) => { setFDeadline(v); setPage(1) }}
          allLabel="마감 전체"
        >
          {DEADLINE_OPTS.filter((o) =>
            options.deadlines.some(([k]) => k === o.key),
          ).map((o) => (
            <option key={o.key} value={o.key}>
              {`${o.label} (${options.deadlines.find(([k]) => k === o.key)?.[1] ?? 0})`}
            </option>
          ))}
        </FilterSelect>
        <button
          onClick={resetFilters}
          disabled={activeFilters === 0}
          className="flex items-center gap-[7px] h-10 px-[14px] border border-[#e0dccf] rounded-[10px] bg-white text-[12.5px] font-semibold text-[#5a5647] cursor-pointer hover:bg-[#f3f1ea] disabled:opacity-45 disabled:cursor-default"
        >
          <Icon name="funnel" />
          필터 해제
          {activeFilters > 0 && (
            <span className="min-w-[17px] h-[17px] px-1 rounded-full bg-brand text-white text-[10px] font-bold grid place-items-center">
              {activeFilters}
            </span>
          )}
        </button>
        <div className="flex-1" />
        {sorts.length > 0 && (
          <div className="flex items-center gap-[6px]">
            <span className="text-[12.5px] text-[#8a877d]">정렬</span>
            {sorts.map((s, i) => (
              <span
                key={s.col}
                onClick={() => toggleSort(s.col)}
                title="눌러서 방향 변경 / 해제"
                className="flex items-center gap-[4px] h-[26px] px-[9px] rounded-[13px] bg-[#eef2e8] border border-[#d7e0cd] text-[11px] font-semibold text-brand cursor-pointer"
              >
                <span className="text-[9px] text-[#7c9b7f]">{i + 1}</span>
                {SORT_LABEL[s.col]}
                {s.dir === 'asc' ? '↑' : '↓'}
              </span>
            ))}
            <button
              onClick={() => setSorts([])}
              className="h-[26px] px-[9px] rounded-[13px] border border-[#e0dccf] bg-white text-[11px] font-semibold text-[#8a877d] cursor-pointer hover:bg-[#f3f1ea]"
            >
              정렬 해제
            </button>
          </div>
        )}
      </div>

      {/* 목록 전체 폭 — 지도는 우측 패널(JobsAside)로 옮겼다 */}
      <div className="grid grid-cols-1 gap-5 items-start">
        {(
        <Section className="min-w-0 pt-[18px] px-[18px] pb-[14px]">
          {/* 공고 추가 */}
          <div className="flex items-center gap-2 pb-3 border-b border-[#f0eee6]">
            <span className="text-[12.5px] font-bold text-[#5a5647]">
              공고 목록
            </span>
            <span className="text-[11.5px] text-[#a8a599]">
              {activeFilters > 0
                ? `${filtered.length}건 / 전체 ${rows.length}건`
                : `${rows.length}건`}
            </span>
            <div className="flex-1" />
            <button
              onClick={() => seedJobsM.mutate()}
              disabled={seedJobsM.isPending}
              className="flex items-center gap-[5px] h-8 px-3 rounded-lg border border-[#e0dccf] bg-white text-[12px] font-semibold text-[#5a5647] cursor-pointer hover:bg-[#f3f1ea] disabled:opacity-60"
            >
              <Icon name="wand" size={14} />
              {seedJobsM.isPending ? '채우는 중...' : '데모 공고 채우기'}
            </button>
            {/* 민간 공고(사람인 등)는 공식 API 가 없고 자격요건이 이미지라 캡처로 넣는다 */}
            <button
              onClick={() => setCapturing((v) => !v)}
              className="flex items-center gap-[5px] h-8 px-3 rounded-lg border border-[#e0dccf] bg-white text-[12px] font-semibold text-[#5a5647] cursor-pointer hover:bg-[#f3f1ea]"
            >
              <Icon name="scan" size={14} />
              캡처로 추가
            </button>
            <button
              onClick={() => setAdding((v) => !v)}
              className="flex items-center gap-[5px] h-8 px-3 rounded-lg border border-[#e0dccf] bg-white text-[12px] font-semibold text-[#5a5647] cursor-pointer hover:bg-[#f3f1ea]"
            >
              <Icon name="plus" size={14} />
              공고 추가
            </button>
          </div>
          {capturing && <JobCaptureAdd onClose={() => setCapturing(false)} />}
          {adding && (
            <div className="mt-2 border border-[#e0dccf] rounded-[11px] p-4 bg-[#faf9f4] grid grid-cols-2 gap-[10px]">
              <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="공고/포지션 (필수)" className={`${jInput} col-span-2`} />
              <input value={form.company} onChange={(e) => setForm({ ...form, company: e.target.value })} placeholder="기업" className={jInput} />
              <input value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} placeholder="위치 (예: 부산 해운대구)" className={jInput} />
              <input type="date" value={form.deadline} onChange={(e) => setForm({ ...form, deadline: e.target.value })} placeholder="마감일" className={jInput} />
              <input value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })} placeholder="출처 (예: work24)" className={jInput} />
              <input value={form.origin_url} onChange={(e) => setForm({ ...form, origin_url: e.target.value })} placeholder="원문 링크(URL)" className={`${jInput} col-span-2`} />
              <input value={form.skills} onChange={(e) => setForm({ ...form, skills: e.target.value })} placeholder="기술 태그 (쉼표로 구분)" className={`${jInput} col-span-2`} />
              <div className="col-span-2 flex gap-2 justify-end">
                <button onClick={() => { setForm(EMPTY_JOB); setAdding(false) }} className="h-8 px-3 rounded-lg border border-[#e6e2d6] bg-white text-[12.5px] font-semibold text-[#5a5647] cursor-pointer hover:bg-[#f3f1ea]">취소</button>
                <button onClick={submitJob} disabled={createJob.isPending} className="h-8 px-3 rounded-lg bg-brand text-white text-[12.5px] font-semibold cursor-pointer hover:bg-brand-dark disabled:opacity-60">{createJob.isPending ? '추가 중...' : '공고 추가'}</button>
              </div>
            </div>
          )}

          {/* 뮤테이션 에러(시드/추가/삭제) 노출 */}
          {opError && (
            <div className="mt-2 px-3 py-2 rounded-lg border border-[#e6c4bc] bg-[#fbf0ec] text-[12px] text-[#b0553f]">
              {opError}
            </div>
          )}

          {/* header row (셀 순서·정렬은 아래 본문 행과 1:1로 맞춘다) */}
          <div
            className={`grid ${GRID_COLS} gap-2 pt-[14px] px-[6px] pb-[10px] text-[11.5px] font-bold text-[#a8a599] border-b border-[#f0eee6]`}
          >
            {(['deadline', 'company', 'title'] as const).map((col) => {
              const idx = sorts.findIndex((s) => s.col === col)
              const rule = idx >= 0 ? sorts[idx] : null
              return (
                <div
                  key={col}
                  onClick={() => toggleSort(col)}
                  title="클릭: 오름차순 → 내림차순 → 해제 (여러 열을 누르면 누른 순서대로 중복 정렬)"
                  className={`min-w-0 flex items-center gap-[3px] cursor-pointer select-none hover:text-[#5a5647] ${
                    rule ? 'text-brand' : ''
                  }`}
                >
                  {SORT_LABEL[col]}
                  {rule ? (
                    <>
                      <span>{rule.dir === 'asc' ? '↑' : '↓'}</span>
                      {sorts.length > 1 && (
                        <span className="text-[9px] text-[#7c9b7f]">{idx + 1}</span>
                      )}
                    </>
                  ) : (
                    <span className="text-[#d3cfc2]">↕</span>
                  )}
                </div>
              )
            })}
            {/* 태그 열은 정렬 기준이 아니다(태그 여러 개라 대표값을 정할 수 없다) */}
            <div className="min-w-0">요구스킬</div>
            <div className="min-w-0">직무(NCS)</div>
            {/* 원문링크·삭제 아이콘 열 */}
            <div />
            <div />
          </div>

          {/* rows → rd_jobs */}
          {isLoading ? (
            <div className="text-[12.5px] text-faint py-10 text-center">
              불러오는 중...
            </div>
          ) : rows.length === 0 ? (
            <div className="text-[12.5px] text-faint py-10 text-center">
              저장된 공고가 없어요. “데모 공고 채우기” 또는 “공고 추가”로 시작해보세요.
            </div>
          ) : filtered.length === 0 ? (
            <div className="text-[12.5px] text-faint py-10 text-center">
              조건에 맞는 공고가 없어요.{' '}
              <button
                onClick={resetFilters}
                className="underline text-brand font-semibold cursor-pointer bg-transparent border-none p-0"
              >
                필터 해제
              </button>
            </div>
          ) : (
            pageRows.map((r) => {
              const cname = r.company || '-'
              return (
                <div
                  key={r.id}
                  onClick={() => setDetailId(r.id)}
                  className={`grid ${GRID_COLS} gap-2 items-center py-[13px] px-[6px] border-b border-[#f4f2ea] cursor-pointer hover:bg-[#faf9f4]`}
                >
                  {/* 마감일 — 초기 정렬 기준이라 첫 열이다 */}
                  <div
                    className="min-w-0 text-xs font-semibold whitespace-nowrap"
                    style={{ color: deadlineColor(r.deadline) }}
                    title={r.deadline ?? '마감일 없음(상시)'}
                  >
                    {deadlineLabel(r.deadline)}
                  </div>
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-[26px] h-[26px] flex-none rounded-lg grid place-items-center text-[11px] font-extrabold text-white"
                      style={{ background: companyBg(cname) }}
                    >
                      {cname.charAt(0)}
                    </span>
                    <span
                      className="min-w-0 text-[12.5px] font-semibold text-[#3a3830] leading-[1.4] break-words line-clamp-2"
                      title={cname}
                    >
                      {cname}
                    </span>
                  </div>
                  {/* 공고 */}
                  <div
                    className="min-w-0 text-[13.5px] font-bold text-heading leading-[1.4] break-words line-clamp-2"
                    title={r.title ?? ''}
                  >
                    {r.title}
                  </div>
                  {/* 요구스킬(skills) / 직무(NCS)(keywords ∩ NCS) — 한 열이던 '스킬'을 갈랐다 */}
                  <TagCell tags={skillTags(r)} />
                  <TagCell tags={ncsTags(r)} />
                  {/* 행 클릭이 상세로 가므로, 아이콘은 클릭 전파를 끊는다.
                      DART 공시 검색 아이콘은 요청한 6열에 없어 뺐다(2026-07-29).
                      되살릴 때: <a href={`https://dart.fss.or.kr/dsab007/main.do?textCrpNm=${encodeURIComponent(r.company)}`}> + Icon 'fileChart' */}
                  <a
                    href={r.origin_url}
                    target="_blank"
                    rel="noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    title="원문 공고 보기"
                    className="flex justify-center text-[#b3b0a5] cursor-pointer hover:text-brand"
                  >
                    <Icon name="link" size={15} />
                  </a>
                  <span
                    onClick={(e) => {
                      e.stopPropagation()
                      deleteJob.mutate(r.id)
                    }}
                    title="삭제"
                    className="flex justify-center text-[#b3b0a5] cursor-pointer hover:text-[#c4472f]"
                  >
                    <Icon name="trash" size={15} />
                  </span>
                </div>
              )
            })
          )}

          {/* pagination — filtered.length 기준으로 페이지 수를 계산 */}
          <div className="flex items-center justify-between pt-[14px] px-[6px] pb-1">
            <span className="text-xs text-[#8a877d]">
              총 {filtered.length}개 공고
              {filtered.length > 0 && ` · ${rangeFrom}–${rangeTo} 표시`}
            </span>
            <div className="flex items-center gap-[5px]">
              <button
                onClick={() => setPage(curPage - 1)}
                disabled={curPage <= 1}
                className="w-7 h-7 border border-[#e6e2d6] rounded-[7px] bg-white grid place-items-center text-[#8a877d] cursor-pointer hover:bg-[#f3f1ea] disabled:opacity-40 disabled:cursor-default"
              >
                <Icon name="chevL" />
              </button>
              {pageWindow(curPage, totalPages).map((p, i) =>
                p === '…' ? (
                  <span
                    key={`e${i}`}
                    className="w-7 h-7 grid place-items-center text-xs text-[#a8a599]"
                  >
                    …
                  </span>
                ) : (
                  <button
                    key={p}
                    onClick={() => setPage(p)}
                    className="w-7 h-7 grid place-items-center text-[12.5px] font-bold rounded-[7px] cursor-pointer border-none"
                    style={
                      p === curPage
                        ? { background: '#3a5a40', color: '#fff' }
                        : { background: 'transparent', color: '#5a5647' }
                    }
                  >
                    {p}
                  </button>
                ),
              )}
              <button
                onClick={() => setPage(curPage + 1)}
                disabled={curPage >= totalPages}
                className="w-7 h-7 border border-[#e6e2d6] rounded-[7px] bg-white grid place-items-center text-[#8a877d] cursor-pointer hover:bg-[#f3f1ea] disabled:opacity-40 disabled:cursor-default"
              >
                <Icon name="chevR" />
              </button>
            </div>
          </div>
        </Section>
        )}

      </div>

      {/* bottom row — 전부 실데이터. 매칭 점수는 승인 카드 태그 ∩ 공고 요구용어(rd_match_cards 와 같은 정의) */}
      {/* 맞춤 추천 : 매칭 분포 가로 배치(2026-07-29 요청).
          처음엔 10칸 그리드의 7:3 이었는데 분포 범례가 줄바꿈돼 1.85fr:1fr(≈65:35)로 조금 넓혔다.
          items-start 를 뺐다 → 그리드 기본 stretch 로 두 카드 높이가 서로 맞는다. */}
      <div className="grid grid-cols-[1.85fr_1fr] gap-5 mt-5">
        {/* 맞춤 추천 공고 = 커버리지 상위 (카드 가로 스크롤) */}
        <Section className="p-5 min-w-0">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-baseline gap-2">
              <h2 className="m-0 text-base font-bold text-heading">맞춤 추천 공고</h2>
              <span className="text-[11px] text-[#a8a599]">승인 카드 {approvedCards.length}장 기준</span>
            </div>
          </div>
          {topMatches.length === 0 ? (
            <p className="m-0 text-xs text-[#8a877d] leading-[1.7]">
              {approvedCards.length === 0
                ? '승인된 경험 카드가 없어 점수를 낼 수 없습니다. 경험카드 화면에서 승인해 주세요.'
                : '요구역량이 채워진 공고가 없습니다. “지금 수집”으로 상세를 받아오면 직무가 채워집니다.'}
            </p>
          ) : (
            <div className="flex gap-[11px] overflow-x-auto pb-1">
              {topMatches.map(({ job, s: sc }) => (
                <div
                  key={job.id}
                  onClick={() => setDetailId(job.id)}
                  className="flex-none w-[150px] rounded-[11px] border border-card bg-white p-3 cursor-pointer hover:border-brand"
                >
                  <div className="text-[12px] font-bold text-heading leading-[1.35] line-clamp-2">
                    {job.title}
                  </div>
                  <div className="text-[10.5px] text-[#8a877d] mt-1 truncate">
                    {job.company ?? '기관미상'}
                  </div>
                  <div className="mt-2 flex flex-wrap gap-[4px]">
                    {sc.covered.slice(0, 3).map((t) => (
                      <span
                        key={t}
                        className="text-[9.5px] font-semibold text-brand bg-[#eef2e8] px-[5px] py-[1px] rounded-[4px]"
                      >
                        {t}
                      </span>
                    ))}
                  </div>
                  <div className="mt-2 pt-2 border-t border-[#f0eee6] text-[10.5px] font-bold text-[#5a7a5f]">
                    커버리지 {Math.round((sc.score ?? 0) * 100)}%
                    <span className="font-medium text-[#a8a599]">
                      {' '}({sc.covered.length}/{sc.terms.length})
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Section>

        {/* 매칭 분포 — 카드 높이는 좌측 '맞춤 추천'에 맞춰 늘어난다(그리드 stretch).
            그래서 Section 을 flex-col 로 두고 본문이 남은 높이를 받아 도넛을 세로 가운데 놓는다(2026-07-29 요청). */}
        <Section className="p-5 min-w-0 flex flex-col">
          <div className="flex items-baseline gap-2 mb-4 flex-none">
            <h2 className="m-0 text-base font-bold text-heading">공고 매칭 분포</h2>
            <span className="text-[11px] text-[#a8a599]">필터 결과 {filtered.length}건</span>
          </div>
          {/* 폭을 넓혔으니 도넛+범례는 항상 한 줄이다 — flex-wrap 을 뺐다(2026-07-29 요청).
              도넛과 범례 사이는 14px → 28px 로 띄웠다(붙어 보인다는 피드백).
              justify-center: 도넛+범례를 한 덩어리로 카드 가로 가운데 놓는다(2026-07-29 요청).
              범례 컨테이너가 flex-none(내용 폭)이라 이 정렬이 먹는다 — flex-1 이면 좌우로 늘어난다. */}
          <div className="flex-1 flex items-center justify-center gap-7">
            <div
              className="w-[104px] h-[104px] flex-none rounded-full grid place-items-center"
              style={{ background: distDonut }}
            >
              <div className="w-[66px] h-[66px] rounded-full bg-white grid place-items-center text-center">
                <div className="text-[13px] font-extrabold text-heading">총 {filtered.length}건</div>
              </div>
            </div>
            {/* 범례 폭 = 가장 긴 라벨 기준(flex-1 을 뺐다, 2026-07-29 요청).
                카드 폭 전체로 늘리면 라벨과 건수가 멀찍이 떨어져 짝이 안 맞아 보인다.
                안쪽 라벨은 그대로 flex-1 이라 건수는 같은 x 에 오른끝 정렬된다. */}
            <div className="flex-none min-w-0 flex flex-col gap-[7px]">
              {BANDS.map((b) => (
                <div key={b.key} className="flex items-center gap-2">
                  <span
                    className="w-[10px] h-[10px] rounded-[3px] flex-none"
                    style={{ background: b.color }}
                  />
                  {/* 범례 한 줄 유지 — 라벨이 접히면 도넛과 높이가 어긋난다.
                      pr-[14px]: 라벨과 건수가 8px 로 너무 붙어 보인다는 피드백 → 텍스트 끝에서
                      건수까지 8+14=22px. 컨테이너를 늘리지 않으므로 건수 우측 정렬은 유지된다. */}
                  <span className="flex-1 min-w-0 pr-[14px] text-[11.5px] text-[#4a483f] leading-[1.35] whitespace-nowrap">
                    {b.label}
                  </span>
                  {/* 퍼센트는 뺐다(2026-07-29 요청) — 도넛이 이미 비율을 보여주므로 범례는 건수만.
                      되살릴 때: <span className="text-[11.5px] font-bold text-ink">
                        {filtered.length ? Math.round((bandCounts[b.key] / filtered.length) * 100) : 0}%
                      </span> + 아래 건수를 흐린 (n) 표기로 되돌린다. */}
                  <span className="text-[11.5px] font-bold text-ink">
                    {bandCounts[b.key]}건
                  </span>
                </div>
              ))}
            </div>
          </div>
        </Section>

        {/* 기업별 공고 레이아웃은 제거했다(2026-07-29 요청) — 아래 원본을 주석으로 남긴다.
            되살릴 때는 companyRows useMemo(위쪽 주석 블록)도 함께 되살려야 한다.
        <Section className="p-5">
          <div className="flex items-baseline gap-2 mb-4">
            <h2 className="m-0 text-base font-bold text-heading">기업별 공고</h2>
            <span className="text-[11px] text-[#a8a599]">{companyRows.length}개 기관</span>
          </div>
          {companyRows.length === 0 ? (
            <p className="m-0 text-xs text-[#8a877d]">저장된 공고가 없습니다.</p>
          ) : (
            <div className="flex flex-col gap-[10px]">
              {companyRows.slice(0, 5).map((c) => (
                <div key={c.name} className="flex items-center gap-[10px]">
                  <span
                    className="w-[28px] h-[28px] flex-none rounded-lg grid place-items-center text-[11px] font-extrabold text-white"
                    style={{ background: companyBg(c.name) }}
                  >
                    {c.name.charAt(0)}
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="text-[12.5px] font-semibold text-[#3a3830] truncate">
                      {c.name}
                    </div>
                    <div className="text-[10.5px] text-[#8a877d]">
                      공고 {c.count}건
                      {c.avg !== null && ` · 평균 커버리지 ${Math.round(c.avg * 100)}%`}
                    </div>
                  </div>
                  <a
                    href={`https://dart.fss.or.kr/dsab007/main.do?textCrpNm=${encodeURIComponent(c.name)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="h-[26px] px-[10px] grid place-items-center border border-[#e0dccf] rounded-[7px] bg-white text-[10.5px] font-semibold text-[#5a5647] no-underline hover:bg-[#f3f1ea]"
                  >
                    DART 보기
                  </a>
                </div>
              ))}
            </div>
          )}
        </Section>
        */}
      </div>
    </div>
  )
}
