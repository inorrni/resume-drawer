import { useEffect, useMemo, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Icon } from '@/lib/icons'
import { Section } from '@/components/ui/Section'
import { TabsUnderline } from '@/components/ui/TabsUnderline'
import { cn } from '@/lib/cn'
import { matchTabLabels, statusColors, type MatchTab } from '@/data/matchData'
import { useJobs } from '@/hooks/useJobs'
import {
  useApplications,
  useCreateApplication,
  useDeleteQuestion,
  useQuestions,
  useSaveMatchReport,
  useUpsertQuestion,
} from '@/hooks/useApplications'
import { generateDocument, matchCards, type DraftResult } from '@/api/match'
import { useSettings } from '@/hooks/useSettings'
import type { QuestionArtifact } from '@/api/applications'
import { CARD_DRAG_TYPE, type CardDragPayload } from '@/components/match/MatchAside'
import { useReco } from '@/components/match/recoContext'
import { MatchFullView } from '@/components/match/MatchFullView'
import { coverLetterItems } from '@/data/coverLetterItems'
import { questionTerms } from '@/lib/questionTerms'
import { friendlyError } from '@/lib/friendlyError'
import { useHashParam } from '@/lib/useHashNav'

// 진행 현황 번호 원형 배경색 (상태별).
const progressDot: Record<string, string> = {
  '완료': '#3a5a40',
  '작성 중': '#7d9b76',
  '미작성': '#d3cfc2',
}

const DEFAULT_MAX = 800

/**
 * 본문에 이미 쓰인 가장 큰 인용 번호. 카드를 끌어다 넣을 때 그 문단의 `[C#]` 을
 * 이 번호 뒤로 밀어 붙인다 — 같은 번호가 서로 다른 카드를 가리키면 근거 추적이 무너진다.
 */
const maxCiteNo = (s: string) =>
  [...s.matchAll(/\[C(\d+)\]/g)].reduce((m, x) => Math.max(m, Number(x[1])), 0)

/** 문항 진행 상태는 저장된 분량에서 파생한다(따로 상태 컬럼을 두지 않는다). */
function qStatus(q: QuestionArtifact): '미작성' | '작성 중' | '완료' {
  const n = (q.content_md ?? '').trim().length
  if (n === 0) return '미작성'
  return n >= (q.max_chars ?? DEFAULT_MAX) * 0.8 ? '완료' : '작성 중'
}

/** 문항 제목용 짧은 라벨(목록의 한 줄). 문항 전문은 길어서 앞부분만 쓴다. */
function shortLabel(text: string | null): string {
  const t = (text ?? '').replace(/\s+/g, ' ').trim()
  return t.length > 18 ? `${t.slice(0, 18)}…` : t || '(문항 없음)'
}

/**
 * 매칭 / 자소서 (K3·K4).
 *
 * 데이터 흐름: `rd_applications`(지원) → `rd_application_artifacts`(문항별 초안)
 *   → EF5 `match-cards`(근거 카드 + unmet) → EF6 `generate-document`(초안 + [C#] 인용).
 * 목업(`matchData`)에서 남긴 것은 탭 라벨·상태 색상뿐이고, 수치는 전부 실데이터다.
 */
