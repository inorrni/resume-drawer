// P4 클러스터링 — 로컬 TF-IDF 코사인 유사도로 "한 경험"을 이루는 문서를 묶는다.
// 사전이 아니라 코퍼스에서 학습한 유사도를 쓰므로 다른 주제의 폴더에도 그대로 적용된다.
// LLM 호출 0회.
import { cosine, LocalIndex } from './tfidf.ts'
import type { DocSignals } from './signals.ts'
import { displayTitle, type ParsedDoc } from './parse.ts'

export interface DocRecord {
  doc: ParsedDoc
  signals: DocSignals
}

export interface Cluster {
  key: string
  label: string
  project: string | null
  /** topic = 주제축 / troubleshoot = 문제해결축(에러+해결 마커) */
  kind: 'topic' | 'troubleshoot'
  /** 멤버 문서 경로 */
  members: string[]
  /** "2023.06~2023.11" */
  period: string
  techTags: string[]
  competencyTags: string[]
  markers: string[]
  /** 표시용 — 코드가 있는 의미 있는 에러만(제목만 있는 `### 에러`는 제외) */
  codeMarkers: string[]
  /** 표시용 — 멤버 문서 제목(날짜·현장 접두 제거). 무슨 경험인지 알려주는 가장 강한 신호 */
  sampleTitles: string[]
  metricCandidates: string[]
  /** 정제 본문 총 글자수 */
  totalChars: number
  /** 내부 평균 유사도(0~1). 낮으면 억지로 묶인 클러스터 */
  cohesion: number
}

export interface SalvageGroup {
  title: string
  project: string | null
  reason: string
  files: string[]
}

export interface ClusterOptions {
  /** 같은 경험으로 볼 최소 코사인 유사도 */
  simThreshold?: number
  /** 연속 문서 날짜 간격이 이 일수를 넘으면 별개 경험으로 분할 */
  maxGapDays?: number
  /** 단독 문서가 카드가 되기 위한 최소 정제 글자수 */
  soloMinChars?: number
  /** 단독 문서가 카드가 되기 위한 최소 행동 서술 줄수 */
  soloMinActions?: number
}

export interface ClusterResult {
  clusters: Cluster[]
  salvage: SalvageGroup[]
  index: LocalIndex
  stats: {
    docs: number
    clustered: number
    salvaged: number
    troubleshoot: number
  }
}

const DAY = 86_400_000

/** 보류 사유 → 목록에 쓸 짧은 이름. */
const SALVAGE_TITLES: Record<string, string> = {
  '내용이 너무 짧음(스텁)': '짧은 메모',
  '행동 서술이 부족': '행동 서술 부족',
  '유사한 문서가 없어 단독': '단독 문서',
}

export function buildIndex(records: DocRecord[]): LocalIndex {
  return new LocalIndex(
    records.map(({ doc, signals }) => ({
      id: doc.path,
      text: signals.clean,
      boost: doc.title,
      boostWeight: 2,
    })),
  )
}

/** 파일명 토큰 집합의 자카드 유사도. */
function jaccard(a: string[], b: string[]): number {
  if (a.length === 0 || b.length === 0) return 0
  const sa = new Set(a)
  const sb = new Set(b)
  let inter = 0
  for (const t of sa) if (sb.has(t)) inter++
  return inter / (sa.size + sb.size - inter)
}

/**
 * 문서 쌍 유사도 = 파일명 토큰 자카드 + 본문 코사인의 가중합.
 *
 * 파일명 토큰을 본문 벡터에 섞어(boost) 넣었더니 본문 토큰 수에 희석돼,
 * 실측에서 `테이블` 8파일 아크가 6조각으로 쪼개졌다. 두 신호를 분리해 합산하면
 * "파일명이 같은 주제를 가리킨다"는 강한 증거가 유지된다. 둘 다 도메인 사전과 무관하다.
 */
export function pairScore(
  a: DocRecord,
  b: DocRecord,
  index: LocalIndex,
  wName = 0.6,
): number {
  const name = jaccard(a.doc.tokens, b.doc.tokens)
  const body = cosine(index.vec(a.doc.path), index.vec(b.doc.path))
  return wName * name + (1 - wName) * body
}

