import { useEffect, useRef, useState } from 'react'
import { Icon } from '@/lib/icons'
import { Section } from '@/components/ui/Section'
import { cn } from '@/lib/cn'
import { pipelineSteps } from '@/data/cardsData'
import {
  useApproveCard,
  useCards,
  useCreateCard,
  useDeleteCard,
  useSetCardMetric,
  useUpdateCard,
} from '@/hooks/useCards'
import { useAuth } from '@/auth/AuthProvider'
import {
  listExperiences,
  listFragments,
  saveExperiences,
  saveFragments,
} from '@/api/experiences'
import { extractFromCluster, type CardCandidate } from '@/api/extract'
import type { Card } from '@/types/domain'
import {
  MASK_LABELS,
  docPath,
  restoreView,
  runIngest,
  toExperienceRows,
  toFragmentRows,
  type IngestResult,
} from '@/lib/ingest/pipeline'
import { filesFromDrop } from '@/lib/ingest/drop'
import { retrieveForCluster } from '@/lib/ingest/retrieve'
import { maskOrgLabel } from '@/lib/orgMask'
import type { Cluster } from '@/lib/ingest/cluster'
import { friendlyError } from '@/lib/friendlyError'

const STATUS: Record<'pending' | 'approved', { label: string; bg: string; fg: string }> = {
  pending: { label: '검토 대기', bg: '#faf1d8', fg: '#a07d2c' },
  approved: { label: '승인완료', bg: '#e6efe1', fg: '#3a5a40' },
}

const STAR_META: {
  k: string
  label: string
  color: string
  pick: (c: Card) => string | null
}[] = [
  { k: 'S', label: '상황 (Situation)', color: '#6f8f66', pick: (c) => c.star_s },
  { k: 'T', label: '임무 (Task)', color: '#8b9bd4', pick: (c) => c.star_t },
  { k: 'A', label: '행동 (Action)', color: '#cdae7d', pick: (c) => c.star_a },
  { k: 'R', label: '결과 (Result)', color: '#4f6f48', pick: (c) => c.result_metric || c.result_narrative },
]

