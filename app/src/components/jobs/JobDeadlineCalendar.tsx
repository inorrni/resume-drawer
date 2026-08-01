import { useEffect, useMemo, useState } from 'react'
import { cn } from '@/lib/cn'
import { useHashParam } from '@/lib/useHashNav'
import type { Job } from '@/types/domain'

// 공고 **마감일** 달력. 홈과 공고 탐색 우측 패널이 함께 쓴다.
//
// 홈의 기존 일정 캘린더는 요일(월~일) × 시간 격자라 특정 날짜(마감일)를 얹을 자리가 없다.
// 그래서 날짜 기반 달력을 따로 두고, 점 = 그 날 마감인 공고로 표시한다.
// 공고를 누르면 상세(`#/jobs?job=<id>`)로 간다.

const DOW = ['일', '월', '화', '수', '목', '금', '토']

/** 마감까지 남은 일수로 색을 정한다(목록 표의 마감 색과 같은 기준). */
export function deadlineDot(deadline: string): string {
  const d = Math.ceil((new Date(deadline).getTime() - Date.now()) / 86400000)
  if (d < 0) return '#b3b0a5'
  if (d <= 7) return '#c4472f'
  if (d <= 30) return '#a07d2c'
  return '#3a5a40'
}

const ymd = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

interface Props {
  jobs: Job[]
  /** 아래 목록에 몇 건까지 보여줄지(날짜를 고르지 않았을 때) */
  listLimit?: number
  /** 목록 영역을 감출지 — 달력만 필요할 때 */
  hideList?: boolean
  /**
   * 주어진 높이를 꽉 채우고 **달력·목록이 각자 스크롤**하게 한다(공고 탐색 우측 패널용).
   * 기본값 false 로 둔 이유: 홈도 이 컴포넌트를 쓰는데 거기서는 페이지가 통째로 스크롤되므로
   * 높이를 잡으면 달력이 찌그러진다. 회귀를 막으려고 옵션으로 뺐다.
   */
  fillHeight?: boolean
  /**
   * 상세 화면에서 보고 있는 공고 — 그 마감일 달로 넘기고 날짜를 선택 상태로 만든다.
   * 목록으로 돌아오면(null) 사용자가 고르던 상태를 건드리지 않는다(2026-07-29 요청).
   */
  focusJob?: Job | null
}

