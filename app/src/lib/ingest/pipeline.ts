// 브라우저 로컬 파이프라인 오케스트레이션 (P0~P4).
// 폴더 업로드로 받은 File[] 을 파싱·마스킹·신호추출·클러스터링까지 **전부 로컬에서** 처리한다.
// 이 단계에서 네트워크 요청은 한 건도 없다. 서버로 나가는 것은 경험·부품 요약과
// 클러스터별 발췌(retrieve.ts)뿐이다.
import { parseDoc, type ParsedDoc } from './parse.ts'
import { createMasker, type MaskHit } from './mask.ts'
import { extractSignals } from './signals.ts'
import {
  clusterDocs,
  type Cluster,
  type ClusterOptions,
  type DocRecord,
  type SalvageGroup,
} from './cluster.ts'

/**
 * 볼트 경로 → 비가역 신원(SHA-256 앞 16자).
 *
 * 경로 자체는 식별정보다(`2401_○○시 대민 시스템/23 08 09 ○○ㅣ테이블.md` 에 고객사명과
 * 프로젝트 구조가 들어 있다). 해시는 이름을 복원할 수 없지만, 같은 폴더를 다시 고르면
 * 같은 값이 나오므로 부품·경험의 멤버를 다시 찾아갈 수 있다.
 */
export async function hashPath(path: string): Promise<string> {
  const bytes = new TextEncoder().encode(path.normalize('NFC'))
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, 16)
}

export interface IngestResult {
  records: DocRecord[]
  byPath: Map<string, DocRecord>
  /** 경로 → 비가역 해시. 서버로 나가는 유일한 문서 신원 */
  hashByPath: Map<string, string>
  clusters: Cluster[]
  salvage: SalvageGroup[]
  /** 마스킹 종류별 히트 수 — 사용자에게 "무엇을 가렸는지" 보여준다 */
  maskSummary: { kind: string; count: number }[]
  /** 실명 → 별칭 매핑(로컬에만 존재. 서버로 보내지 않는다) */
  aliases: [string, string][]
  stats: {
    files: number
    withProject: number
    withDate: number
    withError: number
    clustered: number
    salvaged: number
  }
}

const readFile = (f: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const fr = new FileReader()
    fr.onerror = () => reject(fr.error ?? new Error('파일을 읽지 못했어요.'))
    fr.onload = () => resolve(String(fr.result ?? ''))
    fr.readAsText(f, 'utf-8')
  })

/**
 * File 의 폴더 경로(webkitRelativePath)를 볼트 상대경로로 쓴다.
 * 여러 번 고른 파일을 합칠 때 중복 판정 키로도 쓰이므로 export 한다(같은 규칙이어야
 * 같은 파일을 같은 것으로 본다).
 */
