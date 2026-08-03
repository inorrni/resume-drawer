import { useMemo } from 'react'
import { cn } from '@/lib/cn'
import { EVENT_STYLES } from '@/data/mockData'
import type { CalEvent } from '@/types'
import type { Job } from '@/types/domain'
import type { Memo } from '@/api/memos'
import { ymd } from './calDate'
import { urgencyColor } from './DayMarks'

// 월간 뷰 — **실제 날짜 격자**.
//
// 예전에는 1~35 를 그린 목업이었다(10일 강조·8~14일 점이 하드코딩).
// 지금은 실제 달을 그리고 그 위에 세 가지를 얹는다:
//   · 공고 **마감일**(rd_jobs.deadline) — 누르면 공고 상세로 간다
//   · 공고 **메모**(rd_memos.due_date)  — 누르면 그 공고 상세로 간다 (2026-08-03)
//   · 내 **일정**(rd_events)            — 그 날짜에 한 번만 (2026-08-03)
// 홈에 따로 있던 "공고 마감 일정" 섹션은 이 뷰로 합쳤다.
//
// 2026-08-03 이전에는 일정에 날짜가 없어 **요일로 매핑**했다. 한 번짜리 일정이
// 매주 그 요일마다 반복 표시되던 원인이다. 원본:
//   const byWeekday = useMemo(() => { ...e.day 로 Map<number, CalEvent[]> ... }, [events])
//   const evs = c.muted ? [] : (byWeekday.get(i % 7) ?? [])
// 달 이동(cursor)도 이 뷰가 자체 state 로 갖고 있었는데, 네 뷰가 같은 날짜를 보도록
// Calendar 로 올렸다(원본: const [cursor, setCursor] = useState(() => new Date())).

const MONTH_DOW = ['일', '월', '화', '수', '목', '금', '토']

const MEMO_DOT: Record<string, string> = {
  yellow: '#e2c94e',
  green: '#6f8f66',
  beige: '#cdae7d',
}

interface Props {
  date: Date
  jobs: Job[]
  events: CalEvent[]
  memos: Memo[]
  onJob: (id: string) => void
  onPickDay: (d: Date) => void
}

export function MonthView({ date, jobs, events, memos, onJob, onPickDay }: Props) {
  const year = date.getFullYear()
  const month = date.getMonth()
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

  // 날짜 → 내 일정
  const evByDate = useMemo(() => {
    const m = new Map<string, CalEvent[]>()
    for (const e of events) {
      const list = m.get(e.date)
      if (list) list.push(e)
      else m.set(e.date, [e])
    }
    return m
  }, [events])

  // 날짜 → 공고 메모
  const memoByDate = useMemo(() => {
    const m = new Map<string, Memo[]>()
    for (const x of memos) {
      if (!x.due_date) continue
      const list = m.get(x.due_date)
      if (list) list.push(x)
      else m.set(x.due_date, [x])
    }
    return m
  }, [memos])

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
  const monthEventCount = events.filter((e) => e.date.slice(0, 7) === monthKey).length

  return (
    <div>
      <div className="flex items-baseline justify-center gap-2 mb-[10px] text-[11.5px] text-[#8a877d]">
        <span>공고 마감 {monthJobCount}건</span>
        <span>·</span>
        <span>내 일정 {monthEventCount}건</span>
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
          const evs = c.key ? (evByDate.get(c.key) ?? []) : []
          const notes = c.key ? (memoByDate.get(c.key) ?? []) : []
          const isToday = c.key === todayKey
          return (
            <div
              key={i}
              onClick={() => c.key && onPickDay(new Date(year, month, Number(c.label)))}
              title={c.key ? '이 날 일간 뷰로' : undefined}
              className={cn(
                'min-h-[68px] rounded-lg px-[5px] pt-[5px] pb-1 flex flex-col gap-[2px] text-[12px] font-semibold overflow-hidden',
                c.muted
                  ? 'bg-[#fcfbf7] text-[#c9c6bb]'
                  : 'bg-[#faf9f4] text-[#4a483f] cursor-pointer hover:bg-[#f3f1ea]',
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
                  onClick={(ev) => {
                    ev.stopPropagation()
                    onJob(j.id)
                  }}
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

              {/* 공고 메모 — 누르면 그 공고 상세로 */}
              {notes.slice(0, 1).map((m) => (
                <span
                  key={m.id}
                  onClick={(ev) => {
                    ev.stopPropagation()
                    if (m.job_id) onJob(m.job_id)
                  }}
                  title={m.body || m.title}
                  className={cn(
                    'flex items-center gap-[3px] text-[9.5px] font-medium text-[#6a675e] truncate',
                    m.job_id && 'cursor-pointer hover:text-ink',
                  )}
                >
                  <span
                    className="w-[5px] h-[5px] rounded-[1px] flex-none"
                    style={{ background: MEMO_DOT[m.color] ?? '#e2c94e' }}
                  />
                  {m.title || m.body}
                </span>
              ))}

              {/* 내 일정 — 그 날짜에 한 번만 */}
              {evs.slice(0, 2).map((e) => (
                <span
                  key={e.id}
                  onClick={(ev) => {
                    ev.stopPropagation()
                    if (e.jobId) onJob(e.jobId)
                  }}
                  title={`${e.title} ${e.allDay ? '종일' : e.time}`}
                  className={cn(
                    'flex items-center gap-[3px] text-[9.5px] font-medium text-[#6a675e] truncate',
                    e.jobId && 'cursor-pointer hover:text-ink',
                  )}
                >
                  <span
                    className="w-[5px] h-[5px] rounded-full flex-none"
                    style={{ background: EVENT_STYLES[e.cl].dot }}
                  />
                  {e.title}
                </span>
              ))}
              {evs.length > 2 && (
                <span className="text-[9.5px] font-medium text-[#8a877d]">
                  +{evs.length - 2}건
                </span>
              )}
            </div>
          )
        })}
      </div>

      <div className="mt-3 text-[11px] text-[#a8a599]">
        색 막대 = 공고 마감(빨강 = D-7 이내) · 동그란 점 = 내 일정 · 네모 점 = 공고 메모.
        누르면 연결된 공고 상세로, 날짜 칸을 누르면 그 날 일간 뷰로 갑니다.
      </div>
    </div>
  )
}
