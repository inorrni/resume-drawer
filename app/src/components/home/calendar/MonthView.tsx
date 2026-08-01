import { useMemo, useState } from 'react'
import { cn } from '@/lib/cn'
import { useHashParam } from '@/lib/useHashNav'
import { EVENT_STYLES } from '@/data/mockData'
import type { CalEvent } from '@/types'
import type { Job } from '@/types/domain'

// 월간 뷰 — **실제 날짜 격자**.
//
// 예전에는 1~35 를 그린 목업이었다(10일 강조·8~14일 점이 하드코딩).
// 지금은 실제 달을 그리고 그 위에 두 가지를 얹는다:
//   · 공고 **마감일**(rd_jobs.deadline) — 누르면 공고 상세로 간다
//   · 내 일정(rd_events) — 요일 기반이라 그 요일마다 반복 표시된다
// 홈에 따로 있던 "공고 마감 일정" 섹션은 이 뷰로 합쳤다.

const MONTH_DOW = ['일', '월', '화', '수', '목', '금', '토']

/** 마감까지 남은 일수로 색을 정한다(공고 목록 표와 같은 기준). */
function urgencyColor(deadline: string): string {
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
  events: CalEvent[]
}

export function MonthView({ jobs, events }: Props) {
  const [, setJobDetail] = useHashParam('job')
  const [cursor, setCursor] = useState(() => new Date())

  const year = cursor.getFullYear()
  const month = cursor.getMonth()
  const monthKey = `${year}-${String(month + 1).padStart(2, '0')}`

  // 날짜 → 그 날 마감인 공고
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

  // 요일 → 내 일정(rd_events 는 요일 기반이라 매주 반복된다)
  const byWeekday = useMemo(() => {
    const m = new Map<number, CalEvent[]>()
    for (const e of events) {
      const list = m.get(e.day)
      if (list) list.push(e)
      else m.set(e.day, [e])
    }
    return m
  }, [events])

  const firstDow = new Date(year, month, 1).getDay()
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const prevMonthDays = new Date(year, month, 0).getDate()
  const todayKey = ymd(new Date())

  // 6주 격자(42칸) — 앞뒤 달 날짜는 흐리게.
  const cells = Array.from({ length: 42 }, (_, i) => {
    const dayNum = i - firstDow + 1
    if (dayNum < 1) return { label: prevMonthDays + dayNum, muted: true, key: null as string | null }
    if (dayNum > daysInMonth)
      return { label: dayNum - daysInMonth, muted: true, key: null as string | null }
    return {
      label: dayNum,
      muted: false,
      key: `${monthKey}-${String(dayNum).padStart(2, '0')}` as string | null,
    }
  })

  const monthJobCount = jobs.filter((j) => j.deadline?.slice(0, 7) === monthKey).length

  return (
    <div>
      <div className="flex items-center justify-between mb-[10px]">
        <button
          onClick={() => setCursor(new Date(year, month - 1, 1))}
          className="w-7 h-7 grid place-items-center rounded-md text-[#8a877d] cursor-pointer hover:bg-[#f3f1ea]"
        >
          ‹
        </button>
        <div className="flex items-baseline gap-2">
          <span className="text-[14px] font-bold text-heading">
            {year}년 {month + 1}월
          </span>
          <span className="text-[11.5px] text-[#8a877d]">공고 마감 {monthJobCount}건</span>
        </div>
        <button
          onClick={() => setCursor(new Date(year, month + 1, 1))}
          className="w-7 h-7 grid place-items-center rounded-md text-[#8a877d] cursor-pointer hover:bg-[#f3f1ea]"
        >
          ›
        </button>
      </div>

      <div className="grid grid-cols-7 mb-[6px]">
        {MONTH_DOW.map((d, i) => (
          <div
            key={d}
            className={cn(
              'text-center text-[11px] font-semibold py-1',
              i === 0 ? 'text-[#c4472f]' : i === 6 ? 'text-[#4a5a8a]' : 'text-faint',
            )}
          >
            {d}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1">
        {cells.map((c, i) => {
          const hits = c.key ? (byDate.get(c.key) ?? []) : []
          const evs = c.muted ? [] : (byWeekday.get(i % 7) ?? [])
          const isToday = c.key === todayKey
          return (
            <div
              key={i}
              className={cn(
                'min-h-[68px] rounded-lg px-[5px] pt-[5px] pb-1 flex flex-col gap-[2px] text-[12px] font-semibold overflow-hidden',
                c.muted ? 'bg-[#fcfbf7] text-[#c9c6bb]' : 'bg-[#faf9f4] text-[#4a483f]',
              )}
            >
              <span
                className={cn(
                  'self-start px-[5px] rounded-full leading-[18px]',
                  isToday && 'bg-brand text-white',
                )}
              >
                {c.label}
              </span>

              {/* 공고 마감 — 누르면 상세로 */}
              {hits.slice(0, 2).map((j) => (
                <span
                  key={j.id}
                  onClick={() => setJobDetail(j.id)}
                  title={`${j.company ?? ''} ${j.title} — 마감`}
                  className="block truncate text-[9.5px] font-semibold text-white px-[4px] py-[1px] rounded-[3px] cursor-pointer hover:brightness-110"
                  style={{ background: urgencyColor(j.deadline!) }}
                >
                  {j.company ?? j.title}
                </span>
              ))}
              {hits.length > 2 && (
                <span
                  className="text-[9.5px] font-medium text-[#8a877d]"
                  title={hits.map((j) => j.title).join('\n')}
                >
                  +{hits.length - 2}건 마감
                </span>
              )}

              {/* 내 일정(요일 반복) */}
              {evs.slice(0, 1).map((e, k) => (
                <span
                  key={k}
                  title={`${e.title} ${e.time}`}
                  className="flex items-center gap-[3px] text-[9.5px] font-medium text-[#6a675e] truncate"
                >
                  <span
                    className="w-[5px] h-[5px] rounded-full flex-none"
                    style={{ background: EVENT_STYLES[e.cl].dot }}
                  />
                  {e.title}
                </span>
              ))}
            </div>
          )
        })}
      </div>

      <div className="mt-3 text-[11px] text-[#a8a599]">
        색 막대 = 공고 마감(빨강 = D-7 이내). 클릭하면 공고 상세로 이동합니다. · 점 = 내 일정(요일 반복)
      </div>
    </div>
  )
}