export const docPath = (f: File) =>
  ((f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name).normalize('NFC')

export async function runIngest(
  files: File[],
  opts: ClusterOptions = {},
): Promise<IngestResult> {
  const mdFiles = files.filter((f) => /\.(md|txt)$/i.test(f.name))

  const parsed: ParsedDoc[] = []
  for (const f of mdFiles) {
    try {
      parsed.push(parseDoc(docPath(f), await readFile(f)))
    } catch {
      // 읽지 못한 파일은 건너뛴다(암호화·바이너리 등). 나머지 임포트를 막지 않는다.
    }
  }

  // 참석자 메타에서 실명 사전을 만들어 볼트 전체에 **일관된** 별칭을 적용한다.
  const masker = createMasker([...new Set(parsed.flatMap((p) => p.attendees))])
  const hits: MaskHit[] = []
  for (const p of parsed) {
    const r = masker.maskText(p.body)
    p.body = r.text
    hits.push(...r.hits)
  }

  const records: DocRecord[] = parsed.map((doc) => ({ doc, signals: extractSignals(doc) }))
  const { clusters, salvage, stats } = clusterDocs(records, opts)

  const counts = new Map<string, number>()
  for (const h of hits) counts.set(h.kind, (counts.get(h.kind) ?? 0) + 1)

  const hashByPath = new Map<string, string>()
  for (const r of records) hashByPath.set(r.doc.path, await hashPath(r.doc.path))

  return {
    records,
    byPath: new Map(records.map((r) => [r.doc.path, r])),
    hashByPath,
    clusters,
    salvage,
    maskSummary: [...counts].map(([kind, count]) => ({ kind, count })).sort((a, b) => b.count - a.count),
    aliases: [...masker.aliases],
    stats: {
      files: records.length,
      withProject: records.filter((r) => r.doc.project).length,
      withDate: records.filter((r) => r.doc.docDate).length,
      withError: records.filter((r) => r.signals.errorMarkers.length > 0).length,
      clustered: stats.clustered,
      salvaged: stats.salvaged,
    },
  }
}

// ── 저장·복원: DB에는 경험·부품·STAR만. 경로·제목 원본·본문은 넣지 않는다 ──

/** `rd_experiences` 적재 행. 경로 대신 해시만 담는다. */
export function toExperienceRows(res: IngestResult, userId: string) {
  return res.clusters.map((c) => ({
    user_id: userId,
    cluster_key: c.key,
    label: c.label,
    period: c.period || null,
    kind: c.kind,
    doc_count: c.members.length,
    total_chars: c.totalChars,
    tech_tags: c.techTags,
    competency_tags: c.competencyTags,
    markers: c.codeMarkers, // 코드가 담긴 에러만 — `### 에러` 같은 제목은 정보가 없다
    metric_candidates: c.metricCandidates,
    sample_titles: c.sampleTitles, // 현장·날짜 접두를 제거한 표시용 제목
    member_hashes: c.members.map((m) => res.hashByPath.get(m) ?? ''),
  }))
}

/** `rd_fragments` 적재 행(부품). */
export function toFragmentRows(res: IngestResult, userId: string) {
  return res.salvage.map((g) => ({
    user_id: userId,
    reason: g.reason,
    label: g.title,
    doc_count: g.files.length,
    member_hashes: g.files.map((f) => res.hashByPath.get(f) ?? ''),
  }))
}

/** 저장된 경험 행(복원 입력). */
export interface StoredExperience {
  cluster_key: string
  label: string
  period: string | null
  kind: string
  doc_count: number
  total_chars: number
  tech_tags: string[]
  competency_tags: string[]
  markers: string[]
  metric_candidates: string[]
  sample_titles: string[]
  member_hashes: string[]
}

export interface StoredFragment {
  reason: string
  label: string | null
  doc_count: number
  member_hashes: string[]
  note: string | null
}

/**
 * 저장된 경험·부품으로 **표시용** 상태를 만든다.
 *
 * 본문이 없으므로 추출은 못 한다(폴더를 다시 골라야 한다). 목록을 보여주고,
 * 폴더를 다시 고르면 `member_hashes` 로 같은 경험에 다시 연결하는 것이 목적이다.
 */
export function restoreView(
  experiences: StoredExperience[],
  fragments: StoredFragment[],
): IngestResult {
  const clusters: Cluster[] = experiences.map((e) => ({
    key: e.cluster_key,
    label: e.label,
    project: null, // 프로젝트명도 고객사명이라 저장하지 않는다
    kind: e.kind === 'troubleshoot' ? 'troubleshoot' : 'topic',
    // 경로가 없으므로 멤버는 해시로 표시한다(개수만 의미가 있다).
    members: e.member_hashes,
    period: e.period ?? '',
    techTags: e.tech_tags ?? [],
    competencyTags: e.competency_tags ?? [],
    markers: e.markers ?? [],
    codeMarkers: e.markers ?? [],
    sampleTitles: e.sample_titles ?? [],
    metricCandidates: e.metric_candidates ?? [],
    totalChars: e.total_chars,
    cohesion: 0,
  }))

  const salvage: SalvageGroup[] = fragments.map((f) => ({
    title: f.label ?? '분류 보류',
    project: null,
    reason: f.reason,
    files: f.member_hashes,
  }))

  return {
    records: [],
    byPath: new Map(),
    hashByPath: new Map(),
    clusters,
    salvage,
    maskSummary: [],
    aliases: [],
    stats: {
      files: experiences.reduce((s, e) => s + e.doc_count, 0),
      withProject: 0,
      withDate: 0,
      withError: clusters.filter((c) => c.markers.length > 0).length,
      clustered: clusters.reduce((s, c) => s + c.members.length, 0),
      salvaged: fragments.reduce((s, f) => s + f.doc_count, 0),
    },
  }
}

export const MASK_LABELS: Record<string, string> = {
  person: '실명',
  llm_key: 'API 키',
  aws_key: 'AWS 키',
  bearer: '토큰',
  rrn: '주민번호',
  phone: '연락처',
  email: '이메일',
  ip: '서버 IP',
  jdbc: 'DB 접속정보',
  win_path: '로컬 경로',
  unix_path: '서버 경로',
  credential: '비밀번호',
  credential_pair: '계정/비번',
  ssh: 'SSH 접속',
}