export function MatchView() {
  const [tab, setTab] = useState<MatchTab>('문항별 작성')

  const { data: apps, isLoading: appsLoading, error: appsErr } = useApplications()
  const { data: jobs } = useJobs()
  const createApp = useCreateApplication()
  const saveReport = useSaveMatchReport()
  const upsertQ = useUpsertQuestion()
  const removeQ = useDeleteQuestion()

  const [appId, setAppId] = useState<string | null>(null)
  const [pickJob, setPickJob] = useState('')
  const [err, setErr] = useState<string | null>(null)

  // 홈 '작성 중 자소서'에서 문항을 누르면 `#/match?app=<지원>&q=<문항>` 으로 들어온다.
  // 그 지원·문항을 그대로 열어 준다(2026-08-03). 파라미터가 없으면 종전대로 최근 지원.
  const appParam = useHashParam('app')[0]
  const qParam = useHashParam('q')[0]

  // 첫 진입 시 최근 지원을 자동 선택.
  useEffect(() => {
    if (appParam) return
    if (!appId && apps?.length) setAppId(apps[0].id)
  }, [apps, appId, appParam])

  useEffect(() => {
    if (appParam) setAppId(appParam)
  }, [appParam])

  const app = apps?.find((a) => a.id === appId) ?? null
  const jobId = app?.job_id ?? null

  const { data: questions } = useQuestions(appId)
  const [qId, setQId] = useState<string | null>(qParam)
  useEffect(() => {
    if (qParam) setQId(qParam)
  }, [qParam])
  useEffect(() => {
    if (questions?.length && !questions.some((x) => x.id === qId)) setQId(questions[0].id)
    if (!questions?.length) setQId(null)
  }, [questions, qId])
  const q = questions?.find((x) => x.id === qId) ?? null

  // 문항이 묻는 것도 요구용어로 넘긴다 — 그래야 문항마다 다른 근거 카드가 붙는다.
  const terms = useMemo(() => questionTerms(q?.question_text ?? ''), [q?.question_text])

  /**
   * 2026-08-03: 설정 화면의 값을 **실제로 쓴다**.
   * 그 전에는 `rd_settings` 에 저장만 되고 아무 데서도 읽지 않아, 슬라이더를 움직여도
   * 결과가 하나도 달라지지 않았다(설정 페이지 정합성 점검에서 발견).
   */
  const { data: aiSettings } = useSettings()

  // EF5. 문항을 바꾸면 키가 바뀌어 자동으로 다시 계산된다(LLM 미사용이라 저렴하다).
  const topK = aiSettings?.top_k ?? 5
  /**
   * 임계값은 **EF5 척도(태그 교집합 비율)** 로 클램프한다.
   * 2026-08-03 사고: rd_settings 의 기본 0.75(임베딩 유사도 기준)를 그대로 넘겨
   * `hits/요구용어 수 >= 0.75` 가 되면서 통과 카드가 사라져 매칭 리포트가 0% 가 됐다.
   * 마이그레이션(settings_threshold_scale)이 값을 되돌리지만, 옛 값이 남은 브라우저에서도
   * 0% 로 보이지 않게 여기서 한 번 더 막는다.
   */
  const threshold = Math.min(0.5, aiSettings?.threshold ?? 0.1)
  const match = useQuery({
    // 원본: queryKey ['match', jobId, terms], matchCards(jobId!, { topK: 5, … }) — 5 고정
    queryKey: ['match', jobId, terms.join('|'), topK, threshold],
    queryFn: () => matchCards(jobId!, { topK, threshold, questionKeywords: terms }),
    enabled: !!jobId,
    staleTime: 5 * 60_000,
    retry: false,
  })

  // 초안 생성에 쓸 근거 카드(기본: 매칭된 전부).
  const [picked, setPicked] = useState<string[]>([])
  useEffect(() => {
    setPicked(match.data?.matches.map((m) => m.card_id) ?? [])
  }, [match.data])

  // 에디터 상태. `aiDraft` 는 마지막 AI 출력 원문 — 사용자가 손댔는지 판별해 US8 표기에 쓴다.
  const [draft, setDraft] = useState('')
  const [aiDraft, setAiDraft] = useState<string | null>(null)
  const [gen, setGen] = useState<DraftResult | null>(null)
  const [genBusy, setGenBusy] = useState(false)
  const [genErr, setGenErr] = useState<string | null>(null)
  const [saveMsg, setSaveMsg] = useState<string | null>(null)

  useEffect(() => {
    const row = questions?.find((x) => x.id === qId)
    setDraft(row?.content_md ?? '')
    // 2026-08-03: 예전에는 `setGen(null)` 이라, 초안을 만든 뒤 화면을 옮겼다 오면 본문만 남고
    // **근거 인용·보완 필요·노트가 통째로 사라졌다**. 이제 저장된 gen_meta 에서 되살린다.
    // 원본: setGen(null)
    const meta = row?.gen_meta
    setGen(
      meta?.citations?.length || meta?.needs_supplement?.length || meta?.note
        ? {
            draft_md: row?.content_md ?? '',
            char_count: (row?.content_md ?? '').length,
            max_chars: row?.max_chars ?? DEFAULT_MAX,
            citations: meta.citations ?? [],
            needs_supplement: meta.needs_supplement ?? [],
            ai_generated: row?.ai_generated ?? false,
            doc_type: 'coverletter',
            question_no: row?.question_no ?? null,
            note: meta.note ?? null,
          }
        : null,
    )
    // 저장 당시 AI 초안이었다면 그 본문이 곧 AI 출력이다 — US8 표기를 복원한다.
    setAiDraft(row?.ai_generated ? (row.content_md ?? '') : null)
    setGenErr(null)
    setSaveMsg(null)
    // 문항을 바꿀 때만 초기화한다(저장 후 목록이 갱신될 때 편집 중인 글을 날리지 않게).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qId])

  const [addOpen, setAddOpen] = useState(false)
  const [newQ, setNewQ] = useState({ text: '', max: DEFAULT_MAX })

  // 카드 드래그앤드롭
  const draftRef = useRef<HTMLTextAreaElement>(null)
  const [dropping, setDropping] = useState(false)

  /**
   * 커서 위치에 문장을 끼워 넣는다(끝에 붙이면 문단 흐름이 깨진다).
   * 2026-08-02: **삽입 후 본문을 돌려준다** — 호출자가 그 값으로 `aiDraft` 를 맞춰야
   * AI 가 쓴 문단이 '본인 확정본'으로 기록되지 않는다(아래 `onDropCards` 참조).
   */
  const insertAtCursor = (text: string): string => {
    const el = draftRef.current
    const cur = draft
    const at = el ? (el.selectionStart ?? cur.length) : cur.length
    const before = cur.slice(0, at)
    const after = cur.slice(at)
    const sep = before && !before.endsWith('\n') ? '\n\n' : ''
    const next = `${before}${sep}${text}${after}`
    setDraft(next)
    // 삽입 직후 커서를 넣은 문장 끝으로.
    requestAnimationFrame(() => {
      const pos = (before + sep + text).length
      el?.focus()
      el?.setSelectionRange(pos, pos)
    })
    return next
  }

  /**
   * 카드를 에디터에 떨어뜨렸을 때 — **장수와 무관하게 EF6 segment 로 태운다.**
   *
   * 처음에는 1장이면 카드 원문을 그대로 넣었는데(호출 0), 이 화면은 경험을 **지원 공고와 문항에 맞게
   * 고쳐 쓰는 자리**라서 원문 삽입은 자리에 맞지 않는다(2026-07-29 지시). 1장이든 여러 장이든
   * 공고 맥락을 실어 문단으로 받아 넣는다.
   * 실패하면 아무것도 넣지 않고 오류만 보여 준다 — 원문을 몰래 끼워 넣으면 "AI 가 고쳐 쓴 문단"과
   * 구분할 수 없다.
   */
  async function onDropCards(payload: CardDragPayload) {
    // 에디터는 문항이 선택됐을 때만 열리므로 여기서 q 가 없기는 어렵다 — 안전망으로만 둔다.
    if (!q || payload.ids.length === 0) {
      insertAtCursor(payload.text)
      return
    }
    setGenBusy(true)
    setGenErr(null)
    try {
      const max = q.max_chars ?? DEFAULT_MAX
      const r = await generateDocument({
        jobId,
        applicationId: appId,
        cardIds: payload.ids,
        mode: 'segment',
        // 설정 화면의 Temperature 를 그대로 태운다(2026-08-03 — 전에는 EF 기본값 0.3 고정).
        temperature: aiSettings?.temperature,
        question: {
          no: q.question_no ?? undefined,
          text: q.question_text ?? '',
          // 남은 분량 안에서 쓰게 한다(초안 전체가 아니라 끼워 넣는 문단이므로).
          max_chars: Math.max(200, max - draftChars),
        },
      })
      // 2026-08-02: 예전에는 `insertAtCursor(r.draft_md)` 한 줄이었다. 그러면 세 가지가 깨진다 —
      //  ① 문단의 [C#] 이 **그 문단에 넘긴 카드 기준 1번부터**라 본문의 [C1] 과 다른 카드를
      //     가리키면서 번호가 충돌한다(근거 역추적이 불가능해진다).
      //  ② 인용이 `gen.citations` 에 안 들어가 근거 칩·저장(`cited_card_ids`)에서 빠진다.
      //  ③ `draft !== aiDraft` 가 되어 **AI 가 쓴 문단인데 '본인 확정본'으로 저장**된다(US8 위반).
      // 아래 세 블록이 각각에 대응한다.
      // 원본: insertAtCursor(r.draft_md)

      // ① 본문에 이미 쓰인 최대 번호 뒤로 밀어 번호를 다시 매긴다.
      const base = maxCiteNo(draft)
      const remap = new Map<number, number>()
      const para = r.draft_md.replace(/\[C(\d+)\]/g, (_m, n) => {
        const i = Number(n)
        if (!remap.has(i)) remap.set(i, base + remap.size + 1)
        return `[C${remap.get(i)}]`
      })

      // ③ 사용자가 직접 쓴 부분이 아직 없으면(빈 본문이거나 AI 출력 그대로) 삽입 뒤에도
      //    본문 전체가 AI 출력이다 — 'AI 초안' 표시를 유지한다. 손댄 뒤라면 '편집 중'이 맞다.
      const stillAi = draft.trim() === '' || (aiDraft !== null && draft === aiDraft)
      const next = insertAtCursor(para)
      if (stillAi) setAiDraft(next)

      // ② 새 번호로 인용을 누적한다.
      const added = r.citations.flatMap((c) => {
        const no = remap.get(Number(c.marker.replace(/^C/, '')))
        return no ? [{ ...c, marker: `C${no}` }] : []
      })
      const merged: DraftResult = gen
        ? { ...gen, citations: [...gen.citations, ...added] }
        : { ...r, draft_md: next, citations: added }
      setGen(merged)
      // 삽입한 문단과 그 근거도 바로 남긴다(2026-08-03).
      await persistQuestion({ content: next, gen: merged, aiGenerated: stillAi }).catch((e) =>
        setSaveMsg(friendlyError(e)),
      )
    } catch (e) {
      setGenErr(e instanceof Error ? e.message : String(e))
    } finally {
      setGenBusy(false)
    }
  }

  const isAiDraft = aiDraft !== null && draft === aiDraft
  // 제출 분량은 `[C1]` 인용 표기를 뺀 글자 수다(인용은 근거 추적용이지 제출 원고가 아니다).
  // EF6 의 char_count 와 같은 기준이어야 "1142/800 인데 안내는 1110자"처럼 어긋나지 않는다.
  const draftChars = draft.replace(/\[C\d+\]/g, '').trim().length
  const covered = useMemo(() => {
    const s = new Set<string>()
    match.data?.matches.forEach((m) => m.matched_terms.forEach((t) => s.add(t)))
    return s
  }, [match.data])
  const reqTerms = match.data?.req_terms ?? []
  const coverage = reqTerms.length ? Math.round((covered.size / reqTerms.length) * 100) : 0
  const unmet = match.data?.unmet ?? []
  /**
   * 리포트를 **충족 / 보완 필요** 두 묶음으로 나눈다(2026-08-03 요청).
   * 기준은 요구용어 목록 하나다 — EF5 의 `unmet` 만 쓰면 요구용어에 없는 항목이 섞여
   * 두 묶음의 합이 전체와 맞지 않는다. `unmet` 에만 있는 것은 뒤에 이어 붙인다.
   */
  const metTerms = reqTerms.filter((t) => covered.has(t))
  const gapTerms = [
    ...reqTerms.filter((t) => !covered.has(t)),
    ...unmet.filter((t) => !reqTerms.includes(t)),
  ]

  // ── 추천 근거 경험을 우측 패널로 ──
  // 목록도 체크 상태도 주인은 여기다(초안 생성이 `picked` 를 그대로 쓴다). 패널은 그리고 토글만 한다.
  const { publish } = useReco()
  useEffect(() => {
    publish({
      matches: match.data?.matches ?? [],
      picked,
      questionLabel: q ? `${q.question_no}. ${shortLabel(q.question_text)}` : null,
      terms,
      // 초안이 인용한 카드 번호를 패널 목록에 붙이려고 함께 보낸다(2026-08-03).
      citations: gen?.citations ?? [],
      loading: match.isLoading,
      message: match.error
        ? match.error instanceof Error
          ? match.error.message
          : '매칭에 실패했어요.'
        : match.data?.matches.length
          ? null
          : (match.data?.note ?? '매칭된 근거 카드가 없습니다. 매칭 실행을 눌러 계산하세요.'),
      onTogglePick: (id: string) =>
        setPicked((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id])),
    })
    // publish 는 setState 라 안정적이다(의존성에 넣으면 매 렌더 재실행된다).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [match.data, match.isLoading, match.error, picked, q, terms, gen])

  async function addApplication() {
    if (!pickJob) return
    setErr(null)
    try {
      const row = await createApp.mutateAsync(pickJob)
      setAppId(row.id)
      setPickJob('')
    } catch (e) {
      setErr(friendlyError(e))
    }
  }

  async function runMatch() {
    setErr(null)
    const r = await match.refetch()
    if (!r.data || !appId) return
    try {
      // 계산 결과를 지원 행에 남긴다(화면 재진입 시 근거를 다시 물어보지 않게).
      await saveReport.mutateAsync({
        id: appId,
        report: {
          question_no: q?.question_no ?? null,
          question_terms: terms,
          req_terms: r.data.req_terms,
          unmet: r.data.unmet,
          threshold: r.data.threshold,
          approved_cards: r.data.approved_cards,
          matched: r.data.matches.map((m) => ({
            card_id: m.card_id,
            title: m.title,
            score: m.score,
            matched_terms: m.matched_terms,
          })),
          computed_at: new Date().toISOString(),
        },
      })
    } catch (e) {
      setErr(friendlyError(e))
    }
  }

  async function onGenerate() {
    if (!q || picked.length === 0) return
    setGenBusy(true)
    setGenErr(null)
    setSaveMsg(null)
    try {
      const r = await generateDocument({
        jobId,
        applicationId: appId,
        cardIds: picked,
        unmet,
        temperature: aiSettings?.temperature,
        question: {
          no: q.question_no ?? undefined,
          text: q.question_text ?? '',
          max_chars: q.max_chars ?? DEFAULT_MAX,
        },
      })
      setGen(r)
      setDraft(r.draft_md)
      setAiDraft(r.draft_md)
      // 생성 즉시 남긴다 — '저장'을 누르기 전에 화면을 옮겨도 근거가 살아 있어야 한다.
      await persistQuestion({ content: r.draft_md, gen: r, aiGenerated: true }).catch((e) =>
        setSaveMsg(friendlyError(e)),
      )
    } catch (e) {
      setGenErr(e instanceof Error ? e.message : String(e))
    } finally {
      setGenBusy(false)
    }
  }

  /**
   * 문항 행에 지금 상태를 그대로 써 넣는다.
   *
   * 2026-08-03: '저장'뿐 아니라 **초안 생성·카드 삽입 직후에도** 부른다. 예전에는 생성 결과가
   * 화면 state 에만 있어서, 저장을 누르기 전에 다른 화면으로 가면 근거 인용·보완 필요·노트가
   * 통째로 사라졌다(요청). `gen_meta` 로 함께 남겨 문항을 다시 열면 복원된다.
   */
  async function persistQuestion(opts: {
    content: string
    gen: DraftResult | null
    aiGenerated: boolean
    bumpVersion?: boolean
  }) {
    if (!q || !appId) return
    await upsertQ.mutateAsync({
      application_id: appId,
      question_no: q.question_no ?? 1,
      question_text: q.question_text ?? '',
      max_chars: q.max_chars ?? DEFAULT_MAX,
      content_md: opts.content,
      cited_card_ids: opts.gen?.citations.map((c) => c.card_id) ?? q.cited_card_ids ?? [],
      ai_generated: opts.aiGenerated,
      version: (q.version ?? 1) + (opts.bumpVersion ? 1 : 0),
      gen_meta: {
        citations: opts.gen?.citations ?? [],
        needs_supplement: opts.gen?.needs_supplement ?? [],
        note: opts.gen?.note ?? null,
      },
    })
  }

  async function onSave() {
    if (!q || !appId) return
    setSaveMsg(null)
    try {
      // AI 출력을 그대로 저장하면 AI 초안, 손대서 저장하면 본인이 확정한 글이다(US8).
      await persistQuestion({
        content: draft,
        gen,
        aiGenerated: isAiDraft,
        bumpVersion: !!gen,
      })
      setSaveMsg(isAiDraft ? 'AI 초안으로 저장했어요.' : '본인 확정본으로 저장했어요.')
    } catch (e) {
      setSaveMsg(friendlyError(e))
    }
  }

  /**
   * 자유양식 자소서용 기본 항목 4개를 문항으로 넣는다(`data/coverLetterItems.ts`).
   * 공고가 문항을 주지 않으면 붙여넣을 것이 없어 화면이 비는데, 그때 여기서 시작한다.
   * 번호는 `addQuestion()` 과 같은 방식으로 현재 최대값 다음부터 이어 붙인다.
   */
  async function addDefaultQuestions() {
    if (!appId) return
    setErr(null)
    const base = Math.max(0, ...(questions ?? []).map((x) => x.question_no ?? 0))
    try {
      for (const [i, item] of coverLetterItems.entries()) {
        await upsertQ.mutateAsync({
          application_id: appId,
          question_no: base + i + 1,
          question_text: item.question,
          max_chars: item.maxChars,
          content_md: null,
          cited_card_ids: [],
          ai_generated: false,
        })
      }
    } catch (e) {
      setErr(friendlyError(e))
    }
  }

  async function addQuestion() {
    if (!appId || !newQ.text.trim()) return
    const next = Math.max(0, ...(questions ?? []).map((x) => x.question_no ?? 0)) + 1
    try {
      await upsertQ.mutateAsync({
        application_id: appId,
        question_no: next,
        question_text: newQ.text.trim(),
        max_chars: newQ.max || DEFAULT_MAX,
        content_md: null,
        cited_card_ids: [],
        ai_generated: false,
      })
      setNewQ({ text: '', max: DEFAULT_MAX })
      setAddOpen(false)
    } catch (e) {
      setErr(friendlyError(e))
    }
  }

  const appliedJobIds = new Set((apps ?? []).map((a) => a.job_id))
  const selectableJobs = (jobs ?? []).filter((j) => !appliedJobIds.has(j.id))

  return (
    <div className="px-[30px] pt-[6px] pb-[34px]">
      {/* hero */}
      <div className="flex items-start justify-between gap-6 px-1 pt-[22px] pb-4">
        <div>
          <h1 className="m-0 text-[32px] font-extrabold tracking-[-1px] text-heading">
            매칭 / 자소서 | 자소서
          </h1>
          <p className="mt-[11px] text-[15px] text-[#7c7a70]">
            공고 요구역량과 승인된 경험 카드를 맞춰 근거를 찾고, 그 근거만으로 자소서 초안을 만듭니다.
          </p>
        </div>
        <div className="flex gap-[10px]">
          <button
            onClick={runMatch}
            disabled={!jobId || match.isFetching}
            className="flex items-center gap-[7px] h-[42px] px-4 border border-[#e0dccf] rounded-[10px] bg-white text-[13px] font-semibold text-[#4a483f] cursor-pointer hover:bg-[#f3f1ea] disabled:opacity-50"
          >
            <Icon name="scan" />
            {match.isFetching ? '매칭 중...' : '매칭 실행'}
          </button>
          <button
            onClick={onGenerate}
            disabled={!q || picked.length === 0 || genBusy}
            className="flex items-center gap-[7px] h-[42px] px-5 border-none rounded-[10px] bg-brand text-white text-[13.5px] font-bold cursor-pointer shadow-[0_2px_5px_rgba(58,90,64,.22)] hover:bg-brand-dark disabled:opacity-50"
          >
            <Icon name="wand" />
            {genBusy ? '생성 중...' : 'AI 초안 생성'}
          </button>
        </div>
      </div>

      {/* 지원 공고 선택 */}
      <Section className="p-[14px] mb-4 flex items-center gap-3 flex-wrap">
        <span className="text-[12.5px] font-bold text-heading">지원 공고</span>
        {appsLoading ? (
          <span className="text-xs text-[#8a877d]">불러오는 중...</span>
        ) : apps?.length ? (
          <select
            value={appId ?? ''}
            onChange={(e) => setAppId(e.target.value)}
            className="h-9 px-3 border border-[#e0dccf] rounded-[9px] bg-white text-[12.5px] text-[#4a483f] max-w-[420px]"
          >
            {apps.map((a) => (
              <option key={a.id} value={a.id}>
                {a.job?.company ? `${a.job.company} · ` : ''}
                {a.job?.title ?? '(삭제된 공고)'}
              </option>
            ))}
          </select>
        ) : (
          <span className="text-xs text-[#8a877d]">
            아직 지원이 없습니다. 저장한 공고에서 하나를 추가해 시작하세요.
          </span>
        )}

        <div className="flex-1" />

        {selectableJobs.length > 0 ? (
          <>
            <select
              value={pickJob}
              onChange={(e) => setPickJob(e.target.value)}
              className="h-9 px-3 border border-[#e0dccf] rounded-[9px] bg-white text-[12.5px] text-[#4a483f] max-w-[320px]"
            >
              <option value="">저장한 공고에서 선택...</option>
              {selectableJobs.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.company ? `${j.company} · ` : ''}
                  {j.title}
                </option>
              ))}
            </select>
            <button
              onClick={addApplication}
              disabled={!pickJob || createApp.isPending}
              className="flex items-center gap-[6px] h-9 px-3 border border-[#e0dccf] rounded-[9px] bg-white text-[12px] font-semibold text-[#5a5647] cursor-pointer hover:bg-[#f3f1ea] disabled:opacity-50"
            >
              <Icon name="plus" />
              지원 추가
            </button>
          </>
        ) : (
          <span className="text-[11.5px] text-[#a8a599]">
            {jobs?.length
              ? '저장한 공고 전부에 지원이 만들어져 있습니다.'
              : '공고 탐색에서 공고를 먼저 수집하세요.'}
          </span>
        )}
      </Section>

      {(err || appsErr) && (
        <div className="mb-4 px-4 py-3 rounded-[10px] bg-[#fdf0ec] border border-[#f0d5cc] text-[12.5px] text-[#a4442c]">
          {err ?? friendlyError(appsErr)}
        </div>
      )}

      {/* tabs */}
      <TabsUnderline
        tabs={matchTabLabels.map((label) => ({ key: label, label }))}
        value={tab}
        onChange={setTab}
        className="border-b border-card mb-5"
      />

      {/* 원본 — 구현되지 않은 탭 3개를 한 줄로 막던 코드(2026-08-02 이전):
          {tab !== '문항 목록' ? (<Section …>{tab} 화면은 준비 중입니다.</Section>) : … }
          `매칭 리포트`·`자소서 초안` 탭은 내용이 이미 아래 3열에 있어 지웠고,
          `최종 문서` 는 `전체 보기` 로 이름을 바꿔 실제로 만들었다. */}
      {tab === '전체 보기' ? (
        !appId ? (
          <Section className="p-8 text-center text-[13px] text-[#8a877d]">
            지원 공고를 추가하면 작성한 자소서를 여기서 모아 볼 수 있습니다.
          </Section>
        ) : (
          <MatchFullView
            questions={questions ?? []}
            jobLabel={
              app?.job ? [app.job.company, app.job.title].filter(Boolean).join(' · ') : null
            }
            onEdit={(id) => {
              setQId(id)
              setTab('문항별 작성')
            }}
          />
        )
      ) : !appId ? (
        <Section className="p-8 text-center text-[13px] text-[#8a877d]">
          지원 공고를 추가하면 문항·매칭·초안이 여기에 표시됩니다.
        </Section>
      ) : (
        <div className="grid grid-cols-[296px_minmax(0,1fr)_320px] gap-4 items-start">
          {/* col1: 문항 목록 */}
          <Section className="p-[18px]">
            <div className="flex items-baseline justify-between mb-[14px]">
              <h2 className="m-0 text-[16px] font-bold text-heading">문항 목록</h2>
              <span className="text-xs text-[#8a877d]">
                {(questions ?? []).filter((x) => qStatus(x) !== '미작성').length} /{' '}
                {questions?.length ?? 0}
              </span>
            </div>

            {questions?.length ? (
              <div className="flex flex-col gap-[9px]">
                {questions.map((item) => {
                  const sel = qId === item.id
                  const len = (item.content_md ?? '').trim().length
                  return (
                    <div
                      key={item.id}
                      onClick={() => setQId(item.id)}
                      className={cn(
                        'rounded-[11px] p-[13px] cursor-pointer border-[1.5px]',
                        sel ? 'border-brand bg-[#f4f7f1]' : 'border-card bg-white',
                      )}
                    >
                      <div className="flex items-center gap-2 mb-2">
                        <span
                          className={cn(
                            'w-[22px] h-[22px] flex-none rounded-full grid place-items-center text-[11px] font-bold',
                            sel ? 'bg-brand text-white' : 'bg-[#e6e2d6] text-[#7c7a70]',
                          )}
                        >
                          {item.question_no}
                        </span>
                        <span
                          className="text-[10px] font-bold px-[7px] py-px rounded-[5px]"
                          style={{
                            background: item.ai_generated && len ? '#eef2e8' : '#f3f1ea',
                            color: item.ai_generated && len ? '#3a5a40' : '#8a877d',
                          }}
                        >
                          {len === 0 ? '미작성' : item.ai_generated ? 'AI 초안' : '본인 확정'}
                        </span>
                        <div className="flex-1" />
                        <span
                          onClick={(e) => {
                            e.stopPropagation()
                            removeQ.mutate({ id: item.id, applicationId: appId })
                          }}
                          title="문항 삭제"
                          className="text-[#c4c1b5] hover:text-[#a4442c] cursor-pointer flex"
                        >
                          <Icon name="trash" />
                        </span>
                      </div>
                      <div className="text-xs text-[#4a483f] leading-[1.5]">
                        {item.question_text}
                      </div>
                      <div className="text-right text-[10.5px] text-[#a8a599] mt-2">
                        {len} / {item.max_chars ?? DEFAULT_MAX}자
                      </div>
                    </div>
                  )
                })}
              </div>
            ) : (
              // 자유양식 공고에는 붙여넣을 문항이 없어 이 문구에서 막혔다 — 기본 항목 안내를 더했다(2026-07-29).
              // <p className="m-0 text-xs text-[#8a877d] leading-[1.6]">
              //   문항이 없습니다. 공고의 자기소개서 문항을 그대로 붙여넣어 추가하세요.
              // </p>
              <p className="m-0 text-xs text-[#8a877d] leading-[1.6]">
                문항이 없습니다. 공고의 자기소개서 문항을 그대로 붙여넣거나, 자유양식이면 아래
                <b> 기본 항목</b>으로 시작하세요.
              </p>
            )}

            {addOpen ? (
              <div className="mt-[14px] flex flex-col gap-2">
                <textarea
                  value={newQ.text}
                  onChange={(e) => setNewQ({ ...newQ, text: e.target.value })}
                  placeholder="문항 전문을 붙여넣으세요"
                  className="w-full min-h-[76px] p-[10px] border border-[#e0dccf] rounded-[9px] text-xs leading-[1.6] outline-none focus:border-brand resize-y"
                />
                <div className="flex items-center gap-2">
                  <span className="text-[11.5px] text-[#8a877d]">권장 분량</span>
                  <input
                    type="number"
                    value={newQ.max}
                    onChange={(e) => setNewQ({ ...newQ, max: Number(e.target.value) })}
                    className="w-[80px] h-8 px-2 border border-[#e0dccf] rounded-[8px] text-xs outline-none focus:border-brand"
                  />
                  <span className="text-[11.5px] text-[#8a877d]">자</span>
                  <div className="flex-1" />
                  <button
                    onClick={() => setAddOpen(false)}
                    className="h-8 px-3 border border-[#e0dccf] rounded-[8px] bg-white text-[11.5px] text-[#5a5647] cursor-pointer"
                  >
                    취소
                  </button>
                  <button
                    onClick={addQuestion}
                    disabled={!newQ.text.trim() || upsertQ.isPending}
                    className="h-8 px-3 border-none rounded-[8px] bg-brand text-white text-[11.5px] font-semibold cursor-pointer disabled:opacity-50"
                  >
                    추가
                  </button>
                </div>
              </div>
            ) : (
              <>
                {/* 자유양식 자소서의 표준 4항목을 한 번에 넣는다(지원동기·직무역량·강점·포부). */}
                <button
                  onClick={addDefaultQuestions}
                  disabled={!appId || upsertQ.isPending}
                  title={coverLetterItems.map((i) => i.label).join(' · ')}
                  className="mt-[14px] w-full h-10 border border-dashed border-[#d6d2c4] rounded-[9px] bg-[#faf9f4] text-[12.5px] font-semibold text-[#5a5647] cursor-pointer flex items-center justify-center gap-[6px] hover:border-brand hover:text-brand disabled:opacity-50"
                >
                  <Icon name="plus" />
                  {upsertQ.isPending ? '넣는 중...' : `기본 항목 ${coverLetterItems.length}개 넣기`}
                </button>
                <button
                  onClick={() => setAddOpen(true)}
                  className="mt-[8px] w-full h-10 border border-dashed border-[#d6d2c4] rounded-[9px] bg-[#faf9f4] text-[12.5px] font-semibold text-[#5a5647] cursor-pointer flex items-center justify-center gap-[6px] hover:border-brand hover:text-brand"
                >
                  <Icon name="plus" />
                  문항 추가
                </button>
              </>
            )}
          </Section>

          {/* col2: editor + 근거 카드 */}
          <div className="flex flex-col gap-4 min-w-0">
            <Section className="p-5">
              {q ? (
                <>
                  <span className="text-[11px] font-bold text-brand bg-[#eef2e8] px-[9px] py-[3px] rounded-[6px]">
                    선택 문항
                  </span>
                  <h2 className="mt-3 mb-[6px] text-[16px] font-bold text-heading leading-[1.5]">
                    {q.question_no}. {q.question_text}
                  </h2>
                  <div className="text-xs text-[#8a877d] mb-4">
                    권장 분량 {q.max_chars ?? DEFAULT_MAX}자 · 현재 {draftChars}자
                    {terms.length > 0 && ` · 문항 키워드: ${terms.join(', ')}`}
                  </div>

                  <div className="border border-card rounded-[11px] overflow-hidden">
                    <div className="flex items-center gap-[6px] px-3 py-[9px] border-b border-[#f0eee6] bg-[#faf9f4] flex-wrap">
                      <span className="text-[11.5px] font-bold text-brand flex items-center gap-[5px]">
                        <Icon name="wand" />
                        {genBusy
                          ? 'AI 작성 중...'
                          : isAiDraft
                            ? 'AI 초안'
                            : draft
                              ? '편집 중'
                              : '초안 없음'}
                      </span>
                      <div className="flex-1" />
                      <button
                        onClick={() => navigator.clipboard?.writeText(draft)}
                        disabled={!draft}
                        className="flex items-center gap-[5px] h-7 px-[10px] border border-[#e6e2d6] rounded-[7px] bg-white text-[11px] font-semibold text-[#5a5647] cursor-pointer disabled:opacity-50"
                      >
                        <Icon name="copy" />
                        복사
                      </button>
                    </div>
                    <textarea
                      ref={draftRef}
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      // 우측 패널의 승인 카드를 끌어다 놓으면 커서 위치에 그 경험 서술이 들어간다.
                      onDragOver={(e) => {
                        if (e.dataTransfer.types.includes(CARD_DRAG_TYPE)) {
                          e.preventDefault()
                          e.dataTransfer.dropEffect = 'copy'
                          setDropping(true)
                        }
                      }}
                      onDragLeave={() => setDropping(false)}
                      onDrop={(e) => {
                        const raw = e.dataTransfer.getData(CARD_DRAG_TYPE)
                        if (!raw) return
                        e.preventDefault()
                        setDropping(false)
                        // payload 가 문장 하나였던 시절의 코드(형식 변경 전) — 되살릴 때 참고.
                        // insertAtCursor(text)
                        try {
                          onDropCards(JSON.parse(raw) as CardDragPayload)
                        } catch {
                          // 형식이 바뀌기 전 payload(평문)가 오면 그대로 넣는다.
                          insertAtCursor(raw)
                        }
                      }}
                      placeholder="AI 초안 생성을 누르면 승인된 경험 카드만 근거로 초안이 만들어집니다. 오른쪽 카드를 끌어다 놓으면 그 경험을 이 공고·문항에 맞춰 고쳐 넣습니다 — 여러 장을 체크해 끌면 한 문단으로 합칩니다."
                      className={cn(
                        'w-full min-h-[280px] p-[18px] text-[13px] text-[#3a3830] leading-[1.9] outline-none resize-y border-none',
                        dropping && 'bg-[#f4f7f1]',
                      )}
                    />
                    <div className="text-right px-[18px] pb-3 text-[11.5px] text-[#a8a599]">
                      {draftChars} / {q.max_chars ?? DEFAULT_MAX}
                    </div>
                  </div>

                  {/* 인용 · 보완 필요 · 경고 */}
                  {gen?.citations.length ? (
                    <div className="mt-3 flex flex-wrap items-center gap-[6px]">
                      <span className="text-[11.5px] font-bold text-heading">근거 인용</span>
                      {gen.citations.map((c) => (
                        <span
                          key={c.marker}
                          className="text-[11px] font-semibold text-brand bg-[#eef2e8] border border-[#d7e0cd] px-[8px] py-[3px] rounded-[13px]"
                        >
                          [{c.marker}] {c.title}
                        </span>
                      ))}
                    </div>
                  ) : null}

                  {gen?.needs_supplement.length ? (
                    <div className="mt-3 px-3 py-2 rounded-[9px] bg-[#faf6ea] border border-[#ece2c8] text-[11.5px] text-[#8a6d2c]">
                      보완 필요(대응 경험 없음): {gen.needs_supplement.join(', ')}
                    </div>
                  ) : null}

                  {gen?.note && (
                    <div className="mt-3 px-3 py-2 rounded-[9px] bg-[#f3f1ea] text-[11.5px] text-[#7c7a70]">
                      {gen.note}
                    </div>
                  )}
                  {genErr && (
                    <div className="mt-3 px-3 py-2 rounded-[9px] bg-[#fdf0ec] border border-[#f0d5cc] text-[12px] text-[#a4442c]">
                      {genErr}
                    </div>
                  )}

                  <div className="flex items-center gap-[6px] mt-3 mb-4 text-[11.5px] text-[#9a978d]">
                    <Icon name="wand" />
                    {isAiDraft
                      ? 'AI가 생성한 초안입니다. 사실과 수치를 원문 카드와 대조해 검토하세요.'
                      : '직접 편집한 내용입니다. 저장하면 본인 확정본으로 기록됩니다.'}
                  </div>

                  <div className="flex items-center gap-[10px]">
                    <button
                      onClick={onGenerate}
                      disabled={picked.length === 0 || genBusy}
                      className="flex items-center gap-[6px] h-[42px] px-4 border border-[#e0dccf] rounded-[10px] bg-white text-[13px] font-semibold text-[#4a483f] cursor-pointer hover:bg-[#f3f1ea] disabled:opacity-50"
                    >
                      <Icon name="refresh" />
                      {gen ? '다시 생성' : '초안 생성'}
                    </button>
                    {saveMsg && (
                      <span className="text-[11.5px] text-[#5a7a5f]">{saveMsg}</span>
                    )}
                    <div className="flex-1" />
                    <button
                      onClick={onSave}
                      disabled={upsertQ.isPending}
                      className="flex items-center gap-[7px] h-[42px] px-5 border-none rounded-[10px] bg-brand text-white text-[13.5px] font-bold cursor-pointer hover:bg-brand-dark disabled:opacity-50"
                    >
                      {upsertQ.isPending ? '저장 중...' : '저장'}
                    </button>
                  </div>
                </>
              ) : (
                <p className="m-0 text-[13px] text-[#8a877d]">
                  왼쪽에서 문항을 추가하거나 선택하세요.
                </p>
              )}
            </Section>

            {/* "추천 근거 경험"(EF5 결과)은 여기 있었지만 col3 맨 위로 옮겼다(2026-07-29 지시).
                이유: 문항을 바꿀 때 추천이 실제로 따라오는지 눈으로 확인하려면 문항 목록·에디터와
                한 화면에서 같이 보여야 한다. 코드는 사라지지 않고 아래 col3 첫 Section 에 있다. */}
          </div>

          {/* col3: 매칭 리포트 + 진행 현황
              "추천 근거 경험"은 본문에 두지 않는다 — 우측 패널의 **승인 경험카드 위**로 옮겼다
              (2026-07-29 지시). 목록·선택 상태는 여기(MatchView)가 그대로 쥐고 있고,
              패널에는 `recoContext` 로 흘려보낸다. */}
          <div className="flex flex-col gap-4 min-w-0">
            <Section className="p-5">
              <div className="flex items-center gap-[7px] mb-4">
                <h2 className="m-0 text-[16px] font-bold text-heading">AI 매칭 리포트</h2>
                <span
                  className="text-[#b3b0a5] flex"
                  title="점수 = 승인 카드가 덮은 요구용어 수 / 전체 요구용어 수 (태그 교집합, 임계값 미달은 채우지 않음)"
                >
                  <Icon name="info" />
                </span>
              </div>

              {/* 2026-08-03: 도넛 옆 설명 3줄 제거(요청). 같은 숫자가 아래 두 묶음의
                  머리에 그대로 나오므로 두 번 말할 필요가 없다.
                  원본:
                  <div className="flex-1 flex flex-col gap-[6px] text-[11.5px] text-[#5a5647]">
                    <div>요구용어 <b>{reqTerms.length}</b>개 중 <b>{covered.size}</b>개 충족</div>
                    <div>근거 카드 <b>{match.data?.matches.length ?? 0}</b>장 · 승인 카드 <b>{match.data?.approved_cards ?? 0}</b>장</div>
                    <div className="text-[#8a877d]">임계값 {match.data?.threshold ?? 0.1} · 태그 교집합 기준</div>
                  </div> */}
              <div className="flex justify-center mb-[18px]">
                <div
                  className="relative w-[84px] h-[84px] flex-none rounded-full grid place-items-center"
                  style={{
                    background: `conic-gradient(#3a5a40 ${coverage * 3.6}deg, #eceae2 0)`,
                  }}
                >
                  <div className="w-[62px] h-[62px] rounded-full bg-white grid place-items-center text-center">
                    <div>
                      <div className="text-[18px] font-extrabold text-brand leading-none">
                        {coverage}%
                      </div>
                      <div className="text-[9px] text-[#9a978d] mt-[2px]">요구 커버리지</div>
                    </div>
                  </div>
                </div>
              </div>

              {/* 2026-08-03: 한 덩어리였던 '요구용어 충족 현황'을 **충족 / 보완 필요** 두 묶음으로
                  나눴다(요청). 예전에는 색만 다른 칩이 섞여 있어 무엇이 비었는지 한눈에 안 들어왔고,
                  보완 필요는 아래 문장형 안내에 또 한 번 나열돼 같은 정보가 두 곳에 있었다.
                  원본:
                  <div className="text-[12.5px] font-bold text-heading mb-[10px]">요구용어 충족 현황</div>
                  <div className="flex flex-wrap gap-[6px] mb-4">
                    {reqTerms.map((t) => { const hit = covered.has(t); … })}
                  </div>
                  {unmet.length > 0 && (<div …>대응 경험이 없는 요구항목 {unmet.length}개 — … {unmet.join(', ')}</div>)} */}
              {reqTerms.length > 0 && (
                <>
                  <div className="flex items-baseline gap-2 mb-[10px]">
                    <span className="text-[12.5px] font-bold text-brand">요구용어 충족</span>
                    <span className="text-[11px] text-[#8a877d]">
                      {metTerms.length} / {reqTerms.length}
                    </span>
                  </div>
                  {metTerms.length > 0 ? (
                    <div className="flex flex-wrap gap-[6px] mb-4">
                      {metTerms.map((t) => (
                        <span
                          key={t}
                          className="text-[11px] font-semibold px-[10px] py-[3px] rounded-[13px] border text-brand bg-[#eef2e8] border-[#d7e0cd]"
                        >
                          ✓ {t}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="m-0 mb-4 text-[11.5px] text-[#8a877d]">
                      아직 덮은 요구용어가 없습니다.
                    </p>
                  )}

                  <div className="flex items-baseline gap-2 mb-[10px]">
                    <span className="text-[12.5px] font-bold text-[#8a6d2c]">보완 필요</span>
                    <span className="text-[11px] text-[#8a877d]">
                      {gapTerms.length}개 · 대응 경험 없음
                    </span>
                  </div>
                  {gapTerms.length > 0 ? (
                    <div className="flex flex-wrap gap-[6px] mb-1">
                      {gapTerms.map((t) => (
                        <span
                          key={t}
                          className="text-[11px] font-semibold px-[10px] py-[3px] rounded-[13px] border text-[#8a6d2c] bg-[#faf6ea] border-[#ece2c8]"
                        >
                          · {t}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="m-0 text-[11.5px] text-[#5a7a5f]">
                      모든 요구용어에 대응 경험이 있습니다.
                    </p>
                  )}
                </>
              )}
              {match.data?.note && (
                <div className="mt-3 px-3 py-2 rounded-[9px] bg-[#f3f1ea] text-[11.5px] text-[#7c7a70] leading-[1.6]">
                  {match.data.note}
                </div>
              )}
            </Section>

            <Section className="p-5">
              <div className="flex items-center justify-between mb-3">
                <h2 className="m-0 text-[16px] font-bold text-heading">문항별 진행 현황</h2>
                <span className="text-[11.5px] text-[#a8a599]">저장 분량 기준</span>
              </div>
              {questions?.length ? (
                <div className="flex flex-col gap-[2px]">
                  {questions.map((item) => {
                    const sel = qId === item.id
                    const st = qStatus(item)
                    return (
                      <div
                        key={item.id}
                        onClick={() => setQId(item.id)}
                        className={cn(
                          'flex items-center gap-[10px] px-[10px] py-[11px] rounded-[9px] cursor-pointer',
                          sel ? 'bg-[#f4f7f1]' : 'bg-transparent',
                        )}
                      >
                        <span
                          className="w-[22px] h-[22px] flex-none rounded-full grid place-items-center text-[11px] font-bold text-white"
                          style={{ background: progressDot[st] }}
                        >
                          {item.question_no}
                        </span>
                        <span className="flex-1 text-[12.5px] font-semibold text-[#3a3830] whitespace-nowrap overflow-hidden text-ellipsis">
                          {shortLabel(item.question_text)}
                        </span>
                        <span
                          className="text-[11px] font-bold whitespace-nowrap"
                          style={{ color: statusColors[st] }}
                        >
                          {st}
                        </span>
                        <span className="text-[10.5px] text-[#a8a599] w-[62px] text-right">
                          {(item.content_md ?? '').trim().length}/
                          {item.max_chars ?? DEFAULT_MAX}
                        </span>
                      </div>
                    )
                  })}
                </div>
              ) : (
                <p className="m-0 text-xs text-[#8a877d]">문항을 추가하면 여기에 표시됩니다.</p>
              )}
            </Section>
          </div>
        </div>
      )}
    </div>
  )
}