export function clusterDocs(records: DocRecord[], opts: ClusterOptions = {}): ClusterResult {
  const {
    simThreshold = 0.25,
    maxGapDays = 120,
    soloMinChars = 800,
    soloMinActions = 3,
  } = opts

  const index = buildIndex(records)
  const byPath = new Map(records.map((r) => [r.doc.path, r]))

  // ── 1) 프로젝트별로 나눈 뒤 유사도 그래프의 연결요소를 만든다 ──
  const groups = new Map<string, DocRecord[]>()
  for (const r of records) {
    const k = r.doc.project ?? '(프로젝트 미지정)'
    ;(groups.get(k) ?? groups.set(k, []).get(k)!).push(r)
  }

  const components: DocRecord[][] = []
  for (const list of groups.values()) {
    for (const b of agglomerate(list, index, simThreshold)) {
      // ── 2) 날짜 갭으로 분할 ──
      components.push(...splitByGap(b, maxGapDays))
    }
  }

  // ── 3) 채택 판정 ──
  const clusters: Cluster[] = []
  const assigned = new Set<string>()
  const rejected: DocRecord[] = []

  for (const comp of components) {
    const solo = comp.length === 1
    const okSolo =
      solo &&
      comp[0].signals.clean.length >= soloMinChars &&
      comp[0].signals.actionLines >= soloMinActions
    if (comp.length >= 2 || okSolo) {
      const c = toCluster(comp, index)
      clusters.push(c)
      c.members.forEach((m) => assigned.add(m))
    } else {
      rejected.push(...comp)
    }
  }

  // ── 4) 문제해결축: 에러 + 해결 마커가 함께 있으면 승격 ──
  let troubleshoot = 0
  for (const c of clusters) {
    if (c.markers.length > 0 && c.members.some((m) => byPath.get(m)!.signals.hasSolution)) {
      c.kind = 'troubleshoot'
      troubleshoot++
    }
  }
  // 클러스터에 못 든 문서라도 에러+해결이 있으면 단독 카드로 살린다(파일명만 보면 안 보이는 케이스).
  for (const r of [...rejected]) {
    if (r.signals.errorMarkers.length === 0) continue
    if (!r.signals.hasSolution && !hasSolutionNearby(r, records)) continue
    const c = toCluster([r], index)
    c.kind = 'troubleshoot'
    clusters.push(c)
    assigned.add(r.doc.path)
    troubleshoot++
    rejected.splice(rejected.indexOf(r), 1)
  }

  // ── 5) 보류(salvage) — 버리지 않고 남긴다 ──
  // **사유별로 한 묶음**이다. 라벨(첫 문서의 토큰)까지 키에 넣으면 `출장 외 1개`·`테이블 외 1개`
  // 처럼 1개짜리 그룹이 우수수 쪼개져 목록이 읽히지 않는다(2026-07-26 실측).
  const salvageMap = new Map<string, SalvageGroup>()
  for (const r of rejected) {
    const reason =
      r.signals.clean.length < 300
        ? '내용이 너무 짧음(스텁)'
        : r.signals.actionLines < 3
          ? '행동 서술이 부족'
          : '유사한 문서가 없어 단독'
    const g =
      salvageMap.get(reason) ??
      salvageMap
        .set(reason, { title: SALVAGE_TITLES[reason], project: null, reason, files: [] })
        .get(reason)!
    g.files.push(r.doc.path)
  }

  clusters.sort((a, b) => b.members.length - a.members.length)

  // 같은 프로젝트에 같은 라벨 클러스터가 둘 이상 생길 수 있다(실측: `팝업`이 기간만 달라 2개).
  // key 는 선택 상태·카드의 cluster_key 로 쓰이므로 반드시 유일해야 한다.
  const seen = new Map<string, number>()
  for (const c of clusters) {
    const n = (seen.get(c.key) ?? 0) + 1
    seen.set(c.key, n)
    if (n > 1) c.key = `${c.key}#${n}`
  }

  return {
    clusters,
    salvage: [...salvageMap.values()].sort((a, b) => b.files.length - a.files.length),
    index,
    stats: {
      docs: records.length,
      clustered: assigned.size,
      salvaged: rejected.length,
      troubleshoot,
    },
  }
}

/**
 * 평균연결(average-link) 응집 클러스터링.
 *
 * 단일연결(임계 이상 간선 하나면 합침)로 하면 사슬이 생긴다 — 실측에서
 * `공지사항 → CRUD → 수정 → cctv 팝업`이 멤버 15개 한 덩어리로 뭉치고 응집도가 0.19까지
 * 떨어졌다. 평균연결은 두 묶음의 **모든 쌍 평균**이 임계를 넘어야 합치므로 사슬이 끊긴다.
 */
