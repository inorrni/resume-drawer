import { useMemo, useState } from 'react'
import { Icon } from '@/lib/icons'
import { Section } from '@/components/ui/Section'
import { Calendar } from './calendar/Calendar'
import { MemoBoard } from './MemoBoard'
// 2026-08-03: 홈에서 일러스트·신규 공고 위젯을 뺐다(요청). 되살릴 수 있게 import 만 주석으로 남긴다.
// import { DeskIllustration } from './DeskIllustration'
// import { useHashParam } from '@/lib/useHashNav'
import { useJobs } from '@/hooks/useJobs'
import { useCards } from '@/hooks/useCards'
import { useApplications, useDraftDocs } from '@/hooks/useApplications'
import type { DraftDoc } from '@/api/applications'
import type { CalView } from '@/types'
import type { AppStatus } from '@/types/domain'

interface HomeViewProps {
  cal: CalView
  onCal: (v: CalView) => void
}

// 홈 대시보드 (마이 서랍).
//
// 예전에는 이 화면 전체가 목업이었다 — 지원 96건, 추천 공고 "삼성전자 87%" 처럼
// **존재하지 않는 공고에 계산되지 않은 점수**가 첫 화면에 떠 있었다.
// "환각을 만들지 않는다"는 이 프로젝트의 전제와 정면으로 어긋나서, 전부 실데이터로 바꾸거나
// 근거를 만들 수 없는 위젯은 없앴다. 지금 이 화면의 숫자는 모두 DB 집계다.

/** rd_applications.status → 화면 라벨·색. ERD 의 enum 그대로. */
const STAGES: { key: AppStatus; label: string; bg: string; fg: string }[] = [
  { key: 'saved', label: '저장함', bg: '#f3f1ea', fg: '#6a675e' },
  { key: 'drafting', label: '작성 중', bg: '#e4e9f5', fg: '#4a5a8a' },
  { key: 'confirmed', label: '확정', bg: '#faf1d8', fg: '#a07d2c' },
  { key: 'applied', label: '지원 완료', bg: '#e6efe1', fg: '#3a5a40' },
]

const DIST_COLORS = ['#3a5a40', '#7d9b76', '#cdae7d', '#b3b0a5']

