import { useEffect, useMemo, useRef, useState } from 'react'
import { Icon } from '@/lib/icons'
import { Section } from '@/components/ui/Section'
// 탭(상세 분석·성향 히스토리·비교 분석)은 제거했다(2026-07-29 지시) — 성향 프로파일만 남긴다.
// 되살릴 경우 `traitTabLabels`·`TraitTab` 과 함께 이 import 를 푼다.
// import { TabsUnderline } from '@/components/ui/TabsUnderline'
import { useQueryClient } from '@tanstack/react-query'
import { useProfile, useSaveTraitScores } from '@/hooks/useProfile'
import { useCards } from '@/hooks/useCards'
import { readFiles } from '@/lib/ingest/readFiles'
import { createMasker } from '@/lib/ingest/mask'
import { MASK_LABELS } from '@/lib/ingest/pipeline'
import {
  analyzeTraitsFromFiles,
  versionLabel,
  type TraitAnalysis,
  type TraitMeta,
  type TraitResult,
  type TraitSnapshot,
} from '@/api/traits'
import { friendlyError } from '@/lib/friendlyError'
import {
  // 탭 제거(2026-07-29) — 라벨 상수는 data/traitData.ts 에 남겨 뒀다.
  // traitTabLabels,
  traitRows,
  // 척도 안내·해석 가이드를 화면에서 뺐다(2026-07-27) — 되살릴 때 함께 푼다.
  // scaleNums,
  // guideRows,
  // basisBlocks 목업은 더 쓰지 않는다 — 근거는 EF analyze-traits 결과(trait_meta.results)에서 온다.
  // basisBlocks,
  // type TraitTab,
} from '@/data/traitData'

// 성향 분석 | 내 프로파일 (trait) 중앙 뷰.
//
// ⚠️ 복원본이다. 2026-07-27 에 이 파일을 통째로 덮어써 원본을 잃었고,
//    원본 목업 `docs/목업/최종/Resume Drawer.dc.html` 800~900줄 + `@/data/traitData.ts` 로 재구성했다.
//    (앞으로 교체는 주석 처리 후 확인·삭제 — 리포 CLAUDE.md "코드 교체 규칙" 참조)
//
// 원본과 **의도적으로 다른 점**(사용자 지시):
//  1. 우측 AI 패널(TraitChat)을 쓰지 않는다.
//  2. **백분위(0~100)를 없애고 −5 ~ +5 (10단계) 척도**로 바꿨다.
//     `평균(전체)` 비교 계열도 되살리지 않았다 — 사용자가 1명이라 모집단 평균이 존재하지 않고,
//     없는 비교군을 그리는 것은 이번에 걷어낸 목업과 같은 문제다.
//  3. 산출 근거(근거/판단/결과물)를 별도 패널이 아니라 **지표마다 본문에 인라인**으로 붙였다.
//
// 2026-07-29 변경:
//  4. 근거가 **업로드 파일 + 승인 경험카드(역량 태그 + STAR)** 두 갈래가 됐다.
//     카드는 EF 가 DB 에서 직접 읽으므로 여기서는 개수만 보여 준다.
//  5. 제목 옆 **버전 드롭다운**. 분석하면 major(v3), 슬라이더를 고쳐 저장하면 minor(v3.1).
//     과거 버전을 고르면 그 시점의 값·근거·코멘트를 **읽기 전용**으로 보여 준다.
//  6. 탭(상세 분석·성향 히스토리·비교 분석)을 없앴다.

// (복원 단계에서 쓰던 0~100 → −5~+5 변환 `toScale` 은 실분석 배선 후 불필요해져 제거)

/** 값(−5~+5) → 레이더 반지름 비율(0~1). */
const radiusRatio = (v: number) => (v + 5) / 10

function radarPoints(values: number[], radius: number, cx: number, cy: number): string {
  return values
    .map((v, i) => {
      const a = (Math.PI * 2 * i) / values.length - Math.PI / 2
      const r = radiusRatio(v) * radius
      return `${cx + r * Math.cos(a)},${cy + r * Math.sin(a)}`
    })
    .join(' ')
}

/** 값에 따른 색 — 음수는 보완, 양수는 강점. */
const valueColor = (v: number) => (v > 0 ? '#3a5a40' : v < 0 ? '#b0553f' : '#8a877d')