function agglomerate(list: DocRecord[], index: LocalIndex, threshold: number): DocRecord[][] {
  const n = list.length
  if (n <= 1) return n === 1 ? [[list[0]]] : []

  // 상삼각 유사도 행렬
  const sim: number[][] = Array.from({ length: n }, () => new Array(n).fill(0))
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      sim[i][j] = sim[j][i] = pairScore(list[i], list[j], index)
    }
  }

  let groups: number[][] = list.map((_, i) => [i])
  const avgLink = (a: number[], b: number[]) => {
    let s = 0
    for (const i of a) for (const j of b) s += sim[i][j]
    return s / (a.length * b.length)
  }

  for (;;) {
    let best = threshold
    let pair: [number, number] | null = null
    for (let a = 0; a < groups.length; a++) {
      for (let b = a + 1; b < groups.length; b++) {
        const v = avgLink(groups[a], groups[b])
        if (v >= best) {
          best = v
          pair = [a, b]
        }
      }
    }
    if (!pair) break
    const [a, b] = pair
    groups[a] = [...groups[a], ...groups[b]]
    groups = groups.filter((_, i) => i !== b)
  }

  return groups.map((g) => g.map((i) => list[i]))
}

function splitByGap(comp: DocRecord[], maxGapDays: number): DocRecord[][] {
  const dated = comp.filter((r) => r.doc.docDate).sort((a, b) => a.doc.docDate!.localeCompare(b.doc.docDate!))
  const undated = comp.filter((r) => !r.doc.docDate)
  if (dated.length === 0) return [comp]

  const out: DocRecord[][] = [[dated[0]]]
  for (let i = 1; i < dated.length; i++) {
    const prev = new Date(dated[i - 1].doc.docDate!).getTime()
    const cur = new Date(dated[i].doc.docDate!).getTime()
    if ((cur - prev) / DAY > maxGapDays) out.push([dated[i]])
    else out[out.length - 1].push(dated[i])
  }
  // 날짜 없는 문서는 가장 큰 조각에 붙인다.
  if (undated.length) {
    out.sort((a, b) => b.length - a.length)
    out[0].push(...undated)
  }
  return out
}

function hasSolutionNearby(r: DocRecord, all: DocRecord[]): boolean {
  if (!r.doc.docDate) return false
  const t = new Date(r.doc.docDate).getTime()
  return all.some(
    (o) =>
      o !== r &&
      o.doc.project === r.doc.project &&
      o.signals.hasSolution &&
      o.doc.docDate &&
      Math.abs(new Date(o.doc.docDate).getTime() - t) <= 3 * DAY,
  )
}

/**
 * 클러스터 라벨. 토큰 **1개**만 쓰면 `말까`·`기본자바`처럼 무슨 경험인지 알 수 없는 라벨이
 * 나온다(실측). 공유 토큰을 최대 2개까지 이어 붙이고, 그래도 부실하면 대표 문서 제목을 쓴다.
 */
function pickLabel(comp: DocRecord[], index: LocalIndex): string {
  const freq = new Map<string, number>()
  for (const r of comp) for (const t of r.doc.tokens) freq.set(t, (freq.get(t) ?? 0) + 1)

  const shared = [...freq.entries()]
    .filter(([, n]) => n >= Math.min(2, comp.length))
    .sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)
    .map(([t]) => t)

  const biggest = [...comp].sort((a, b) => b.signals.clean.length - a.signals.clean.length)[0]
  const fallback = displayTitle(biggest.doc.title) || biggest.doc.tokens[0] || '분류'

  if (shared.length === 0) {
    const korean = index.topTerms(biggest.doc.path, 12).find((t) => /[가-힣]{2,}/.test(t))
    return fallback.length >= 3 ? fallback.slice(0, 28) : (korean ?? fallback)
  }

  // 두 번째 토큰은 절반 이상 문서가 공유할 때만 — 아니면 오히려 오해를 부른다.
  const half = Math.max(2, Math.ceil(comp.length / 2))
  const second = shared.slice(1).find((t) => (freq.get(t) ?? 0) >= half)
  const label = second ? `${shared[0]} · ${second}` : shared[0]

  // 대다수 문서가 공유하는 토큰은 짧아도 좋은 라벨이다 — 한국어에서 `테이블`(3자)·`팝업`(2자)
  // 은 충분히 구체적이다. 길이로 잘라내면 7개 문서가 공유한 `테이블`을 버리게 된다(실측).
  const topShare = freq.get(shared[0]) ?? 0
  const strong = topShare >= Math.max(2, Math.ceil(comp.length * 0.6))
  if (!strong && label.length <= 2 && fallback.length >= 4) return fallback.slice(0, 28)
  return label
}