function fmtDate(iso: string): string {
  const d = new Date(iso)
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`
}

/*
 * 2026-07-29: `미추출(draft)` 항목 제거 — 클러스터 라벨만으로는 내용을 확인할 수 없어
 * 사용자가 무엇을 추출할지 고를 수 없었다. 이제 임포트 직후 STAR 를 만들어 **검토 대기**로
 * 두고, 확인은 카드 내용을 보고 한다(삭제·편집·승인).
 *   type CardItem =
 *     | { id: string; kind: 'draft'; cluster: Cluster }
 *     | { id: string; kind: 'card'; card: Card; cluster?: Cluster }
 */

const ALL = '__all__'

/**
 * 2026-07-29: 보류(부품) 섹션을 화면에서 뺀다 — 그 자리는 `검토 대기`가 쓴다.
 * 코드는 지우지 않고 이 스위치로만 끈다(동작 확인 후 별도 작업으로 삭제).
 * `false` 리터럴이 아니라 `boolean` 으로 둔 이유: 리터럴이면 TS가 블록을 도달 불가로 보고
 * 안쪽 좁히기(narrowing)를 포기해 `ingest` 가 null 일 수 있다고 오류를 낸다.
 */
const SHOW_SALVAGE: boolean = false

/**
 * 카드의 프로젝트명. `rd_cards` 에는 프로젝트 컬럼이 없다 — 임포트 상태가 있으면
 * 클러스터에서 읽고, 없으면 `cluster_key` 앞부분(프로젝트 slug)을 쓴다.
 */
function projectOf(card: Card, clusters: Map<string, Cluster>): string {
  const cl = card.cluster_key ? clusters.get(card.cluster_key) : undefined
  // 프로젝트명에 고객사·현장 이름이 들어 있어 성격으로 바꿔 보여 준다(2026-07-29).
  // 결정적이라 필터·그룹 키로 그대로 써도 된다 — `lib/orgMask.ts` 주석 참조.
  if (cl?.project) return maskOrgLabel(cl.project)
  const head = card.cluster_key?.split(':')[0]
  return maskOrgLabel(head && head !== 'none' ? head.replace(/-/g, ' ') : '미지정')
}

/** 프로젝트·스킬 두 축으로 거른다. `ALL` 이면 그 축은 무시. */
function filterCards(
  list: Card[],
  clusters: Map<string, Cluster>,
  project: string,
  skill: string,
): Card[] {
  return list.filter(
    (c) =>
      (project === ALL || projectOf(c, clusters) === project) &&
      (skill === ALL || c.skill_tags.includes(skill)),
  )
}

const EMPTY_FORM = {
  title: '',
  period: '',
  star_s: '',
  star_t: '',
  star_a: '',
  result: '',
  tags: '',
}

/**
 * 임포트 분해 트리의 한 줄.
 * 글리프는 줄마다 폭이 흔들리면 선이 끊겨 보이므로 등폭 + `whitespace-pre` 로 둔다.
 */
function TreeRow({
  pipe,
  label,
  count,
  unit,
  note,
  strong,
}: {
  pipe: string
  label: string
  count: number
  unit: string
  note?: string
  strong?: boolean
}) {
  return (
    <div className="flex items-baseline gap-[7px] leading-[1.85]">
      <span className="font-mono text-[#c4c1b5] whitespace-pre flex-none">{pipe}</span>
      <span className={cn('flex-none', strong && 'font-bold text-heading')}>{label}</span>
      <span className="flex-none">
        <b>{count}</b>
        {unit}
      </span>
      {note && <span className="text-[11.5px] text-faint min-w-0">{note}</span>}
    </div>
  )
}

/** 섹션 헤더의 프로젝트·스킬 드롭다운. 값이 하나뿐이면 굳이 보여주지 않는다. */
function FilterSelect({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: string
  options: string[]
  onChange: (v: string) => void
}) {
  if (options.length === 0) return null
  return (
    <label className="flex items-center gap-[5px] text-[11px] text-[#8a877d]">
      {label}
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-7 max-w-[130px] border border-[#e0dccf] rounded-md bg-white px-[6px] text-[11.5px] text-[#4a483f] outline-none focus:border-brand cursor-pointer"
      >
        <option value={ALL}>전체</option>
        {options.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
    </label>
  )
}

/** 목록의 카드 타일 하나. 두 섹션(승인완료·검토 대기)이 같은 모양을 쓴다. */
function CardTile({
  card,
  selected,
  onClick,
}: {
  card: Card
  selected: boolean
  onClick: () => void
}) {
  const st = STATUS[card.status]
  return (
    <div
      onClick={onClick}
      className={cn(
        'flex-none w-[154px] flex flex-col gap-[7px] p-[13px] rounded-[12px] cursor-pointer border-[1.5px] bg-white',
        selected ? 'border-brand' : 'border-card',
      )}
      style={{
        boxShadow: selected ? '0 0 0 3px rgba(58,90,64,.12)' : '0 1px 2px rgba(0,0,0,.04)',
      }}
    >
      <div className="flex items-center justify-between gap-1">
        <span className="text-[11px] font-bold text-[#9a978d] truncate">
          {card.period || card.id.slice(0, 8)}
        </span>
        <span
          className="text-[9.5px] font-bold px-[6px] py-[2px] rounded-[5px] flex-none"
          style={{ background: st.bg, color: st.fg }}
        >
          {st.label}
        </span>
      </div>
      <div className="text-[13px] font-bold text-heading leading-[1.35]">{card.title}</div>
      <div className="text-[11px] text-[#8a877d] leading-[1.45] flex-1 line-clamp-3">
        {card.result_narrative || card.star_s || '(STAR 미작성)'}
      </div>
      <div className="text-[10px] text-[#a8a599] border-t border-[#f0eee6] pt-2 truncate">
        {card.skill_tags.slice(0, 2).join(' · ') || `생성일 ${fmtDate(card.created_at)}`}
      </div>
    </div>
  )
}

/** 경험카드 관리 (cards) 중앙 뷰. 캐러셀·상세는 rd_cards 실쿼리 배선. */
export function CardsView() {
  const { data: cards, isLoading } = useCards()
  const createCard = useCreateCard()
  const approveCard = useApproveCard()
  const setMetric = useSetCardMetric()
  const discardCard = useDeleteCard()
  const editCard = useUpdateCard()

  const { user } = useAuth()
  const [selId, setSelId] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const [form, setForm] = useState(EMPTY_FORM)
  /** 상세에서 편집 중인 카드 id + 입력값(null 이면 보기 모드) */
  const [editId, setEditId] = useState<string | null>(null)
  const [editForm, setEditForm] = useState(EMPTY_FORM)

  // 섹션별 필터 — 승인완료(apv)·검토 대기(pnd) 가 서로 간섭하지 않게 따로 둔다.
  const [apvProject, setApvProject] = useState(ALL)
  const [apvSkill, setApvSkill] = useState(ALL)
  const [pndProject, setPndProject] = useState(ALL)
  const [pndSkill, setPndSkill] = useState(ALL)

  // EF1: 문서 붙여넣기 → 추출 → 후보 승인 (자료 임포트의 `+` 로 펼친다)
  const [importText, setImportText] = useState('')
  const [pasteOpen, setPasteOpen] = useState(false)
  const [importHelp, setImportHelp] = useState(false)
  const [guideOpen, setGuideOpen] = useState(false)
  const [extractBusy, setExtractBusy] = useState(false)
  const [extractErr, setExtractErr] = useState<string | null>(null)

  /*
   * 업로드 **아이콘은 하나**(요청)지만 input 은 둘이어야 한다 — `webkitdirectory` 가 붙은
   * input 은 대화상자가 디렉터리 선택기로 바뀌어 **파일 낱개를 고를 수 없다**(반대도 마찬가지).
   * 2026-08-01 1차 수정에서 파일 input 을 아예 없앴다가 "개별 파일 선택이 안 된다" 보고를
   * 받았다 → 아이콘 하나를 누르면 파일/폴더를 고르는 작은 메뉴를 연다.
   */
  const fileRef = useRef<HTMLInputElement>(null)
  const dirRef = useRef<HTMLInputElement>(null)
  const [pickOpen, setPickOpen] = useState(false)
  /** 임포트 분해 트리 — "파일 올리자마자" 보이는 게 목적이라 기본 펼침(2026-08-01 요청). */
  const [treeOpen, setTreeOpen] = useState(true)
  /** 지금까지 담은 파일 — 폴더를 여러 번 골라 **합칠** 수 있어야 하므로 누적한다. */
  const [picked, setPicked] = useState<File[]>([])
  const [dragOver, setDragOver] = useState(false)
  const [ingest, setIngest] = useState<IngestResult | null>(null)
  const [ingestBusy, setIngestBusy] = useState<string | null>(null)
  const [sentStat, setSentStat] = useState<{ sent: number; total: number } | null>(null)
  const [metricInput, setMetricInput] = useState<Record<string, string>>({})
  /** 자동 추출 진행률 — 클러스터 1개당 Solar 1콜이라 몇 분씩 걸린다. */
  const [extractProg, setExtractProg] = useState<{ done: number; total: number } | null>(null)

  /**
   * 새로고침 후 복원 — 저장된 **경험·부품**을 읽어 목록을 되살린다.
   * 본문·경로는 DB에 없으므로 목록만 보인다(추출에는 폴더 재선택 필요).
   * STAR 후보는 `rd_cards`의 `pending` 으로 이미 남아 있다.
   */
  useEffect(() => {
    if (!user || ingest) return
    let alive = true
    ;(async () => {
      try {
        setIngestBusy('저장된 경험·부품을 불러오는 중...')
        const [exps, frags] = await Promise.all([listExperiences(), listFragments()])
        if (!alive || (exps.length === 0 && frags.length === 0)) return
        // ⚠️ 이 조회 중에 사용자가 폴더를 임포트했을 수 있다. 그때 복원본으로 덮으면
        //    본문(records)이 사라져 추출이 막힌다 — 비어 있을 때만 채운다.
        setIngest((prev) => prev ?? restoreView(exps, frags))
      } catch (e) {
        if (alive) setExtractErr(friendlyError(e))
      } finally {
        if (alive) setIngestBusy(null)
      }
    })()
    return () => {
      alive = false
    }
    // 최초 1회만 — 임포트로 상태가 생기면 다시 돌 필요가 없다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user])

  /*
   * 2026-08-01: 임포트는 **1단계(업로드·로컬 가공)까지만** 한다. 예전에는 선택 직후
   * 카드 없는 경험을 전부 자동 추출했는데, 그러면 첫 폴더를 고른 순간 경험 1개당 AI
   * 1콜(수 분)이 시작돼 **두 번째 폴더를 더 담을 수가 없다**. STAR 생성은 아래
   * `STAR 카드 만들기` 버튼(runClusterExtract)으로 사용자가 시작한다.
   *   const done = new Set((cards ?? []).map((c) => c.cluster_key).filter(Boolean) as string[])
   *   await runClusterExtract(res.clusters.filter((c) => !done.has(c.key)), res)
   */

  /**
   * 담긴 파일 누적 원본. `picked` state 의 클로저는 연속 드롭에서 낡을 수 있어
   * 합치기 기준은 ref 로 둔다(화면 표시는 state).
   */
  const pickedRef = useRef<File[]>([])

  /**
   * 고른/드롭한 파일을 기존 선택에 **합쳐** 다시 로컬 가공한다.
   *
   * 폴더 여러 개를 담는 두 경로: ① 폴더 선택을 여러 번(대화상자는 폴더 1개만 받는다)
   * ② 폴더 여러 개를 한 번에 드롭. 어느 쪽이든 같은 경로의 파일은 새 것으로 덮는다.
   * 클러스터링은 전체 코퍼스를 보고 하므로 **매번 합집합으로 다시 돌려야** 한다.
   */
  const addFiles = async (incoming: File[]) => {
    if (!user || incoming.length === 0 || ingestBusy || extractBusy) return
    const docs = incoming.filter((f) => /\.(md|txt)$/i.test(f.name))
    if (docs.length === 0) {
      setExtractErr('md·txt 파일이 없어요. 볼트 폴더나 md/txt 파일을 넣어 주세요.')
      return
    }
    setExtractErr(null)
    setSentStat(null)
    try {
      const merged = new Map(pickedRef.current.map((f) => [docPath(f), f]))
      for (const f of docs) merged.set(docPath(f), f)
      const files = [...merged.values()]
      pickedRef.current = files
      setPicked(files)

      setIngestBusy('로컬에서 읽고 마스킹하는 중...')
      const res = await runIngest(files)
      setIngest(res)

      // 저장하는 것은 경험·부품 요약뿐이다. 문서 본문·경로·원본 제목은 DB로 가지 않는다.
      setIngestBusy('경험·부품 목록을 저장하는 중...')
      await saveExperiences(toExperienceRows(res, user.id))
      await saveFragments(toFragmentRows(res, user.id))
    } catch (e) {
      setExtractErr(friendlyError(e))
    } finally {
      setIngestBusy(null)
    }
  }

  /**
   * 담은 파일을 비운다 — 잘못된 폴더를 담았을 때 새로고침 없이 처음부터 하려면 필요하다.
   * 가공 결과(`ingest`)까지 같이 지운다. 파일 없이 결과만 남기면 화면의 문서 수와
   * 실제 담긴 본문이 어긋나 추출이 조용히 실패한다. 이미 저장된 카드는 그대로 남는다.
   */
  const clearPicked = () => {
    pickedRef.current = []
    setPicked([])
    setIngest(null)
    setSentStat(null)
    setExtractErr(null)
  }

  /**
   * 고른 경험(클러스터)에서: 로컬 검색 → 발췌만 EF1로 전송 → STAR 후보 저장.
   * `src` 는 방금 임포트한 결과 — `setIngest` 직후에는 state 가 아직 옛 값이라 넘겨받는다.
   */
  const runClusterExtract = async (targets: Cluster[], src?: IngestResult) => {
    const view = src ?? ingest
    if (!view || targets.length === 0) return
    setExtractBusy(true)
    setExtractErr(null)
    setExtractProg({ done: 0, total: targets.length })
    let sent = 0
    let total = 0
    // 결과를 사람이 읽을 수 있게 모은다 — 실패·0장을 화면에서 바로 알 수 있어야 한다.
    const notes: string[] = []

    for (const c of targets) {
      const { passages, stats } = retrieveForCluster(c, view.byPath)
      sent += stats.sentChars
      total += stats.totalChars
      // 서버로 나가는 문서 신원은 **비가역 해시**뿐이다(경로·파일명 아님).
      const payload = passages
        .map((p) => ({
          ref: view.hashByPath.get(p.path),
          date: p.date,
          text: p.text,
        }))
        .filter((p) => p.ref && p.text.trim())
      if (payload.length === 0) {
        // 본문은 DB에 두지 않으므로, 새로고침 후에는 폴더를 다시 선택해야 발췌를 만들 수 있다.
        notes.push(`${c.label}: 본문이 로컬에 없어요 — 위에서 볼트 폴더를 다시 선택해 주세요`)
        setExtractProg((p) => (p ? { ...p, done: p.done + 1 } : p))
        continue
      }
      try {
        const res = await extractFromCluster(
          {
            label: c.label,
            project: c.project ?? undefined,
            period: c.period,
            kind: c.kind,
            tech_tags: c.techTags,
            competency_tags: c.competencyTags,
            markers: c.markers,
            metric_candidates: c.metricCandidates,
            cluster_key: c.key,
          },
          payload,
        )
        // 결과는 곧바로 `pending` 카드로 저장한다 — 메모리에만 두면 새로고침에 Solar
        // 호출 비용이 날아간다. 승인은 status 를 approved 로 바꾸는 일이다.
        for (const card of res.cards) {
          const saved = await saveCandidate(card)
          setSelId(saved.id) // 방금 만든 카드를 바로 펼쳐 보여준다
        }
        if (res.cards.length === 0) notes.push(`${c.label}: ${res.note ?? '카드 0장'}`)
      } catch (e) {
        notes.push(`${c.label}: ${friendlyError(e)}`)
      }
      setExtractProg((p) => (p ? { ...p, done: p.done + 1 } : p))
    }

    setSentStat({ sent, total })
    setExtractErr(notes.length > 0 ? notes.join('\n') : null)
    setExtractBusy(false)
    setExtractProg(null)
  }

  const runExtract = async () => {
    if (!importText.trim() || !user) return
    setExtractBusy(true)
    setExtractErr(null)
    try {
      // 붙여넣은 텍스트도 DB에 저장하지 않는다 — 메모리에서 발췌 1개로 만들어 바로 보낸다.
      const text = importText.trim()
      const res = await extractFromCluster(
        { label: '붙여넣은 기록', cluster_key: 'paste' },
        [{ ref: 'paste', date: null, text }],
      )
      for (const card of res.cards) await saveCandidate(card)
      if (res.cards.length === 0)
        setExtractErr(res.note ?? '추출된 카드가 없어요. 내용을 더 구체적으로 넣어보세요.')
    } catch (e) {
      setExtractErr(e instanceof Error ? e.message : '추출에 실패했어요.')
    } finally {
      setExtractBusy(false)
    }
  }

  /** 추출 결과를 검토 대기(`pending`) 카드로 저장한다. */
  const saveCandidate = (c: CardCandidate) =>
    createCard.mutateAsync({
      title: c.title,
      period: c.period,
      star_s: c.star_s,
      star_t: c.star_t,
      star_a: c.star_a,
      result_metric: c.result_metric,
      result_narrative: c.result_narrative,
      skill_tags: c.skill_tags,
      competency_tags: c.competency_tags,
      source_quote: c.source_quote,
      needs_metric: c.needs_metric,
      source_refs: c.source_refs,
      cluster_key: c.cluster_key,
      evidence: c.evidence,
      interview_question: c.interview_question,
    })

  /** 검토 완료 → 승인. 수치를 채웠으면 먼저 확정한다. */
  const approvePending = async (card: Card) => {
    const filled = (metricInput[card.id] ?? '').trim()
    if (filled) await setMetric.mutateAsync({ id: card.id, metric: filled })
    await approveCard.mutateAsync(card.id)
    setMetricInput((prev) => {
      const next = { ...prev }
      delete next[card.id]
      return next
    })
  }


  const list = cards ?? []

  /*
   * 2026-07-29: 목록은 **카드만** 담는다. 클러스터(미추출)를 섞어 보여주던 코드는 아래.
   *   const items: CardItem[] = [
   *     ...(ingest?.clusters ?? []).map((cl) => { ... draft or card ... }),
   *     ...list.filter((c) => !c.cluster_key || ...).map((c) => ({ kind: 'card', card: c })),
   *   ]
   */
  const clusterByKey = new Map((ingest?.clusters ?? []).map((cl) => [cl.key, cl]))
  const cardByCluster = new Map(
    list.filter((c) => c.cluster_key).map((c) => [c.cluster_key as string, c]),
  )

  const approvedAll = list.filter((c) => c.status === 'approved')
  const pendingAll = list.filter((c) => c.status === 'pending')
  const pendingCount = pendingAll.length
  const approvedCount = approvedAll.length

  /** 필터 후보 — 그 섹션에 실제로 있는 값만 고를 수 있게 한다. */
  const optionsOf = (src: Card[]) => ({
    projects: [...new Set(src.map((c) => projectOf(c, clusterByKey)))].sort(),
    skills: [...new Set(src.flatMap((c) => c.skill_tags))].sort(),
  })
  const apvOpts = optionsOf(approvedAll)
  const pndOpts = optionsOf(pendingAll)
  const approvedCards = filterCards(approvedAll, clusterByKey, apvProject, apvSkill)
  const pendingCards = filterCards(pendingAll, clusterByKey, pndProject, pndSkill)

  const selected = list.find((c) => c.id === selId) ?? pendingAll[0] ?? approvedAll[0] ?? null
  /** 아직 STAR 가 없는 경험(추출 실패·중단분). 폴더를 다시 골라 재시도할 수 있다. */
  const missing = (ingest?.clusters ?? []).filter((cl) => !cardByCluster.has(cl.key))

  /*
   * 임포트 분해(트리) 값.
   *
   * `stats.files` 를 쓰지 않는다 — 임포트 직후에는 `records.length`(전체 문서)지만
   * 복원 상태에서는 **경험의 doc_count 합**이라(`pipeline.ts` 참조) 같은 라벨이 다른 것을
   * 센다. 실측 사례: 265건을 넣었는데 새로고침 뒤 `문서 145`(경험 몫만)로 보였다.
   * 문서는 경험 아니면 부품 **한쪽에만** 들어가므로(`cluster.ts` 채택/보류 분기)
   * 둘을 더한 값이 두 상태에서 모두 전체 문서 수가 된다.
   */
  const clusteredDocs = (ingest?.clusters ?? []).reduce((s, c) => s + c.members.length, 0)
  const salvagedDocs = (ingest?.salvage ?? []).reduce((s, g) => s + g.files.length, 0)
  const totalDocs = clusteredDocs + salvagedDocs
  const troubleshootCount = (ingest?.clusters ?? []).filter((c) => c.kind === 'troubleshoot').length

  /** 담긴 파일의 최상위 폴더 — 폴더를 몇 개 합쳤는지 사용자가 확인할 수 있어야 한다. */
  const pickedPaths = picked.map(docPath)
  const pickedFolders = [
    ...new Set(pickedPaths.filter((p) => p.includes('/')).map((p) => p.split('/')[0])),
  ]
  const pickedLoose = pickedPaths.filter((p) => !p.includes('/')).length

  /** 상단 파이프라인 5단계 중 현재 위치. */
  const activeStep = pendingCount > 0 ? 4 : ingest ? 2 : 0

  /**
   * DB에서 복원한 상태(`restoreView`)는 목록만 있고 본문·경로가 없다 → 추출 불가.
   * `records.every(...)` 로 판정하면 **빈 배열에서 참**이 되어 갓 임포트한 상태까지
   * 막아버린다. "본문을 가진 문서가 하나라도 있는가"로 뒤집어 본다.
   */
  const hasLocalText = !!ingest && ingest.records.some((r) => r.signals.clean.length > 0)
  const needsFolder = !!ingest && !hasLocalText
  /** 복원된 목록인지(파일명이 없고 해시만 있다). */
  const restored = !!ingest && ingest.records.length === 0

  /** 상세의 `수정` — 현재 값을 폼에 담아 편집 모드로 들어간다. */
  const startEdit = (card: Card) => {
    setEditId(card.id)
    setEditForm({
      title: card.title,
      period: card.period ?? '',
      star_s: card.star_s ?? '',
      star_t: card.star_t ?? '',
      star_a: card.star_a ?? '',
      result: card.result_narrative ?? '',
      tags: card.skill_tags.join(', '),
    })
  }

  const saveEdit = async () => {
    if (!editId || !editForm.title.trim()) return
    await editCard.mutateAsync({
      id: editId,
      patch: {
        title: editForm.title.trim(),
        period: editForm.period.trim() || null,
        star_s: editForm.star_s.trim() || null,
        star_t: editForm.star_t.trim() || null,
        star_a: editForm.star_a.trim() || null,
        result_narrative: editForm.result.trim() || null,
        skill_tags: editForm.tags
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
      },
    })
    setEditId(null)
  }

  const resetForm = () => {
    setForm(EMPTY_FORM)
    setAdding(false)
  }
  const submitCard = () => {
    if (!form.title.trim()) return
    createCard.mutate(
      {
        title: form.title.trim(),
        period: form.period.trim() || null,
        star_s: form.star_s.trim() || null,
        star_t: form.star_t.trim() || null,
        star_a: form.star_a.trim() || null,
        result_metric: null,
        result_narrative: form.result.trim() || null,
        skill_tags: form.tags
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
        competency_tags: [],
      },
      {
        onSuccess: (c) => {
          resetForm()
          setSelId(c.id)
        },
      },
    )
  }

  const inputCls =
    'w-full h-9 border border-[#e0dccf] rounded-lg bg-white px-3 text-[13px] text-ink outline-none focus:border-brand'

  return (
    <div className="px-[30px] pt-[6px] pb-[34px]">
      {/* hero */}
      <div className="flex items-start justify-between gap-6 px-1 pt-[22px] pb-5">
        <div>
          <div className="flex items-center gap-[9px]">
            <h1 className="m-0 text-[32px] font-extrabold tracking-[-1px] text-heading">
              경험카드 관리
            </h1>
            <span className="text-[#b3b0a5]">
              <Icon name="info" />
            </span>
          </div>
          <p className="mt-3 text-[15px] text-[#7c7a70]">
            문서를 기반으로 나만의 경험을 STAR 카드로 정리하고 승인하세요.
          </p>
        </div>
        <button
          onClick={() => setGuideOpen((v) => !v)}
          className={cn(
            'flex items-center gap-2 h-[42px] px-[18px] border rounded-[10px] text-[13px] font-semibold cursor-pointer',
            guideOpen
              ? 'border-brand bg-[#eef2e8] text-brand'
              : 'border-[#e0dccf] bg-white text-[#4a483f] hover:bg-[#f3f1ea]',
          )}
        >
          <Icon name="guide" />
          가이드 보기
        </button>
      </div>

      {/* 파이프라인 5단계는 상시 노출할 정보가 아니라 설명이다 → 가이드로 접어둔다. */}
      {guideOpen && (
        <Section className="p-5 mb-5">
          <h2 className="m-0 mb-4 text-base font-bold text-heading">처리 단계</h2>
          <div className="flex items-center gap-1">
            {pipelineSteps.map((p, i) => (
              <div key={p.title} className="flex items-center gap-1 flex-1 min-w-0">
                <div
                  className={cn(
                    'flex-1 min-w-0 flex items-center gap-[11px] px-[15px] py-[14px] rounded-[12px] border-[1.5px]',
                    i <= activeStep ? 'border-brand bg-[#eef2e8]' : 'border-card bg-white',
                  )}
                >
                  <span
                    className={cn(
                      'w-[38px] h-[38px] flex-none rounded-[10px] grid place-items-center',
                      i <= activeStep ? 'text-brand bg-[#dbe4ce]' : 'text-[#7c9b7f] bg-[#f1f4ee]',
                    )}
                  >
                    <Icon name={p.icon} />
                  </span>
                  <div className="min-w-0">
                    <div className="text-[13px] font-bold text-heading whitespace-nowrap">
                      {p.title}
                    </div>
                    <div className="text-[10.5px] text-[#8a877d] whitespace-nowrap mt-[2px]">
                      {p.sub}
                    </div>
                    {/* 어디서 도는 단계인지 — 이 화면의 핵심 주장이 "원문은 안 나간다"이다. */}
                    <div className="text-[9.5px] font-semibold text-[#7c9b7f] whitespace-nowrap mt-[3px]">
                      {p.where}
                    </div>
                  </div>
                </div>
                {i < pipelineSteps.length - 1 && (
                  <span className="flex-none text-[#c4c1b5] flex">
                    <Icon name="chevR" />
                  </span>
                )}
              </div>
            ))}
          </div>
          {/* 2026-08-03: 단계 번호가 위 카드와 어긋나 있었다(카드 5번은 '검토 & 승인'인데
              "5단계에서 Solar 에 보낸다"고 적혀 있었다). 새 5칸 기준으로 다시 썼다.
              원본:
              1~4단계는 <b>내 브라우저에서만</b> 처리됩니다(네트워크 호출 0회). 5단계에서 Solar에
              보내는 것은 검색으로 고른 <b>발췌 일부</b>뿐이고, DB에는 경험·부품 요약과 STAR 카드만
              남습니다 — 볼트 원문과 파일 경로는 저장되지 않습니다. */}
          <p className="mt-4 mb-0 text-[12.5px] text-[#6a675e] leading-[1.7]">
            1~3단계와 <b>4단계의 발췌 검색까지</b> 내 브라우저에서 끝납니다 — 여기까지 LLM 호출은
            0회입니다. Solar 를 부르는 것은 4단계의 마지막 <b>1콜</b>뿐이고, 그때 나가는 것은 검색으로
            고른 <b>발췌 일부</b>입니다. Solar 가 하는 일은 추론이 아니라 그 발췌를 상황·임무·행동·결과
            네 칸으로 <b>재배열</b>하는 것입니다. DB에는 경험·부품 요약과 STAR 카드만 남고, 볼트 원문과
            파일 경로는 저장되지 않습니다(경로는 복원 불가능한 해시 16자로만).
          </p>
        </Section>
      )}

      {/*
        자료 임포트 — 업로드 컨트롤은 **아이콘 하나**. 섹션 전체가 드롭존이다.
        2026-08-01: `파일 선택`·`폴더 선택` 두 버튼이던 것을 하나로 합쳤다(요청).
        낱개 파일도 여기에 끌어다 놓으면 된다 — 원본 두 버튼은 아래 주석에 남긴다.
          <button onClick={() => fileRef.current?.click()} ...>파일 선택</button>
          <button onClick={() => dirRef.current?.click()} ...>폴더 선택</button>
          <input ref={fileRef} type="file" multiple accept=".md,.txt" ... />
      */}
      <Section
        className={cn('p-4 mb-5', dragOver && 'border-brand bg-[#f6f9f2]')}
        onDragOver={(e) => {
          e.preventDefault()
          if (!ingestBusy && !extractBusy) setDragOver(true)
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDragOver(false)
          // 폴더 여러 개를 한 번에 받는 유일한 경로 — 대화상자는 폴더 1개만 준다.
          void filesFromDrop(e.dataTransfer).then(addFiles)
        }}
      >
        <div className="flex items-center gap-4">
          <div className="relative flex-none">
            <button
              onClick={() => setPickOpen((v) => !v)}
              disabled={!!ingestBusy || extractBusy}
              aria-expanded={pickOpen}
              className="flex items-center gap-[8px] h-[44px] px-[16px] rounded-[10px] bg-brand text-white text-[13.5px] font-bold cursor-pointer hover:bg-brand-dark disabled:opacity-60"
            >
              <Icon name="upload" size={18} />
              {/* 복원된 목록은 본문이 없어 재선택이 필요하다 — 버튼 문구로 알려준다 */}
              {picked.length > 0 ? '자료 더 담기' : needsFolder ? '자료 다시 담기' : '자료 담기'}
              <Icon name="chevDown" size={14} />
            </button>
            {pickOpen && (
              <div className="absolute left-0 top-[50px] z-10 w-[280px] p-[6px] rounded-[10px] border border-card bg-white shadow-[0_6px_18px_rgba(0,0,0,.08)]">
                <button
                  onClick={() => {
                    fileRef.current?.click()
                    setPickOpen(false)
                  }}
                  className="w-full flex items-center gap-[9px] h-9 px-[10px] rounded-[8px] bg-white text-[12.5px] font-semibold text-[#5a5647] text-left cursor-pointer hover:bg-[#f3f1ea]"
                >
                  <Icon name="file" size={15} />
                  파일 선택 <span className="font-normal text-faint">md·txt, 여러 개 가능</span>
                </button>
                <button
                  onClick={() => {
                    dirRef.current?.click()
                    setPickOpen(false)
                  }}
                  className="w-full flex items-center gap-[9px] h-9 px-[10px] rounded-[8px] bg-white text-[12.5px] font-semibold text-[#5a5647] text-left cursor-pointer hover:bg-[#f3f1ea]"
                >
                  <Icon name="folder" size={15} />
                  폴더 선택 <span className="font-normal text-faint">하위 폴더까지 전부</span>
                </button>
                <p className="m-0 px-[10px] py-2 text-[11.5px] text-faint leading-[1.6] border-t border-[#efece2]">
                  브라우저 대화상자는 <b>폴더를 한 번에 하나만</b> 줍니다. 여러 폴더는 이
                  버튼을 다시 눌러 담거나(합쳐집니다), 폴더 여러 개를 이 영역에 <b>끌어다
                  놓으세요</b>.
                </p>
              </div>
            )}
          </div>
          <input
            ref={fileRef}
            type="file"
            multiple
            accept=".md,.txt"
            className="hidden"
            onChange={(e) => {
              void addFiles(Array.from(e.target.files ?? []))
              e.target.value = ''
            }}
          />
          <input
            ref={dirRef}
            type="file"
            multiple
            // 폴더 대화상자에는 accept 를 붙이지 않는다 — 걸러내기는 `addFiles` 가 한다.
            // @ts-expect-error 비표준 속성이지만 크로미움·사파리에서 폴더 선택에 필요
            webkitdirectory=""
            className="hidden"
            onChange={(e) => {
              void addFiles(Array.from(e.target.files ?? []))
              // 같은 폴더를 다시 골라도 change 가 오게 비운다(누적이므로 재선택이 잦다).
              e.target.value = ''
            }}
          />

          {/* 설명은 상시 노출하지 않고 ? 로 접는다 */}
          <button
            onClick={() => setImportHelp((v) => !v)}
            title="임포트 설명"
            aria-label="임포트 설명"
            aria-expanded={importHelp}
            className={cn(
              'w-[26px] h-[26px] flex-none grid place-items-center rounded-full border cursor-pointer text-[12px] font-bold',
              importHelp
                ? 'border-brand bg-[#eef2e8] text-brand'
                : 'border-[#e0dccf] bg-white text-[#8a877d] hover:bg-[#f3f1ea]',
            )}
          >
            ?
          </button>

          {/* 붙여넣기(보조 수단) */}
          <button
            onClick={() => setPasteOpen((v) => !v)}
            title="텍스트 붙여넣어 카드 만들기"
            aria-label="텍스트 붙여넣어 카드 만들기"
            aria-expanded={pasteOpen}
            className={cn(
              'w-[26px] h-[26px] flex-none grid place-items-center rounded-lg border cursor-pointer',
              pasteOpen
                ? 'border-brand bg-[#eef2e8] text-brand'
                : 'border-[#e0dccf] bg-white text-[#8a877d] hover:bg-[#f3f1ea]',
            )}
          >
            <Icon name={pasteOpen ? 'close' : 'plus'} size={14} />
          </button>

          <div className="w-px h-8 flex-none bg-[#e6e2d6]" />

          {/* 결과는 같은 줄 오른쪽에 — 진행 중이면 진행 상황이 우선이다 */}
          {ingestBusy || extractProg ? (
            <div className="text-[12.5px] text-[#4a483f] min-w-0">
              {ingestBusy ??
                `STAR 만드는 중... ${extractProg!.done}/${extractProg!.total} (경험 1개당 AI 호출 1회)`}
            </div>
          ) : !ingest ? (
            <div className="text-[12.5px] text-faint min-w-0">
              폴더를 고르거나, <b>파일·폴더를 여기로 끌어다 놓으세요</b> — 폴더는 여러 번 담을 수
              있고 한 번에 여러 개를 놓아도 됩니다.
            </div>
          ) : (
            <div className="flex items-center gap-x-5 gap-y-1 flex-wrap min-w-0 text-[12.5px] text-[#4a483f]">
              {/* 폴더를 합쳐 담는 기능이므로 "지금 무엇이 담겼는지"를 먼저 보여준다 */}
              {(pickedFolders.length > 0 || pickedLoose > 0) && (
                <span
                  className="flex items-center gap-[5px] min-w-0"
                  title={[...pickedFolders, pickedLoose > 0 ? `낱개 파일 ${pickedLoose}` : '']
                    .filter(Boolean)
                    .join('\n')}
                >
                  <Icon name="folder" size={13} />
                  {pickedFolders.length > 0 && (
                    <>
                      폴더 <b>{pickedFolders.length}</b>
                    </>
                  )}
                  {pickedLoose > 0 && (
                    <>
                      {pickedFolders.length > 0 && ' · '}파일 <b>{pickedLoose}</b>
                    </>
                  )}
                  <button
                    onClick={clearPicked}
                    disabled={!!ingestBusy || extractBusy}
                    title="담은 파일 비우기"
                    className="ml-[3px] w-[18px] h-[18px] grid place-items-center rounded border border-[#e0dccf] bg-white text-[#8a877d] cursor-pointer hover:bg-[#f3f1ea] disabled:opacity-60"
                  >
                    <Icon name="close" size={11} />
                  </button>
                </span>
              )}
              {/* `stats.files` 대신 실측 합(totalDocs) — 위 주석 참조 */}
              <span>
                문서 <b>{totalDocs}</b>
              </span>
              <span>
                경험 <b>{ingest.clusters.length}</b>
              </span>
              <span>
                부품 <b>{ingest.stats.salvaged}</b>
              </span>
              {/*
                2026-08-01: `에러 기록 N` 칩 제거(요청) — 화면에서 부품 쪽으로 합친다.
                더하지 않는 이유: 별도 분류가 아니라 **문서의 속성**이라 이미 경험·부품에
                포함돼 있다(`clustered + salvaged = 전체`). 더하면 같은 문서를 두 번 센다.
                DB·태그(`markers`)와 트러블슈팅 판정은 그대로 둔다 — 표시만 뺀 것이다.
                  {ingest.stats.withError > 0 && (
                    <span>에러 기록 <b>{ingest.stats.withError}</b></span>
                  )}
              */}
              {ingest.maskSummary.length > 0 && (
                <span className="flex items-center gap-[5px] text-[#8a6d1f]">
                  <Icon name="shield" size={13} />
                  마스킹{' '}
                  <b>{ingest.maskSummary.reduce((s, m) => s + m.count, 0)}</b>
                  <span className="text-[11.5px] text-[#a8977a]">
                    ({ingest.maskSummary
                      .slice(0, 3)
                      .map((m) => `${MASK_LABELS[m.kind] ?? m.kind} ${m.count}`)
                      .join(' · ')})
                  </span>
                </span>
              )}
              {sentStat && sentStat.total > 0 && (
                <span className="text-[#5a7a5f]">
                  전송 <b>{((sentStat.sent / sentStat.total) * 100).toFixed(0)}%</b>
                </span>
              )}
              {/*
                STAR 가 없는 경험을 추출한다. 2026-08-01부터 임포트가 자동으로 돌리지
                않으므로(폴더 여러 개를 담는 동안 AI 호출이 시작되면 안 된다) 이 버튼이
                2단계 이후의 **시작 지점**이다 → 눈에 띄게 둔다.
              */}
              {missing.length > 0 && (
                <button
                  onClick={() => void runClusterExtract(missing)}
                  disabled={!!ingestBusy || extractBusy || needsFolder}
                  title={
                    needsFolder
                      ? '본문이 로컬에 없어요 — 폴더를 다시 선택하세요'
                      : '경험 1개당 AI 호출 1회가 나갑니다'
                  }
                  className="flex items-center gap-[5px] h-8 px-[12px] rounded-md bg-brand text-white text-[12px] font-bold cursor-pointer hover:bg-brand-dark disabled:opacity-60"
                >
                  <Icon name="rag" size={13} />
                  STAR 카드 만들기 {missing.length}
                </button>
              )}
            </div>
          )}
        </div>

        {/*
          임포트 분해 트리 — 문서가 경험·부품으로 어떻게 갈렸는지 올리자마자 보인다.
          숫자는 전부 `clusters`·`salvage` 실측이라 임포트 직후와 복원 후가 같다.
        */}
        {ingest && !ingestBusy && totalDocs > 0 && (
          <div className="mt-3 p-3 rounded-lg bg-[#faf9f4] border border-[#e6e2d6] text-[12px] text-[#5a5647]">
            <div className="flex items-center gap-2">
              <span className="text-[12.5px] font-bold text-heading">
                문서 <span className="text-brand">{totalDocs}</span>건이 이렇게 나뉘었어요
              </span>
              <button
                onClick={() => setTreeOpen((v) => !v)}
                aria-expanded={treeOpen}
                className="ml-auto h-6 px-[9px] rounded-md border border-[#e0dccf] bg-white text-[11.5px] font-semibold text-[#8a877d] cursor-pointer hover:bg-[#f3f1ea]"
              >
                {treeOpen ? '접기' : '펼치기'}
              </button>
            </div>

            {treeOpen && (
              <div className="mt-[6px]">
                <TreeRow
                  pipe="├─"
                  label="경험 · 주제로 묶임"
                  count={ingest.clusters.length}
                  unit="개"
                  note={`문서 ${clusteredDocs}건`}
                  strong
                />
                {troubleshootCount > 0 && (
                  <TreeRow
                    pipe="│  ├─"
                    label="문제해결 기록"
                    count={troubleshootCount}
                    unit="개"
                    note="문제 + 해결이 함께 있는 경험"
                  />
                )}
                <TreeRow
                  pipe="│  └─"
                  label="그 외 주제"
                  count={ingest.clusters.length - troubleshootCount}
                  unit="개"
                />
                <TreeRow
                  pipe="└─"
                  label="부품 · 카드로 만들기엔 재료가 얇음"
                  count={salvagedDocs}
                  unit="건"
                  note={`${ingest.salvage.length}개 사유`}
                  strong
                />
                {ingest.salvage.map((g, i) => (
                  <TreeRow
                    key={g.reason}
                    pipe={i === ingest.salvage.length - 1 ? '   └─' : '   ├─'}
                    label={g.reason}
                    count={g.files.length}
                    unit="건"
                  />
                ))}
                <p className="m-0 mt-2 pt-2 border-t border-[#efece2] text-[11.5px] text-faint leading-[1.6]">
                  문서 하나는 <b>경험 아니면 부품 한쪽에만</b> 들어갑니다 — {clusteredDocs} +{' '}
                  {salvagedDocs} = {totalDocs}건.
                </p>
              </div>
            )}
          </div>
        )}

        {importHelp && (
          <div className="mt-3 p-3 rounded-lg bg-[#faf9f4] border border-[#e6e2d6] text-[12px] text-[#5a5647] leading-[1.75]">
            <b>폴더 선택</b>으로 볼트 폴더를 통째로 담습니다. 대화상자는 폴더를 한 번에 하나만
            주므로, <b>여러 폴더는 버튼을 여러 번 눌러 담거나</b> 이 영역에 폴더 여러 개를 한꺼번에{' '}
            <b>끌어다 놓으세요</b>(낱개 md·txt 파일도 끌어다 놓으면 됩니다). 담을 때마다 전체를
            다시 묶으므로 순서는 상관없습니다.
            <br />
            읽기·마스킹·주제 분류가 전부 이 브라우저에서 끝납니다. 브라우저가
            “업로드하시겠습니까?”라고 묻지만 이 단계에서 전송되는 건 <b>없습니다</b> —
            첨부(png·hwp 등)는 읽지도 않고 md/txt만 읽습니다. AI 호출은 담기가 끝난 뒤{' '}
            <b>`STAR 카드 만들기`</b>를 눌러야 시작됩니다.
            <br />
            저장되는 것은 <b>경험·부품 요약과 STAR 카드</b>뿐이고, 볼트 원문·파일 경로·문서 제목은
            DB에 넣지 않습니다. 그래서 새로고침 뒤 <b>새 추출을 하려면 폴더를 다시 골라야</b>
            합니다(목록은 그대로 남습니다).
          </div>
        )}

        {pasteOpen && (
          <div className="mt-3">
            <textarea
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              placeholder="이력·경험이 담긴 md/텍스트를 붙여넣으세요. 저장하지 않고 발췌만 보내 STAR 후보를 만듭니다."
              rows={4}
              className="w-full border border-[#e0dccf] rounded-[10px] bg-white px-3 py-2 text-[12.5px] text-ink outline-none focus:border-brand resize-none"
            />
            <button
              onClick={runExtract}
              disabled={extractBusy || !importText.trim()}
              className="mt-2 flex items-center gap-[6px] h-9 px-4 rounded-lg bg-brand text-white text-[13px] font-bold cursor-pointer hover:bg-brand-dark disabled:opacity-60"
            >
              <Icon name="rag" size={16} />
              {extractBusy ? '추출 중...' : 'AI로 카드 추출'}
            </button>
          </div>
        )}
      </Section>


      {/* 왼쪽: 승인완료 → 검토 대기 두 목록(각각 프로젝트·스킬 필터) · 오른쪽: 상세(편집·삭제·승인) */}
      <div className="grid grid-cols-[1.02fr_0.98fr] gap-5 items-start">
        <div className="flex flex-col gap-5 min-w-0">
          {/* ── 승인완료 ── 확정된 카드만. 프로젝트·스킬로 걸러 본다 */}
          <Section className="p-5">
            <div className="flex items-center gap-[9px] mb-4 flex-wrap">
              <h2 className="m-0 text-base font-bold text-heading">승인완료</h2>
              <span className="text-[11px] font-semibold text-[#3a5a40] bg-[#e6efe1] px-2 py-[2px] rounded-md">
                {approvedCards.length}
                {approvedCards.length !== approvedCount && ` / ${approvedCount}`}
              </span>
              <div className="flex-1" />
              <span className="text-[#b3b0a5] flex">
                <Icon name="funnel" size={14} />
              </span>
              <FilterSelect
                label="프로젝트"
                value={apvProject}
                options={apvOpts.projects}
                onChange={setApvProject}
              />
              <FilterSelect
                label="스킬"
                value={apvSkill}
                options={apvOpts.skills}
                onChange={setApvSkill}
              />
            </div>

            {isLoading ? (
              <div className="text-[12.5px] text-faint py-8 text-center">불러오는 중...</div>
            ) : approvedCards.length === 0 ? (
              <div className="text-[12.5px] text-faint py-8 text-center">
                {approvedCount === 0
                  ? '승인한 카드가 아직 없어요. 아래 검토 대기에서 확인하고 승인하세요.'
                  : '이 조건에 맞는 카드가 없어요.'}
              </div>
            ) : (
              <div className="flex gap-[11px] overflow-x-auto pb-1 min-w-0">
                {approvedCards.map((c) => (
                  <CardTile
                    key={c.id}
                    card={c}
                    selected={selected?.id === c.id}
                    onClick={() => {
                      setSelId(c.id)
                      setEditId(null)
                    }}
                  />
                ))}
              </div>
            )}
          </Section>

          {/* ── 검토 대기 ── 보류 섹션이 있던 자리. 삭제·편집·승인을 여기서 한다 */}
          <Section className="p-5">
            <div className="flex items-center gap-[9px] mb-4 flex-wrap">
              <h2 className="m-0 text-base font-bold text-heading">검토 대기</h2>
              <span className="text-[11px] font-semibold text-[#a07d2c] bg-[#faf1d8] px-2 py-[2px] rounded-md">
                {pendingCards.length}
                {pendingCards.length !== pendingCount && ` / ${pendingCount}`}
              </span>
              <button
                onClick={() => setAdding((v) => !v)}
                className="flex items-center gap-[5px] h-7 px-[10px] rounded-lg border border-[#e0dccf] bg-white text-[11.5px] font-semibold text-[#5a5647] cursor-pointer hover:bg-[#f3f1ea]"
              >
                <Icon name="plus" size={13} />
                카드 추가
              </button>
              <div className="flex-1" />
              <span className="text-[#b3b0a5] flex">
                <Icon name="funnel" size={14} />
              </span>
              <FilterSelect
                label="프로젝트"
                value={pndProject}
                options={pndOpts.projects}
                onChange={setPndProject}
              />
              <FilterSelect
                label="스킬"
                value={pndSkill}
                options={pndOpts.skills}
                onChange={setPndSkill}
              />
            </div>

            {isLoading ? (
              <div className="text-[12.5px] text-faint py-8 text-center">불러오는 중...</div>
            ) : pendingCards.length === 0 && !adding ? (
              <div className="text-[12.5px] text-faint py-8 text-center">
                {pendingCount === 0
                  ? '검토할 카드가 없어요. 위에서 파일이나 폴더를 넣으면 STAR 카드가 여기 쌓입니다.'
                  : '이 조건에 맞는 카드가 없어요.'}
              </div>
            ) : (
              pendingCards.length > 0 && (
                <div className="flex gap-[11px] overflow-x-auto pb-1 min-w-0">
                  {pendingCards.map((c) => (
                    <CardTile
                      key={c.id}
                      card={c}
                      selected={selected?.id === c.id}
                      onClick={() => {
                        setSelId(c.id)
                        setEditId(null)
                      }}
                    />
                  ))}
                </div>
              )
            )}

            {adding && (
              <div className="mt-3 border border-[#e0dccf] rounded-[11px] p-4 bg-[#faf9f4] flex flex-col gap-[10px]">
                <input
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="제목 (필수)"
                  className={inputCls}
                />
                <input
                  value={form.period}
                  onChange={(e) => setForm({ ...form, period: e.target.value })}
                  placeholder="기간 (예: 2024.01 ~ 2024.06)"
                  className={inputCls}
                />
                <input
                  value={form.star_s}
                  onChange={(e) => setForm({ ...form, star_s: e.target.value })}
                  placeholder="상황 (S)"
                  className={inputCls}
                />
                <input
                  value={form.star_t}
                  onChange={(e) => setForm({ ...form, star_t: e.target.value })}
                  placeholder="임무 (T)"
                  className={inputCls}
                />
                <input
                  value={form.star_a}
                  onChange={(e) => setForm({ ...form, star_a: e.target.value })}
                  placeholder="행동 (A)"
                  className={inputCls}
                />
                <input
                  value={form.result}
                  onChange={(e) => setForm({ ...form, result: e.target.value })}
                  placeholder="결과 (R)"
                  className={inputCls}
                />
                <input
                  value={form.tags}
                  onChange={(e) => setForm({ ...form, tags: e.target.value })}
                  placeholder="기술 태그 (쉼표로 구분)"
                  className={inputCls}
                />
                <div className="flex gap-2 justify-end">
                  <button
                    onClick={resetForm}
                    className="h-8 px-3 rounded-lg border border-[#e6e2d6] bg-white text-[12.5px] font-semibold text-[#5a5647] cursor-pointer hover:bg-[#f3f1ea]"
                  >
                    취소
                  </button>
                  <button
                    onClick={submitCard}
                    disabled={createCard.isPending}
                    className="h-8 px-3 rounded-lg bg-brand text-white text-[12.5px] font-semibold cursor-pointer hover:bg-brand-dark disabled:opacity-60"
                  >
                    {createCard.isPending ? '생성 중...' : '카드 생성'}
                  </button>
                </div>
              </div>
            )}
          </Section>

          {/* 보류 섹션 — SHOW_SALVAGE 로 꺼 둠(부품 적재 자체는 그대로 돈다) */}
          {SHOW_SALVAGE && (
          <Section className="p-5">
            <div className="flex items-baseline gap-2 mb-4">
              <h2 className="m-0 text-base font-bold text-heading">
                재료가 적어 보류된 내용
              </h2>
              <span className="text-xs text-[#8a877d]">
                삭제하지 않고 보관 — 메모를 덧붙이면 카드로 올릴 수 있어요
              </span>
            </div>
            {!ingest ? (
              <div className="text-[12.5px] text-faint py-6 text-center">
                폴더를 임포트하면 카드로 만들기 어려운 자료가 여기 모입니다.
              </div>
            ) : ingest.salvage.length === 0 ? (
              <div className="text-[12.5px] text-faint py-6 text-center">
                보류된 자료가 없어요.
              </div>
            ) : (
              <div className="grid grid-cols-4 gap-3 items-stretch">
                {/*
                  키는 부품의 실제 신원인 `사유+라벨` 로 잡는다. `프로젝트|사유` 였을 때
                  복원본은 project 가 null 이라 사유가 같은 그룹이 모두 같은 키가 됐고,
                  React 가 옛 항목과 새 항목을 섞어 렌더해 중복으로 보였다(2026-07-26).
                */}
                {ingest.salvage.slice(0, 8).map((s) => (
                  <div
                    key={`${s.reason}|${s.title}`}
                    className="flex flex-col border border-card rounded-[11px] p-[13px] bg-[#faf9f4]"
                  >
                    <div className="flex items-center gap-[7px] mb-[3px]">
                      <span className="text-[#5a7a5f] flex">
                        <Icon name="box" />
                      </span>
                      <span className="text-[12.5px] font-bold text-heading truncate">
                        {s.title}
                      </span>
                    </div>
                    <div className="text-[10.5px] text-[#9a978d] mb-[10px]">
                      {s.reason} · {s.files.length}개
                    </div>
                    {/*
                      복원된 목록에는 파일명이 없다 — DB에 경로를 저장하지 않으므로 `files` 는
                      비가역 해시다. 해시를 파일명처럼 늘어놓으면 읽을 수 없는 id 만 보인다.
                    */}
                    <div className="flex flex-col gap-[6px] flex-1">
                      {restored ? (
                        <div className="text-[10.5px] text-[#a8a599] leading-[1.6]">
                          파일명은 저장하지 않습니다(경로 대신 해시만 보관).
                          <br />
                          폴더를 다시 선택하면 어떤 파일인지 다시 보입니다.
                        </div>
                      ) : (
                        <>
                          {s.files.slice(0, 4).map((f) => (
                            <div
                              key={f}
                              className="flex items-center gap-[6px] text-[10.5px] text-[#5a5647]"
                            >
                              <span className="text-[#a8a599] flex">
                                <Icon name="fileSm" />
                              </span>
                              <span className="whitespace-nowrap overflow-hidden text-ellipsis">
                                {f.split('/').pop()}
                              </span>
                            </div>
                          ))}
                          {s.files.length > 4 && (
                            <div className="text-[10.5px] text-[#a8a599]">
                              … 외 {s.files.length - 4}개
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Section>
          )}
        </div>

        <div className="min-w-0">
          <Section className="p-[22px]">
            {/*
              2026-07-29: `미추출(draft)` 상세 분기 제거 — 목록에 미추출 타일이 없어지면서
              이 화면으로 들어올 길이 사라졌다(추출은 임포트 직후 자동, 실패분은 상단
              `STAR 미생성 N 다시 만들기`). 되살릴 때를 대비해 원본을 아래에 남긴다.
              JSX 안에서는 주석을 중첩할 수 없어 JS 블록 주석으로 옮겨 적는다.

              {draftCluster ? (
                <>
                  <div className="flex items-center justify-between gap-3 mb-2">
                    <div className="flex items-center gap-[9px] min-w-0">
                      <span className="... bg-[#efece2] text-[#8a877d] flex-none">미추출</span>
                      {draftCluster.kind === 'troubleshoot' && <span className="...">문제해결</span>}
                      <span className="text-[12px] text-[#8a877d]">
                        {draftCluster.period} · 문서 {draftCluster.members.length}건
                      </span>
                    </div>
                    <button
                      onClick={() => void runClusterExtract([draftCluster])}
                      disabled={extractBusy || needsFolder}
                      title={needsFolder ? '본문이 로컬에 없어요 — 폴더를 다시 선택하세요' : undefined}
                    >
                      <Icon name="rag" size={16} />
                      {extractBusy ? '추출 중...' : 'STAR 만들기'}
                    </button>
                  </div>
                  <h2>{draftCluster.label}</h2>
                  <p>아래 근거로 STAR 카드를 만듭니다. 만들기 전에는 Solar 로 아무것도 보내지 않습니다.</p>
                  {needsFolder && <div>본문이 로컬에 없습니다 — 위에서 볼트 폴더를 다시 선택하면 만들 수 있어요.</div>}
                  근거 문서 목록: draftCluster.sampleTitles / members.length 초과분 "… 외 N건"
                  발견된 에러: draftCluster.codeMarkers.slice(0, 3)
                  규모 후보: draftCluster.metricCandidates.slice(0, 6).join(' · ')
                  태그: [...draftCluster.techTags, ...draftCluster.competencyTags]
                </>
              ) : ...}
            */}
            {!selected ? (
              <div className="text-[13px] text-faint py-[120px] text-center">
                위 카드를 클릭하면 내용이 펼쳐집니다.
              </div>
            ) : (
              <>
                {/* 추출 결과 안내(실패·0장 사유). 어느 클러스터가 왜 안 됐는지 여기서 읽는다. */}
                {extractErr && (
                  <div className="mb-3 p-[10px] rounded-lg bg-[#fdf0ec] border border-[#f0d3c8] text-[12px] text-[#a8452c] whitespace-pre-line leading-[1.6]">
                    {extractErr}
                  </div>
                )}

                <div className="flex items-center justify-between gap-3 mb-2">
                  <div className="flex items-center gap-[10px] min-w-0">
                    <span className="text-[14px] font-extrabold text-brand">
                      {selected.id.slice(0, 8)}
                    </span>
                    <span
                      className="text-[10.5px] font-bold px-[9px] py-[3px] rounded-md flex-none"
                      style={{
                        background: STATUS[selected.status].bg,
                        color: STATUS[selected.status].fg,
                      }}
                    >
                      {STATUS[selected.status].label}
                    </span>
                    {selected.period && (
                      <span className="text-[12px] text-[#8a877d]">{selected.period}</span>
                    )}
                  </div>

                  {/* 검토 대기 카드는 여기서 승인/버리기를 결정한다 */}
                  {selected.status === 'pending' && (
                    <div className="flex items-center gap-[6px] flex-none">
                      <button
                        onClick={() => discardCard.mutate(selected.id)}
                        disabled={discardCard.isPending}
                        title="이 후보를 버립니다"
                        className="flex items-center gap-[4px] h-8 px-[10px] rounded-md border border-[#e0dccf] bg-white text-[12px] text-[#8a877d] cursor-pointer hover:bg-[#f3f1ea] disabled:opacity-60"
                      >
                        <Icon name="trash" size={13} />
                        버리기
                      </button>
                      <button
                        onClick={() => void approvePending(selected)}
                        disabled={approveCard.isPending || setMetric.isPending}
                        className="flex items-center gap-[5px] h-8 px-[13px] rounded-md bg-brand text-white text-[12px] font-bold cursor-pointer hover:bg-brand-dark disabled:opacity-60"
                      >
                        <Icon name="stamp" size={14} />
                        승인
                      </button>
                    </div>
                  )}
                </div>

                {/* 정량 보완 — 자료에 수치가 없으면 창작하지 않고 사용자에게 묻는다 */}
                {selected.needs_metric && (
                  <div className="mb-[14px] p-[11px] rounded-lg bg-[#fdf6ec] border border-[#f0e2c8]">
                    <div className="flex items-center gap-[5px] text-[12px] font-bold text-[#8a6d1f]">
                      <Icon name="tip" size={13} />
                      수치 확인 필요
                    </div>
                    {selected.interview_question && (
                      <div className="text-[12px] text-[#7a6a45] mt-1 leading-[1.55]">
                        {selected.interview_question}
                      </div>
                    )}
                    <input
                      value={metricInput[selected.id] ?? ''}
                      onChange={(e) =>
                        setMetricInput((prev) => ({ ...prev, [selected.id]: e.target.value }))
                      }
                      placeholder="예: 12만 건 · 3일 → 4시간"
                      className="mt-2 w-full h-8 border border-[#e0dccf] rounded-md bg-white px-[9px] text-[12px] text-ink outline-none focus:border-brand"
                    />
                    <div className="text-[10.5px] text-[#a8a599] mt-[5px]">
                      비워두면 “확인 필요”로 표시된 채 승인됩니다.
                    </div>
                  </div>
                )}

                {/* 편집 모드 — 제목·기간·STAR·기술 태그를 직접 고친다(상태는 그대로) */}
                {editId === selected.id ? (
                  <div className="border border-[#e0dccf] rounded-[11px] p-4 bg-[#faf9f4] flex flex-col gap-[10px] mb-[18px]">
                    <input
                      value={editForm.title}
                      onChange={(e) => setEditForm({ ...editForm, title: e.target.value })}
                      placeholder="제목 (필수)"
                      className={inputCls}
                    />
                    <input
                      value={editForm.period}
                      onChange={(e) => setEditForm({ ...editForm, period: e.target.value })}
                      placeholder="기간 (예: 2024.01 ~ 2024.06)"
                      className={inputCls}
                    />
                    {(
                      [
                        ['star_s', '상황 (S)'],
                        ['star_t', '임무 (T)'],
                        ['star_a', '행동 (A)'],
                        ['result', '결과 (R)'],
                      ] as const
                    ).map(([k, ph]) => (
                      <textarea
                        key={k}
                        value={editForm[k]}
                        onChange={(e) => setEditForm({ ...editForm, [k]: e.target.value })}
                        placeholder={ph}
                        rows={2}
                        className="w-full border border-[#e0dccf] rounded-lg bg-white px-3 py-2 text-[12.5px] text-ink outline-none focus:border-brand resize-none"
                      />
                    ))}
                    <input
                      value={editForm.tags}
                      onChange={(e) => setEditForm({ ...editForm, tags: e.target.value })}
                      placeholder="기술 태그 (쉼표로 구분)"
                      className={inputCls}
                    />
                    <div className="flex gap-2 justify-end">
                      <button
                        onClick={() => setEditId(null)}
                        className="h-8 px-3 rounded-lg border border-[#e6e2d6] bg-white text-[12.5px] font-semibold text-[#5a5647] cursor-pointer hover:bg-[#f3f1ea]"
                      >
                        취소
                      </button>
                      <button
                        onClick={() => void saveEdit()}
                        disabled={editCard.isPending || !editForm.title.trim()}
                        className="h-8 px-3 rounded-lg bg-brand text-white text-[12.5px] font-semibold cursor-pointer hover:bg-brand-dark disabled:opacity-60"
                      >
                        {editCard.isPending ? '저장 중...' : '저장'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <h2 className="m-0 text-[23px] font-extrabold text-heading tracking-[-.5px] leading-[1.3] mb-[18px]">
                    {selected.title}
                  </h2>
                )}

                {(selected.skill_tags.length > 0 ||
                  selected.competency_tags.length > 0) && (
                  <div className="flex flex-col gap-[9px] mb-[18px]">
                    {selected.skill_tags.length > 0 && (
                      <div className="flex items-center gap-[10px]">
                        <span className="text-xs font-bold text-[#8a877d] w-[58px] flex-none">
                          기술 태그
                        </span>
                        <div className="flex flex-wrap gap-[6px]">
                          {selected.skill_tags.map((t) => (
                            <span
                              key={t}
                              className="text-[11.5px] font-semibold text-brand bg-[#eef2e8] border border-[#d7e0cd] px-[10px] py-[3px] rounded-[14px]"
                            >
                              {t}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                    {selected.competency_tags.length > 0 && (
                      <div className="flex items-center gap-[10px]">
                        <span className="text-xs font-bold text-[#8a877d] w-[58px] flex-none">
                          역량 태그
                        </span>
                        <div className="flex flex-wrap gap-[6px]">
                          {selected.competency_tags.map((t) => (
                            <span
                              key={t}
                              className="text-[11.5px] font-semibold text-[#6a675e] bg-[#f3f1ea] border border-[#e2ddd0] px-[10px] py-[3px] rounded-[14px]"
                            >
                              {t}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                <div className="flex flex-col gap-[10px]">
                  {STAR_META.map((s) => {
                    const text = s.pick(selected)
                    return (
                      <div
                        key={s.k}
                        className="border border-card rounded-[11px] px-[15px] py-[14px] bg-[#fdfdfb]"
                      >
                        <div className="flex items-center gap-[9px] mb-2">
                          <span
                            className="w-[26px] h-[26px] flex-none rounded-[7px] grid place-items-center text-[13px] font-extrabold text-white"
                            style={{ background: s.color }}
                          >
                            {s.k}
                          </span>
                          <span className="text-[13px] font-bold text-heading">
                            {s.label}
                          </span>
                        </div>
                        <div className="flex items-end justify-between gap-3">
                          <div className="text-[12.5px] text-[#4a483f] leading-[1.6] flex-1">
                            {text || (
                              <span className="text-[#b3b0a5]">(비어 있음)</span>
                            )}
                          </div>
                          {text && (
                            <span className="text-[11px] text-[#a8a599] whitespace-nowrap">
                              {text.length}자
                            </span>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>

                {/* 근거 인용 — 서버에서 원문 대조를 통과한 것만 저장돼 있다 */}
                {(selected.evidence?.length ?? 0) > 0 ? (
                  <div className="border-t border-[#f0eee6] mt-[18px] pt-4">
                    <div className="text-[13px] font-bold text-heading mb-[11px]">
                      근거 원문 {selected.evidence.length}건
                      <span className="ml-2 text-[11px] font-normal text-[#8a877d]">
                        발췌에 실제로 있던 문장만
                      </span>
                    </div>
                    <div className="flex flex-col gap-[7px]">
                      {selected.evidence.map((e, k) => (
                        <div
                          key={k}
                          className="bg-[#f7f4ec] border-l-[3px] border-[#cdae7d] rounded-r-lg px-[15px] py-[11px] text-[12.5px] text-[#5a5647] leading-[1.7]"
                        >
                          {e.quote}
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  selected.source_quote && (
                    <div className="border-t border-[#f0eee6] mt-[18px] pt-4">
                      <div className="text-[13px] font-bold text-heading mb-[11px]">
                        근거 원문 (출처)
                      </div>
                      <div className="bg-[#f7f4ec] border-l-[3px] border-[#cdae7d] rounded-r-lg px-[15px] py-[13px] text-[12.5px] text-[#5a5647] leading-[1.7]">
                        {selected.source_quote}
                      </div>
                    </div>
                  )
                )}

                <div className="flex gap-[10px] mt-5">
                  <button
                    onClick={() => (editId === selected.id ? setEditId(null) : startEdit(selected))}
                    className={cn(
                      'flex items-center gap-[6px] h-[44px] px-[18px] border rounded-[10px] text-[13px] font-semibold cursor-pointer',
                      editId === selected.id
                        ? 'border-brand bg-[#eef2e8] text-brand'
                        : 'border-[#e0dccf] bg-white text-[#4a483f] hover:bg-[#f3f1ea]',
                    )}
                  >
                    <Icon name="pen" />
                    {editId === selected.id ? '편집 중' : '수정'}
                  </button>
                  <button
                    onClick={() => {
                      discardCard.mutate(selected.id)
                      setSelId(null)
                      setEditId(null)
                    }}
                    disabled={discardCard.isPending}
                    className="flex items-center gap-[6px] h-[44px] px-[18px] border border-[#e0dccf] rounded-[10px] bg-white text-[13px] font-semibold text-[#8a877d] cursor-pointer hover:bg-[#f3f1ea] disabled:opacity-60"
                  >
                    <Icon name="trash" />
                    삭제
                  </button>
                  <div className="flex-1" />
                  {selected.status === 'pending' ? (
                    <button
                      onClick={() => void approvePending(selected)}
                      disabled={approveCard.isPending || setMetric.isPending}
                      className="flex items-center gap-[7px] h-[44px] px-[26px] border-none rounded-[10px] bg-brand text-white text-[14px] font-bold cursor-pointer hover:bg-brand-dark disabled:opacity-60"
                      style={{ boxShadow: '0 2px 5px rgba(58,90,64,.25)' }}
                    >
                      <Icon name="stamp" />
                      {approveCard.isPending ? '승인 중...' : '승인'}
                    </button>
                  ) : (
                    <span className="flex items-center gap-[7px] h-[44px] px-[22px] rounded-[10px] bg-[#e6efe1] text-brand text-[13px] font-bold">
                      <Icon name="check" />
                      승인완료
                    </span>
                  )}
                </div>
              </>
            )}
          </Section>
        </div>
      </div>
    </div>
  )
}