/** 분석 전에 보여줄 예시 종합 코멘트(약 500자). 분석하면 Solar 결과로 대체된다. */
const SAMPLE_COMMENT =
  '아직 분석하지 않았습니다. 성향이 드러나는 파일(강점검사·성격검사 결과, 동료 피드백, ' +
  '자기서술 등)을 올리고 성향 분석을 실행하면, 각 지표의 값과 그렇게 판단한 근거가 ' +
  '자료의 문장에서 뽑혀 채워집니다. 근거를 찾지 못한 항목은 0(기본값)으로 두고 ' +
  '"자료에서 근거를 찾지 못함"이라고 표시합니다 — 없는 근거로 점수를 만들지 않습니다.'

export function TraitView() {
  const { data: profile } = useProfile()
  const { data: cards } = useCards()
  const saveScores = useSaveTraitScores()
  const qc = useQueryClient()
  /** 방금 받은 분석 결과. 프로필 재조회를 기다리지 않고 바로 화면에 쓴다. */
  const [fresh, setFresh] = useState<TraitAnalysis | null>(null)

  const meta = (profile?.trait_meta ?? {}) as TraitMeta
  const analyzed = !!fresh || !!meta.computed_at
  /** 분석 근거로 쓰이는 승인 카드 수. 실제 조회는 EF 가 하고 여기서는 안내만 한다. */
  const approvedCount = (cards ?? []).filter((c) => c.status === 'approved').length

  // 지표별 값(−5~+5). 저장본이 있으면 그것으로 시작한다.
  const [values, setValues] = useState<Record<string, number>>({})
  const [baseline, setBaseline] = useState<string>('')
  useEffect(() => {
    if (!profile) return
    const saved = (profile.trait_scores ?? {}) as Record<string, number>
    const next = Object.fromEntries(
      traitRows.map((r) => [r.name, typeof saved[r.name] === 'number' ? saved[r.name] : 0]),
    )
    setValues(next)
    setBaseline(JSON.stringify(next))
  }, [profile])

  const setValue = (name: string, v: number) =>
    setValues((s) => ({ ...s, [name]: Math.max(-5, Math.min(5, v)) }))
  const dirty = baseline !== '' && JSON.stringify(values) !== baseline

  // ── 버전 ──
  // history 는 최신순. 분석 직후에는 프로필 재조회가 끝나기 전이라 `fresh` 를 앞에 얹는다.
  // **분석 기록이 하나라도 있으면 드롭다운을 띄운다** — 한 번도 분석하지 않았을 때만 없다.
  const history = useMemo<TraitSnapshot[]>(() => {
    const saved = Array.isArray(meta.history) ? meta.history : []
    // history 가 생기기 전(2026-07-29 이전) 분석 결과는 최상위에만 있다.
    // 그 한 벌도 버전 하나로 세어 드롭다운에 올린다 — 안 그러면 다시 분석할 때까지 안 뜬다.
    const h =
      saved.length || !meta.computed_at
        ? saved
        : [
            {
              version: meta.version ?? 1,
              revision: meta.revision ?? 0,
              computed_at: meta.computed_at,
              model: meta.model,
              source: meta.source ?? 'files',
              file_count: meta.file_count,
              card_count: meta.card_count,
              evidence: meta.evidence,
              results: meta.results,
              comment: meta.comment,
              // 이 시절 스냅샷에는 values 가 없다 — 현재 저장값이 곧 그 버전의 값이다.
              values: (profile?.trait_scores ?? {}) as Record<string, number>,
            },
          ]
    if (fresh && !h.some((s) => s.version === fresh.version && (s.revision ?? 0) === fresh.revision))
      return [
        {
          version: fresh.version,
          revision: fresh.revision,
          computed_at: fresh.computed_at,
          model: fresh.model,
          source: 'files+cards',
          file_count: fresh.file_count,
          card_count: fresh.card_count,
          evidence: fresh.evidence,
          results: fresh.results,
          comment: fresh.comment,
          values: fresh.values,
        },
        ...h,
      ]
    return h
  }, [meta, fresh, profile])

  /** null = 최신(편집 가능). 숫자쌍 키를 고르면 그 시점 스냅샷을 읽기 전용으로 본다. */
  const [verKey, setVerKey] = useState<string | null>(null)
  const keyOf = (s: TraitSnapshot) => `${s.version}.${s.revision ?? 0}`
  const viewing = verKey ? (history.find((s) => keyOf(s) === verKey) ?? null) : null
  const readOnly = !!viewing

  // 새 분석·새 저장으로 최신 버전이 바뀌면 과거 보기를 풀고 최신으로 돌아온다.
  const latestKey = history[0] ? keyOf(history[0]) : null
  useEffect(() => {
    if (verKey && !history.some((s) => keyOf(s) === verKey)) setVerKey(null)
  }, [history, verKey])

  // ── 파일 업로드 → 로컬 파싱·마스킹 → 분석 ──
  const fileRef = useRef<HTMLInputElement>(null)
  const [picked, setPicked] = useState<{ name: string; date: string; text: string }[]>([])
  const [maskHits, setMaskHits] = useState<{ kind: string; count: number }[]>([])
  const [busy, setBusy] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [note, setNote] = useState<string | null>(null)

  const onPick = async (files: FileList | null) => {
    if (!files?.length) return
    setErr(null)
    setNote(null)
    setBusy('파일을 읽는 중...')
    try {
      const read = await readFiles([...files])
      const failed = read.filter((r) => r.error)
      // 마스킹은 **브라우저에서** 끝낸다 — 원문은 서버로 가지 않는다.
      const masker = createMasker()
      const tally = new Map<string, number>()
      const out = read
        .filter((r) => !r.error && r.text.trim())
        .map((r) => {
          const m = masker.maskText(r.text)
          for (const h of m.hits) tally.set(h.kind, (tally.get(h.kind) ?? 0) + 1)
          return { name: r.name, date: r.date, text: m.text }
        })
      setPicked(out)
      setMaskHits([...tally.entries()].map(([kind, count]) => ({ kind, count })))
      if (failed.length)
        setErr(`읽지 못한 파일 ${failed.length}개: ${failed.map((f) => f.name).join(', ')}`)
      if (!out.length) setErr((e) => e ?? '읽을 수 있는 내용이 없습니다.')
    } catch (e) {
      setErr(e instanceof Error ? e.message : '파일을 읽지 못했습니다.')
    } finally {
      setBusy(null)
    }
  }

  const runAnalyze = async () => {
    // 파일이 없어도 승인 카드가 있으면 진행한다 — 둘 다 없을 때만 막는다.
    if (!picked.length && approvedCount === 0) return
    setErr(null)
    setNote(null)
    setBusy('성향을 분석하는 중... (20~30초)')
    try {
      const r = await analyzeTraitsFromFiles(picked)
      setFresh(r)
      setVerKey(null) // 새 분석 결과가 최신이 된다 — 과거 보기 중이었다면 푼다.
      const next = Object.fromEntries(
        traitRows.map((row) => [row.name, r.results[row.name]?.value ?? 0]),
      )
      setValues(next)
      setBaseline(JSON.stringify(next))
      if (r.note) setNote(r.note)
      // 서버가 rd_profiles 에 저장했으므로 프로필도 다시 읽어 온다(새로고침 후에도 남게).
      void qc.invalidateQueries({ queryKey: ['profile'] })
    } catch (e) {
      setErr(e instanceof Error ? e.message : friendlyError(e))
    } finally {
      setBusy(null)
    }
  }

  const saveEdits = async () => {
    setErr(null)
    try {
      const snap = await saveScores.mutateAsync(values)
      setBaseline(JSON.stringify(values))
      setFresh(null) // 프로필 재조회 결과(= 방금 적립한 버전)를 그대로 쓴다.
      setNote(
        snap
          ? `조정한 값을 ${versionLabel(snap)} 로 저장했어요.`
          : '조정한 값을 저장했어요. (분석 전이라 버전은 매기지 않습니다)',
      )
    } catch (e) {
      setErr(friendlyError(e))
    }
  }

  // ── 화면에 그릴 값 — 과거 버전을 보는 중이면 그 스냅샷에서, 아니면 편집 중인 현재 값에서 ──
  const shownValues = viewing ? (viewing.values ?? {}) : values
  const evidenceShown = (viewing ? viewing.evidence : (fresh?.evidence ?? meta.evidence)) ?? []

  const axisNames = traitRows.map((r) => r.name)
  const axisValues = axisNames.map((n) => shownValues[n] ?? 0)

  const ranked = useMemo(
    () => traitRows.map((r) => ({ ...r, v: shownValues[r.name] ?? 0 })).sort((a, b) => b.v - a.v),
    [shownValues],
  )

  const overallComment = viewing
    ? viewing.comment || SAMPLE_COMMENT
    : fresh?.comment || meta.comment || SAMPLE_COMMENT

  /**
   * 지표 이름 → 근거/판단/결과물.
   * 분석했으면 Solar 결과를, 아니면 없음(목업 basisBlocks 는 더 쓰지 않는다).
   */
  const basisOf = (name: string): TraitResult | null =>
    viewing
      ? (viewing.results?.[name] ?? null)
      : (fresh?.results?.[name] ?? meta.results?.[name] ?? null)

  return (
    <div className="px-[30px] pt-[6px] pb-[34px]">
      {/* hero */}
      <div className="flex items-start justify-between gap-6 px-1 pt-[22px] pb-4">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="m-0 text-[32px] font-extrabold tracking-[-1px] text-heading">
              성향 분석 | 내 프로파일
            </h1>
            {/* 버전 선택 — 분석하면 v1→v2(major), 슬라이더 조정 저장하면 v2→v2.1(minor) */}
            {history.length > 0 && (
              <select
                value={verKey ?? latestKey ?? ''}
                onChange={(e) => setVerKey(e.target.value === latestKey ? null : e.target.value)}
                className="h-[32px] px-[10px] border border-[#e0dccf] rounded-[9px] bg-white text-[13px] font-semibold text-[#4a483f] cursor-pointer hover:bg-[#f3f1ea]"
              >
                {history.map((s, i) => (
                  <option key={keyOf(s)} value={keyOf(s)}>
                    {versionLabel(s)}
                    {i === 0 ? ' (현재)' : ''} ·{' '}
                    {new Date(s.computed_at).toLocaleDateString('ko-KR', {
                      month: '2-digit',
                      day: '2-digit',
                    })}
                    {s.source === 'edit' ? ' 조정' : ' 분석'}
                  </option>
                ))}
              </select>
            )}
          </div>
          <p className="mt-[11px] text-[15px] text-[#7c7a70]">
            {readOnly
              ? `${versionLabel(viewing!)} 시점의 프로파일을 보고 있습니다 — 조정은 잠겨 있어요.`
              : '업로드한 파일과 승인한 경험카드(역량 태그·STAR)를 함께 분석합니다.'}
          </p>
        </div>
        <div className="flex items-center gap-[10px]">
          {note && <span className="text-[12px] text-[#5a7a5f]">{note}</span>}
          {readOnly && (
            <button
              onClick={() => setVerKey(null)}
              className="flex items-center gap-[6px] h-[42px] px-4 border border-[#e0dccf] rounded-[10px] bg-white text-[13px] font-semibold text-[#4a483f] cursor-pointer hover:bg-[#f3f1ea]"
            >
              <Icon name="refresh" />
              현재 버전으로
            </button>
          )}
          {dirty && !readOnly && (
            <button
              onClick={saveEdits}
              disabled={saveScores.isPending}
              className="flex items-center gap-[6px] h-[42px] px-4 border border-[#e0dccf] rounded-[10px] bg-white text-[13px] font-semibold text-[#4a483f] cursor-pointer hover:bg-[#f3f1ea] disabled:opacity-50"
            >
              <Icon name="check" />
              {saveScores.isPending ? '저장 중...' : '조정 저장'}
            </button>
          )}
          <input
            ref={fileRef}
            type="file"
            multiple
            accept=".md,.txt,.pdf"
            className="sr-only"
            onChange={(e) => {
              void onPick(e.target.files)
              e.target.value = ''
            }}
          />
          <button
            onClick={() => fileRef.current?.click()}
            disabled={!!busy}
            className="flex items-center gap-[7px] h-[42px] px-4 border border-[#e0dccf] rounded-[10px] bg-white text-[13px] font-semibold text-[#4a483f] cursor-pointer hover:bg-[#f3f1ea] disabled:opacity-50"
          >
            <Icon name="upload" />
            파일 추가
          </button>
          {/* 파일이 없어도 승인 카드가 있으면 분석할 수 있다(카드는 서버가 직접 읽는다). */}
          <button
            onClick={runAnalyze}
            disabled={!!busy || (picked.length === 0 && approvedCount === 0)}
            title={
              picked.length === 0 && approvedCount === 0
                ? '성향 파일을 올리거나 경험카드를 승인해 주세요.'
                : undefined
            }
            className="flex items-center gap-[7px] h-[42px] px-5 border-none rounded-[10px] bg-brand text-white text-[13.5px] font-bold cursor-pointer shadow-[0_2px_5px_rgba(58,90,64,.22)] hover:bg-brand-dark disabled:opacity-50"
          >
            <Icon name="wand" />
            {busy ? '처리 중...' : analyzed ? '다시 분석' : '성향 분석'}
          </button>
        </div>
      </div>

      {/* 탭(상세 분석·성향 히스토리·비교 분석) 제거 — 2026-07-29 지시. 되살릴 때 이 블록을 푼다.
      <TabsUnderline
        tabs={traitTabLabels.map((label) => ({ key: label, label }))}
        value={tab}
        onChange={setTab}
        className="border-b border-card mb-5"
      />
      */}

      {/* 근거 — 업로드 파일 · 마스킹 결과 · 승인 경험카드 수 */}
      <Section className="p-[18px] mb-4">
        <div className="flex items-center gap-2 mb-2">
          <h2 className="m-0 text-[14.5px] font-bold text-heading">분석 근거</h2>
          <span className="text-[11.5px] text-[#8a877d]">
            {picked.length
              ? `파일 선택 ${picked.length}개`
              : evidenceShown.length
                ? `분석에 쓰인 파일 ${evidenceShown.length}개`
                : '선택한 파일 없음'}
          </span>
          <span className="flex items-center gap-[5px] text-[11.5px] text-[#4a483f] bg-[#eef2e8] border border-[#d7e0cd] px-[9px] py-[3px] rounded-[13px]">
            <Icon name="check" />
            승인 경험카드{' '}
            {viewing ? `${viewing.card_count ?? 0}장 (이 버전)` : `${approvedCount}장`}
          </span>
          {busy && <span className="text-[11.5px] text-brand">{busy}</span>}
        </div>

        <p className="mt-0 mb-2 text-[11px] text-[#a8a599] leading-[1.6]">
          경험카드의 <b>역량 태그</b>와 <b>STAR 본문</b>은 서버가 직접 읽어 파일과 함께
          분석합니다. 승인한 카드만 쓰입니다.
        </p>

        <div className="flex flex-wrap gap-[6px]">
          {(picked.length ? picked : evidenceShown).map((f) => (
              <span
                key={f.name}
                className="flex items-center gap-[5px] text-[11.5px] text-[#4a483f] bg-[#f3f1ea] px-[9px] py-[4px] rounded-[13px]"
              >
                <Icon name="fileSm" />
                {f.name}
                {f.date && <span className="text-[#a8a599]">{f.date}</span>}
              </span>
            ))}
          </div>

          {maskHits.length > 0 && (
            <div className="mt-3 px-3 py-2 rounded-[9px] bg-[#eef2e8] border border-[#d7e0cd] text-[11.5px] text-[#3a5a40] leading-[1.6]">
              브라우저에서 가린 항목:{' '}
              {maskHits
                .map((h) => `${MASK_LABELS[h.kind] ?? h.kind} ${h.count}건`)
                .join(' · ')}
              <span className="text-[#7c9b7f]"> — 가린 뒤의 발췌만 전송됩니다.</span>
            </div>
          )}

          {note && (
            <div className="mt-3 px-3 py-2 rounded-[9px] bg-[#f3f1ea] text-[11.5px] text-[#7c7a70] leading-[1.6]">
              {note}
            </div>
          )}

          {err && (
            <div className="mt-3 px-3 py-2 rounded-[9px] bg-[#fdf0ec] border border-[#f0d5cc] text-[12px] text-[#a4442c]">
              {err}
            </div>
          )}
      </Section>

      <div className="grid grid-cols-[360px_minmax(0,1fr)] gap-4 items-start">
          {/* ── 좌: 레이더 → 강점 Top3 → 보완 Top3 → 종합 코멘트 (세로 나열) ── */}
          <div className="flex flex-col gap-4 min-w-0">
            <Section className="p-5">
              <h2 className="m-0 mb-3 text-[16px] font-bold text-heading">성향 프로파일 요약</h2>
              <svg viewBox="0 0 280 280" className="w-full">
                {[0.25, 0.5, 0.75, 1].map((r) => (
                  <polygon
                    key={r}
                    points={axisNames
                      .map((_, i) => {
                        const a = (Math.PI * 2 * i) / axisNames.length - Math.PI / 2
                        return `${140 + 100 * r * Math.cos(a)},${140 + 100 * r * Math.sin(a)}`
                      })
                      .join(' ')}
                    fill={r === 1 ? '#faf9f4' : 'none'}
                    stroke="#e6e2d6"
                  />
                ))}
                {axisNames.map((n, i) => {
                  const a = (Math.PI * 2 * i) / axisNames.length - Math.PI / 2
                  return (
                    <line
                      key={n}
                      x1={140}
                      y1={140}
                      x2={140 + 100 * Math.cos(a)}
                      y2={140 + 100 * Math.sin(a)}
                      stroke="#ece8dc"
                    />
                  )
                })}
                <polygon
                  points={radarPoints(axisValues, 100, 140, 140)}
                  fill="rgba(58,90,64,.22)"
                  stroke="#3a5a40"
                  strokeWidth={2}
                />
                {axisNames.map((n, i) => {
                  const a = (Math.PI * 2 * i) / axisNames.length - Math.PI / 2
                  return (
                    <text
                      key={n}
                      x={140 + 122 * Math.cos(a)}
                      y={140 + 122 * Math.sin(a)}
                      textAnchor="middle"
                      dominantBaseline="middle"
                      fill="#6a675e"
                      style={{ fontSize: 10, fontWeight: 600 }}
                    >
                      {n}
                    </text>
                  )
                })}
              </svg>
              <div className="mt-2 flex items-center justify-center gap-2 text-[11.5px] text-[#7c7a70]">
                <span className="w-[10px] h-[10px] rounded-full bg-brand" />내 성향 (−5 ~ +5)
              </div>
            </Section>

            {/* 성향 척도 안내·성향 해석 가이드는 제거했다(2026-07-27 지시) —
                이 자리에는 강점/보완 Top 3 와 종합 코멘트를 세로로 나열한다.
                되살릴 경우 `scaleNums`·`guideRows` 를 다시 쓰면 된다.

            <Section className="p-5">
              <h2>성향 척도 안내</h2> … (scaleNums 그라데이션 바)
            </Section>
            <Section className="p-5">
              <h2>성향 해석 가이드</h2> … (guideRows 낮을 때/높을 때)
            </Section>
            */}

            {/* 강점 Top 3 */}
            <Section className="p-5">
              <div className="text-[13px] font-bold text-brand mb-3">강점 Top 3</div>
              <div className="flex flex-col gap-[10px]">
                {ranked.slice(0, 3).map((r, i) => (
                  <div key={r.name} className="flex items-center gap-[9px]">
                    <span className="w-[20px] h-[20px] flex-none rounded-full bg-[#eef2e8] text-brand grid place-items-center text-[10.5px] font-bold">
                      {i + 1}
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className="text-[12.5px] font-semibold text-[#3a3830]">{r.name}</div>
                      <div className="text-[10px] text-[#a8a599]">{r.sub}</div>
                    </div>
                    <span
                      className="text-[14px] font-extrabold"
                      style={{ color: valueColor(r.v) }}
                    >
                      {r.v > 0 ? `+${r.v}` : r.v}
                    </span>
                  </div>
                ))}
              </div>
            </Section>

            {/* 보완 필요 Top 3 */}
            <Section className="p-5">
              <div className="text-[13px] font-bold text-[#b0553f] mb-3">보완 필요 Top 3</div>
              <div className="flex flex-col gap-[10px]">
                {ranked
                  .slice(-3)
                  .reverse()
                  .map((r, i) => (
                    <div key={r.name} className="flex items-center gap-[9px]">
                      <span className="w-[20px] h-[20px] flex-none rounded-full bg-[#f6e2dd] text-[#b0553f] grid place-items-center text-[10.5px] font-bold">
                        {i + 1}
                      </span>
                      <div className="flex-1 min-w-0">
                        <div className="text-[12.5px] font-semibold text-[#3a3830]">{r.name}</div>
                        <div className="text-[10px] text-[#a8a599]">{r.sub}</div>
                      </div>
                      <span
                        className="text-[14px] font-extrabold"
                        style={{ color: valueColor(r.v) }}
                      >
                        {r.v > 0 ? `+${r.v}` : r.v}
                      </span>
                    </div>
                  ))}
              </div>
            </Section>

            {/* 종합 코멘트 — 500자 */}
            <Section className="p-5">
              <div className="flex items-baseline justify-between mb-2">
                <div className="text-[13px] font-bold text-heading">종합 코멘트</div>
                <span className="text-[10.5px] text-[#a8a599]">{overallComment.length}자</span>
              </div>
              <p className="m-0 text-[12.5px] text-[#4a483f] leading-[1.85] whitespace-pre-wrap">
                {overallComment}
              </p>
            </Section>
          </div>

          {/* ── 우: 지표 목록(값 + 근거 설명) + 요약 ── */}
          <div className="flex flex-col gap-4 min-w-0">
            <Section className="p-5">
              <div className="flex items-baseline gap-2 mb-1">
                <h2 className="m-0 text-[16px] font-bold text-heading">성향 지표</h2>
                <span className="text-[11.5px] text-[#8a877d]">
                  {readOnly
                    ? `−5 ~ +5 · ${versionLabel(viewing!)} 기록 (읽기 전용)`
                    : '−5 ~ +5 · 슬라이더로 직접 조정'}
                </span>
              </div>
              <p className="mt-0 mb-4 text-[11.5px] text-[#a8a599] leading-[1.6]">
                각 지표 아래에 <b>그렇게 판단한 근거</b>를 함께 표시합니다.
                {!readOnly && ' 조정해 저장하면 소수 버전(.1)이 올라갑니다.'}
              </p>

              <div className="flex flex-col">
                {traitRows.map((r) => {
                  const v = shownValues[r.name] ?? 0
                  const b = basisOf(r.name)
                  return (
                    <div key={r.name} className="py-[14px] border-b border-[#f4f2ea] last:border-0">
                      <div className="flex items-center gap-3">
                        <span className="w-[26px] h-[26px] flex-none rounded-[8px] bg-[#f3f1ea] text-[#7c9b7f] grid place-items-center">
                          <Icon name={r.icon} />
                        </span>
                        <div className="w-[104px] flex-none">
                          <div className="text-[13px] font-bold text-[#3a3830]">{r.name}</div>
                          <div className="text-[10px] text-[#a8a599] leading-[1.35]">{r.sub}</div>
                        </div>
                        <span
                          className="w-[34px] flex-none text-[16px] font-extrabold text-center"
                          style={{ color: valueColor(v) }}
                        >
                          {v > 0 ? `+${v}` : v}
                        </span>
                        <input
                          type="range"
                          min={-5}
                          max={5}
                          step={1}
                          value={v}
                          disabled={readOnly}
                          onChange={(e) => setValue(r.name, Number(e.target.value))}
                          className="flex-1 accent-[#3a5a40] cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
                        />
                      </div>

                      {/* 산출 근거 — 원본 우측 패널의 basisBlocks 를 지표 아래로 */}
                      <div className="mt-[10px] ml-[38px] rounded-[9px] bg-[#faf9f4] px-3 py-[10px]">
                        {b ? (
                          <div className="flex flex-col gap-[6px] text-[11.5px] leading-[1.6]">
                            <div>
                              <span className="font-bold text-[#5a7a5f]">근거</span>
                              <span className="text-[#4a483f]"> · {b.geun}</span>
                            </div>
                            <div>
                              <span className="font-bold text-[#5a7a5f]">판단</span>
                              <span className="text-[#4a483f]"> · {b.pan}</span>
                            </div>
                            <div>
                              <span className="font-bold text-[#5a7a5f]">결과물</span>
                              <span className="text-[#4a483f]"> · {b.gyeol}</span>
                            </div>
                          </div>
                        ) : (
                          <div className="text-[11.5px] text-[#a8a599]">
                            {analyzed
                              ? '이 항목은 자료에서 근거를 찾지 못했습니다(값 0).'
                              : '아직 분석하지 않았습니다 — 성향 파일을 올리고 성향 분석을 실행하면 이 자리에 판단 근거가 표시됩니다.'}
                          </div>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            </Section>

            {/* 성향 요약(강점/보완 Top3 · 종합 코멘트)은 좌측 열로 옮겼다(2026-07-27 지시).
                여기에는 지표 목록만 둔다. */}
          </div>
      </div>
    </div>
  )
}