export function JobDeadlineCalendar({
  jobs,
  listLimit = 6,
  hideList = false,
  fillHeight = false,
  focusJob = null,
}: Props) {
  const [, setDetailId] = useHashParam('job')
  const [cursor, setCursor] = useState(() => new Date())
  const [picked, setPicked] = useState<string | null>(null)

  // 상세 화면의 공고를 따라간다 — 그 마감일 달로 넘기고 날짜를 선택 상태로 둔다.
  // 마감일이 없는(상시) 공고는 달력에 얹을 자리가 없어 그냥 둔다.
  const focusDeadline = focusJob?.deadline?.slice(0, 10) ?? null
  useEffect(() => {
    if (!focusDeadline) return
    const d = new Date(focusDeadline)
    if (Number.isNaN(d.getTime())) return
    setCursor(new Date(d.getFullYear(), d.getMonth(), 1))
    setPicked(focusDeadline)
  }, [focusDeadline])

  const byDate = useMemo(() => {
    const m = new Map<string, Job[]>()
    for (const j of jobs) {
      if (!j.deadline) continue
      const k = j.deadline.slice(0, 10)
      const list = m.get(k)
      if (list) list.push(j)
      else m.set(k, [j])
    }
    return m
  }, [jobs])

  const year = cursor.getFullYear()
  const month = cursor.getMonth()
  const monthKey = `${year}-${String(month + 1).padStart(2, '0')}`
  const firstDow = new Date(year, month, 1).getDay()
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const todayKey = ymd(new Date())

  const cells: (number | null)[] = [
    ...Array.from({ length: firstDow }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ]

  const listed = picked
    ? (byDate.get(picked) ?? [])
    : jobs
        .filter((j) => j.deadline?.slice(0, 7) === monthKey)
        .sort((a, b) => (a.deadline ?? '').localeCompare(b.deadline ?? ''))
        .slice(0, listLimit)

  const shift = (n: number) => {
    setCursor(new Date(year, month + n, 1))
    setPicked(null)
  }

  return (
    <div className={cn(fillHeight && 'h-full min-h-0 flex flex-col')}>
      {/* 달력 블록 — fillHeight 면 자리가 부족할 때 이 블록만 스크롤한다(패널 전체는 고정).
          이전: 'flex-[3_1_0%] …' (남은 높이를 3:2 로 나눠 **늘어남**) → 달력 아래 빈 공간이 크게 남았다.
          지금은 flex-initial(= flex: 0 1 auto) — 달력 자연 높이만 차지하고, 늘지는 않되
          자리가 부족하면 min-h-[150px] 까지 줄며 이 블록만 스크롤한다(2026-07-29 요청).
          min-h 를 남겨 둔 이유: 아래 목록이 커질 때 달력이 0px 로 짜부라지지 않게. */}
      <div
        className={cn(
          fillHeight && 'flex-initial min-h-[150px] overflow-y-auto dc-scroll pr-[2px]',
        )}
      >
      <div className="flex items-center justify-between mb-3">
        <button
          onClick={() => shift(-1)}
          className="w-6 h-6 grid place-items-center rounded-md text-[#8a877d] cursor-pointer hover:bg-[#f3f1ea]"
        >
          ‹
        </button>
        <span className="text-[13.5px] font-bold text-heading">
          {year}년 {month + 1}월
        </span>
        <button
          onClick={() => shift(1)}
          className="w-6 h-6 grid place-items-center rounded-md text-[#8a877d] cursor-pointer hover:bg-[#f3f1ea]"
        >
          ›
        </button>
      </div>

      <div className="grid grid-cols-7 gap-y-[2px]">
        {DOW.map((d, i) => (
          <div
            key={d}
            className={cn(
              'h-6 grid place-items-center text-[10.5px] font-bold',
              i === 0 ? 'text-[#c4472f]' : i === 6 ? 'text-[#4a5a8a]' : 'text-[#a8a599]',
            )}
          >
            {d}
          </div>
        ))}
        {cells.map((n, i) => {
          if (n === null) return <div key={`b${i}`} />
          const key = `${monthKey}-${String(n).padStart(2, '0')}`
          const hits = byDate.get(key) ?? []
          const isToday = key === todayKey
          const isPicked = key === picked
          return (
            <div
              key={n}
              onClick={() => setPicked(hits.length ? (isPicked ? null : key) : null)}
              title={hits.length ? `${hits.length}건 마감` : ''}
              className={cn(
                'h-[30px] flex flex-col items-center justify-center rounded-[7px] text-[11.5px]',
                hits.length ? 'cursor-pointer hover:bg-[#f3f1ea]' : '',
                isPicked
                  ? 'bg-brand text-white'
                  : isToday
                    ? 'font-bold text-brand'
                    : 'text-[#4a483f]',
              )}
            >
              <span className="leading-none">{n}</span>
              <span className="h-[4px] mt-[2px] flex gap-[2px]">
                {hits.slice(0, 3).map((j) => (
                  <span
                    key={j.id}
                    className="w-[4px] h-[4px] rounded-full"
                    style={{ background: isPicked ? '#fff' : deadlineDot(j.deadline!) }}
                  />
                ))}
              </span>
            </div>
          )
        })}
      </div>

      <div className="mt-2 text-[10.5px] text-[#a8a599]">
        점 = 그 날 마감인 공고. 날짜를 누르면 아래에 표시됩니다.
      </div>
      </div>

      {!hideList && (
        <div
          className={cn(
            'mt-4 pt-4 border-t border-[#f0eee6]',
            // 이번 달/선택일 목록은 건수가 늘 수 있어 **이 블록이 따로 스크롤**한다.
            // 최소 높이를 주어 달력에 밀려 0px 가 되지 않게 한다(위 달력 블록 주석 참조).
            fillHeight && 'flex-[2_1_0%] min-h-[96px] flex flex-col',
          )}
        >
          <div className="text-[12.5px] font-bold text-heading mb-3 flex-none">
            {picked ? `${picked.slice(5).replace('-', '/')} 마감 공고` : '이번 달 마감 공고'}
          </div>
          {listed.length ? (
            <div
              className={cn(
                'flex flex-col gap-[11px]',
                fillHeight && 'flex-1 min-h-0 overflow-y-auto dc-scroll pr-[2px]',
              )}
            >
              {listed.map((j) => (
                <div
                  key={j.id}
                  onClick={() => setDetailId(j.id)}
                  // 상세로 보고 있는 공고는 목록에서도 짚어 준다(어느 항목을 보는 중인지 알려면 필요).
                  className={cn(
                    'flex items-center gap-[10px] cursor-pointer group rounded-[7px] px-[5px] -mx-[5px]',
                    j.id === focusJob?.id && 'bg-[#eef2e8]',
                  )}
                >
                  <span
                    className="w-[3px] h-8 rounded-sm flex-none"
                    style={{ background: j.deadline ? deadlineDot(j.deadline) : '#d3cfc2' }}
                  />
                  <div className="flex-1 min-w-0">
                    <div className="text-[11px] text-[#8a877d]">
                      {j.deadline?.slice(5).replace('-', '/')} · {j.company ?? '기관미상'}
                    </div>
                    <div className="text-xs text-[#3a3830] mt-[2px] line-clamp-2 group-hover:text-brand">
                      {j.title}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="m-0 text-xs text-[#a8a599]">해당 기간에 마감인 공고가 없습니다.</p>
          )}
        </div>
      )}
    </div>
  )
}