export function HomeView({ cal, onCal }: HomeViewProps) {
  const { data: jobs } = useJobs()
  const { data: cards } = useCards()
  const { data: apps } = useApplications()
  const { data: drafts } = useDraftDocs()
  // 신규 공고 위젯과 함께 뺐다(공고 상세로 보내던 해시 파라미터).
  // const [, setJobDetail] = useHashParam('job')

  const jobRows = useMemo(() => jobs ?? [], [jobs])
  const cardRows = useMemo(() => cards ?? [], [cards])
  const appRows = useMemo(() => apps ?? [], [apps])

  const stageCounts = STAGES.map((s) => ({
    ...s,
    count: appRows.filter((a) => a.status === s.key).length,
  }))

  // 2026-08-03: 신규 공고 위젯 제거(요청). 공고는 '공고 탐색'에서 본다.
  // const freshJobs = useMemo(() => {
  //   const alive = jobRows.filter(
  //     (j) => !j.deadline || new Date(j.deadline).getTime() >= Date.now() - 86400000,
  //   )
  //   return [...alive]
  //     .sort((a, b) => b.collected_at.localeCompare(a.collected_at))
  //     .slice(0, 5)
  // }, [jobRows])

  // 작성 중 자소서를 **공고(지원)별로 묶는다** — 문항만 나열하면 어느 공고 것인지 매번 읽어야 했다.
  const draftGroups = useMemo(() => {
    const map = new Map<string, { key: string; label: string; items: DraftDoc[] }>()
    for (const d of drafts ?? []) {
      const key = d.application_id
      const job = d.application?.job
      const label = [job?.company, job?.title].filter(Boolean).join(' · ') || '(삭제된 공고)'
      const g = map.get(key) ?? { key, label, items: [] }
      g.items.push(d)
      map.set(key, g)
    }
    // 문항은 번호순으로(목록 순서가 자소서 순서와 같아야 헷갈리지 않는다).
    return [...map.values()].map((g) => ({
      ...g,
      items: [...g.items].sort((a, b) => (a.question_no ?? 0) - (b.question_no ?? 0)),
    }))
  }, [drafts])

  // 한 번에 한 공고만 편다. `null` = 아직 안 건드림 → 첫 공고를 연다, `''` = 전부 접음.
  const [openApp, setOpenApp] = useState<string | null>(null)
  const openKey = openApp ?? draftGroups[0]?.key ?? ''

  /** 문항을 고르면 매칭/자소서 화면의 **그 문항**으로 간다(지원·문항을 해시로 넘긴다). */
  const goDraft = (d: DraftDoc) => {
    window.location.hash = `#/match?app=${encodeURIComponent(
      d.application_id,
    )}&q=${encodeURIComponent(d.id)}`
  }

  const approved = cardRows.filter((c) => c.status === 'approved').length
  const pending = cardRows.filter((c) => c.status === 'pending').length

  // 데이터 분포 — 실제 보유량. 비율은 합계에서 계산한다(고정 퍼센트 금지).
  const dist = [
    { label: '승인 경험카드', n: approved },
    { label: '검토 대기 카드', n: pending },
    { label: '저장한 공고', n: jobRows.length },
    { label: '자소서 문항', n: drafts?.length ?? 0 },
  ].map((d, i) => ({ ...d, color: DIST_COLORS[i] }))
  const distTotal = dist.reduce((a, d) => a + d.n, 0)
  const donutBg = (() => {
    if (distTotal === 0) return '#eeece4'
    let acc = 0
    const stops = dist.map((d) => {
      const pct = (d.n / distTotal) * 100
      const seg = `${d.color} ${acc}% ${acc + pct}%`
      acc += pct
      return seg
    })
    return `conic-gradient(${stops.join(',')})`
  })()

  // 신규 공고 위젯에서만 쓰던 D-day 계산.
  // const dday = (deadline: string | null) => {
  //   if (!deadline) return '상시'
  //   const d = Math.ceil((new Date(deadline).getTime() - Date.now()) / 86400000)
  //   return d >= 0 ? `D-${d}` : '마감'
  // }

  return (
    <div className="px-[30px] pt-[6px] pb-[34px]">
      {/* hero */}
      <div className="flex items-start justify-between gap-6 px-1 pt-[22px] pb-[26px]">
        <div>
          <div className="flex items-center gap-[9px]">
            <h1 className="m-0 text-[34px] font-extrabold tracking-[-1px] text-[#26261f]">
              마이 서랍
            </h1>
            <span className="text-[#b3b0a5]">
              <Icon name="info" />
            </span>
          </div>
          <p className="mt-3 text-[15px] text-[#7c7a70]">
            오늘도 나를 성장시키는 한 걸음, 서랍을 열어 시작해보세요.
          </p>
        </div>
        {/* 2026-08-03: 책상 일러스트 제거(요청).
        <div className="w-[340px] h-[150px] flex-none">
          <DeskIllustration />
        </div> */}
      </div>

      {/* 지원 현황 + 나의 데이터 분포 — 한 줄에 나란히(2026-08-03 요청) */}
      <div className="grid grid-cols-[1.4fr_1fr] gap-5 items-stretch mb-5">
      <Section className="px-5 py-[18px]">
        <div className="flex items-baseline gap-[9px] mb-[14px]">
          <h2 className="m-0 text-[17px] font-bold text-heading">지원 현황</h2>
          <span className="text-xs text-[#8a877d]">총 {appRows.length}건</span>
        </div>
        {appRows.length === 0 ? (
          <p className="m-0 text-[12.5px] text-[#8a877d]">
            아직 지원이 없습니다. <b>매칭/자소서</b>에서 저장한 공고로 지원을 만들어 보세요.
          </p>
        ) : (
          <div className="grid grid-cols-4 gap-3">
            {stageCounts.map((s) => (
              <div
                key={s.key}
                className="rounded-[11px] px-[14px] py-3"
                style={{ background: s.bg }}
              >
                <div className="text-xs font-bold" style={{ color: s.fg }}>
                  {s.label}
                </div>
                <div
                  className="text-[24px] font-extrabold leading-none mt-2"
                  style={{ color: s.fg }}
                >
                  {s.count}
                </div>
              </div>
            ))}
          </div>
        )}
      </Section>

        {/* 데이터 분포 — 실제 보유량. 우측 열에 있던 것을 지원 현황 옆으로 옮겼다(2026-08-03 요청).
            비율(%)은 뺐다 — 보유 항목 수를 그대로 보는 편이 읽기 쉽다. */}
        <Section className="p-5">
          <h2 className="m-0 mb-[18px] text-[17px] font-bold text-heading">나의 데이터 분포</h2>
          <div className="flex items-center gap-[22px]">
            <div
              className="w-[118px] h-[118px] flex-none rounded-full grid place-items-center"
              style={{ background: donutBg }}
            >
              <div className="w-[74px] h-[74px] rounded-full bg-white grid place-items-center text-center">
                <div>
                  <div className="text-[11px] text-faint">총 {distTotal}</div>
                  <div className="text-xs font-bold text-[#3a3830]">항목</div>
                </div>
              </div>
            </div>
            <div className="flex-1 flex flex-col gap-[9px]">
              {dist.map((l) => (
                <div key={l.label} className="flex items-center gap-2">
                  <span
                    className="w-[11px] h-[11px] rounded-[3px] flex-none"
                    style={{ background: l.color }}
                  />
                  <span className="flex-1 text-[12.5px] text-[#4a483f]">{l.label}</span>
                  {/* 원본(퍼센트 표기):
                  <span className="text-[12.5px] font-bold text-ink">
                    {distTotal ? Math.round((l.n / distTotal) * 100) : 0}%
                  </span> */}
                  <span className="text-[12.5px] font-bold text-ink">{l.n}개</span>
                </div>
              ))}
            </div>
          </div>
        </Section>
      </div>

      {/* content grid */}
      <div className="grid grid-cols-[1.4fr_1fr] gap-5 items-start">
        {/* LEFT */}
        <div className="flex flex-col gap-5 min-w-0">
          <Section className="pt-[22px] px-[22px] pb-5">
            <Calendar cal={cal} onCal={onCal} />
          </Section>

          {/* 2026-08-03: 메모보드는 우측 '작성 중 자소서' 아래로 옮겼고, '기록 가져오기' 안내는 뺐다(요청).
          <div className="grid grid-cols-2 gap-5">
            <MemoBoard />

            <Section className="p-5 flex flex-col justify-center">
              <h2 className="m-0 mb-3 text-[17px] font-bold text-heading">기록 가져오기</h2>
              <p className="m-0 text-[12.5px] text-[#7c7a70] leading-[1.7]">
                볼트 폴더를 고르면 파싱·마스킹·클러스터링이 <b>브라우저 안에서</b> 끝나고,
                검색된 발췌만 전송해 STAR 카드를 만듭니다.
              </p>
              <a
                href="#/cards"
                className="mt-4 h-[38px] grid place-items-center border border-[#e6e2d6] rounded-[9px] bg-white text-[12.5px] font-semibold text-[#5a5647] no-underline hover:bg-[#f3f1ea]"
              >
                경험카드 화면으로
              </a>
            </Section>
          </div> */}
        </div>

        {/* RIGHT */}
        <div className="flex flex-col gap-5 min-w-0">
          {/* 2026-08-03: 신규 공고 위젯 제거(요청) — 공고는 '공고 탐색'에서 본다.
          <Section className="p-5">
            <div className="flex items-baseline gap-[9px] mb-4">
              <h2 className="m-0 text-[17px] font-bold text-heading">신규 공고</h2>
              <span className="text-xs text-[#8a877d]">최근 수집 {freshJobs.length}건</span>
            </div>
            ... (freshJobs 목록 + dday) ...
          </Section> */}

          {/* 작성 중 문서 = 자소서 문항. 공고(지원)별로 접었다 펴고, 문항을 누르면
              매칭/자소서 화면의 그 문항으로 이동한다(2026-08-03 요청). */}
          <Section className="p-5">
            <div className="flex items-baseline gap-[9px] mb-4">
              <h2 className="m-0 text-[17px] font-bold text-heading">작성 중 자소서</h2>
              <span className="text-xs text-[#8a877d]">
                공고 {draftGroups.length}개 · 문항 {drafts?.length ?? 0}개
              </span>
            </div>
            {!draftGroups.length ? (
              <p className="m-0 text-[12.5px] text-[#8a877d] leading-[1.7]">
                작성 중인 자소서가 없습니다. <b>매칭/자소서</b>에서 문항을 추가해 보세요.
              </p>
            ) : (
              <div className="flex flex-col gap-[6px]">
                {draftGroups.map((g) => {
                  const open = openKey === g.key
                  const done = g.items.filter(
                    (d) => (d.content_md ?? '').trim().length > 0,
                  ).length
                  return (
                    <div
                      key={g.key}
                      className="border border-card rounded-[11px] overflow-hidden"
                    >
                      <div
                        onClick={() => setOpenApp(open ? '' : g.key)}
                        className="flex items-center gap-[9px] px-3 py-[11px] cursor-pointer bg-[#faf9f4] hover:bg-[#f3f1ea]"
                      >
                        <span className="text-[#8a877d] flex-none flex">
                          <Icon name={open ? 'chevDown' : 'chevR'} />
                        </span>
                        <span className="flex-1 min-w-0 text-[12.5px] font-bold text-heading truncate">
                          {g.label}
                        </span>
                        <span className="text-[11px] text-[#8a877d] flex-none">
                          {done}/{g.items.length}
                        </span>
                      </div>

                      {open && (
                        <div className="flex flex-col gap-[13px] px-3 py-[13px]">
                          {g.items.map((d) => {
                            const len = (d.content_md ?? '').trim().length
                            const max = d.max_chars ?? 800
                            const pct = Math.min(100, Math.round((len / max) * 100))
                            return (
                              <div
                                key={d.id}
                                onClick={() => goDraft(d)}
                                title="이 문항으로 이동"
                                className="flex items-center gap-[11px] cursor-pointer rounded-[8px] hover:bg-[#f7f6f0]"
                              >
                                <span className="text-[#8a877d] flex-none">
                                  <Icon name="fileSm" />
                                </span>
                                <div className="flex-1 min-w-0">
                                  <div className="text-[12.5px] text-[#3a3830] truncate">
                                    {d.question_no}. {d.question_text}
                                  </div>
                                </div>
                                <div className="w-[70px] h-[6px] rounded-[4px] bg-[#eeece4] overflow-hidden flex-none">
                                  <div
                                    className="h-full rounded-[4px] bg-brand"
                                    style={{ width: `${pct}%` }}
                                  />
                                </div>
                                <span className="w-[34px] text-right text-xs font-bold text-[#4a483f] flex-none">
                                  {pct}%
                                </span>
                              </div>
                            )
                          })}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </Section>

          {/* 메모보드 — 좌측 하단에서 여기(작성 중 자소서 아래)로 옮겼다(2026-08-03 요청). */}
          <MemoBoard />

          {/* '나의 데이터 분포'는 위쪽 지원 현황 옆으로 옮겼다(2026-08-03 요청). */}
        </div>
      </div>
    </div>
  )
}