/** 목록에 쓸 만한 제목인지. 코드 조각·감정 메모·기호 덩어리는 정보가 없다. */
function titleScore(t: string): number {
  if (t.includes('`') || t.includes('(){')) return -1 // 코드 조각
  if (/^[^가-힣a-zA-Z0-9]*$/.test(t)) return -1 // 기호만
  if (/^(할 일|끄적|메모|기타|참고|정리)/.test(t)) return -1
  const bare = t.replace(/[^가-힣a-zA-Z0-9]/g, '')
  if (bare.length < 3) return -1
  // 4~30자가 읽기 좋다. 너무 길면 목록을 잡아먹는다.
  return t.length >= 4 && t.length <= 30 ? 2 : 1
}

/** 코드가 담긴 에러만 골라낸다. `### 에러`·`# 에러발생 !!!` 같은 제목은 정보가 없다. */
const INFORMATIVE_MARKER = /ORA-\d{5}|Exception|SQL Error|Uncaught|ENOENT|error TS\d+|\[\d{3,5}\]/

function toCluster(comp: DocRecord[], index: LocalIndex): Cluster {
  const label = pickLabel(comp, index)
  const project = comp[0].doc.project
  const dates = comp.map((r) => r.doc.docDate).filter((d): d is string => !!d).sort()
  const fmt = (d: string) => `${d.slice(0, 4)}.${d.slice(5, 7)}`
  const period =
    dates.length === 0
      ? ''
      : dates[0] === dates[dates.length - 1] || fmt(dates[0]) === fmt(dates[dates.length - 1])
        ? fmt(dates[0])
        : `${fmt(dates[0])}~${fmt(dates[dates.length - 1])}`

  const techTags = [...new Set(comp.flatMap((r) => r.signals.techTags))]
  const markers = [...new Set(comp.flatMap((r) => r.signals.errorMarkers))].slice(0, 8)
  const codeMarkers = markers.filter((m) => INFORMATIVE_MARKER.test(m))
  const metricCandidates = [...new Set(comp.flatMap((r) => r.signals.metricCandidates))].slice(0, 12)

  // 목록에서 "무슨 경험인가"를 알려주는 가장 강한 신호.
  // 큰 문서 순으로만 고르면 `할 일 !!!!!!` 같은 제목이 앞선다 — 읽을 만한 제목을 먼저 둔다.
  const allTitles = [...new Set(comp.map((r) => displayTitle(r.doc.title)))].filter(Boolean)
  const titled = allTitles
    .map((t) => ({ t, s: titleScore(t) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s)
  // 전부 걸러지면(제목이 `팝업` 하나뿐인 경우) 빈 줄이 되는 게 더 나쁘다 — 원본을 쓴다.
  const sampleTitles = (titled.length > 0 ? titled.map((x) => x.t) : allTitles).slice(0, 4)

  const competencyTags: string[] = []
  const collab = comp.reduce((s, r) => s + r.signals.collabScore, 0)
  if (markers.length) competencyTags.push('문제해결')
  if (collab >= 3) competencyTags.push('협업')
  if (comp.some((r) => r.doc.attendees.length > 0)) competencyTags.push('커뮤니케이션')
  if (comp.some((r) => /인수인계/.test(r.doc.category ?? ''))) competencyTags.push('문서화')
  if (comp.some((r) => /스터디|교육/.test(r.doc.category ?? ''))) competencyTags.push('학습')

  // 내부 평균 유사도
  let sum = 0
  let pairs = 0
  for (let i = 0; i < comp.length; i++) {
    for (let j = i + 1; j < comp.length; j++) {
      sum += pairScore(comp[i], comp[j], index)
      pairs++
    }
  }

  return {
    // 기간을 포함시켜 같은 주제의 다른 시기 경험이 같은 키를 갖지 않게 한다.
    key: `${slug(project)}:${slug(label)}${period ? `:${period.replace(/[.~]/g, '')}` : ''}`,
    label,
    project,
    kind: 'topic',
    members: comp.map((r) => r.doc.path),
    period,
    techTags,
    competencyTags,
    markers,
    codeMarkers,
    sampleTitles,
    metricCandidates,
    totalChars: comp.reduce((s, r) => s + r.signals.clean.length, 0),
    cohesion: pairs ? +(sum / pairs).toFixed(3) : 1,
  }
}

const slug = (s: string | null) =>
  (s ?? 'none')
    .normalize('NFC')
    .replace(/\s+/g, '-')
    .replace(/[^\w가-힣.-]/g, '')
    .slice(0, 40)
