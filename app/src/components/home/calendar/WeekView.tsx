import { Icon } from '@/lib/icons'
import { EVENT_STYLES } from '@/data/mockData'
import type { CalEvent } from '@/types'
import type { Job } from '@/types/domain'
import type { Memo } from '@/api/memos'
import { cn } from '@/lib/cn'
import { addDays, gridHours, gridRange, ROW_H, startOfWeek, ymd } from './calDate'
import { DayMarks } from './DayMarks'

const COL_W = 100 / 7
const DOW = ['월', '화', '수', '목', '금', '토', '일']

interface Props {
  date: Date
  events: CalEvent[]
  jobs: Job[]
  memos: Memo[]
  onJob: (id: string) => void
  onPickDay: (d: Date) => void
}

/**
 * 주간 뷰 — **선택한 날짜가 속한 주(월~일)의 실제 날짜**.
 *
 * 원본 헤더는 목업 상수를 그대로 썼다 — 날짜가 늘 8~14 였고 '오늘' 강조도 3번째 칸 고정이었다:
 *   import { weekDayLabels } from '@/data/mockData'
 *   {weekDayLabels.map((d, i) => ( ... i === 2 ? 오늘강조 : 평범 ... {d.day} {d.dow} ))}
 *   const HOURS = Array.from({ length: 10 }, (_, i) => 9 + i)  // 09~18 고정
 * 2026-08-03: 실제 날짜로 바꾸고 오늘을 날짜로 비교한다. 요일 머리를 누르면 그 날 일간 뷰로 간다.
 */
export function WeekView({ date, events, jobs, memos, onJob, onPickDay }: Props) {
  const monday = startOfWeek(date)
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i))
  const keys = days.map(ymd)
  const todayKey = ymd(new Date())

  const weekEvents = events.filter((e) => keys.includes(e.date))
  const timed = weekEvents.filter((e) => !e.allDay)
  const { start, end } = gridRange(weekEvents)
  const height = (end - start) * ROW_H

  return (
    <div>
      <div className="flex pl-[44px] mb-1">
        {days.map((d, i) => {
          const isToday = keys[i] === todayKey
          return (
            <div key={i} className="flex-1 text-center">
              <span
                onClick={() => onPickDay(d)}
                title="이 날 일간 뷰로"
                className={cn(
                  'cursor-pointer',
                  isToday
                    ? 'inline-flex items-center gap-1 text-[12.5px] font-bold text-white bg-brand px-[9px] py-[3px] rounded-[13px]'
                    : 'text-[12.5px] font-semibold text-muted hover:text-ink',
                )}
              >
                {d.getDate()} {DOW[i]}
              </span>
            </div>
          )
        })}
      </div>

      {/* 마감·메모·종일 줄 — 날짜별로 한 칸씩 */}
      <div className="flex pl-[44px] mb-1">
        {keys.map((k) => (
          <div key={k} className="flex-1 min-w-0 px-[3px]">
            <DayMarks
              date={k}
              jobs={jobs}
              memos={memos}
              allDayEvents={weekEvents.filter((e) => e.allDay && e.date === k)}
              onJob={onJob}
              compact
            />
          </div>
        ))}
      </div>

      <div className="flex">
        <div className="w-[44px] flex-none relative" style={{ height }}>
          {gridHours(start, end).map((h) => (
            <div
              key={h}
              className="absolute right-2 text-[10.5px] text-[#a8a599]"
              style={{ top: (h - start) * ROW_H - 6 }}
            >
              {String(h).padStart(2, '0')}:00
            </div>
          ))}
        </div>
        <div
          className="flex-1 relative rounded-[2px]"
          style={{
            height,
            backgroundImage: `repeating-linear-gradient(#f0eee6 0 1px,transparent 1px ${ROW_H}px)`,
            borderTop: '1px solid #f0eee6',
          }}
        >
          <div className="absolute inset-0 flex pointer-events-none">
            {days.map((_, i) => (
              <div
                key={i}
                className={cn('flex-1', keys[i] === todayKey && 'bg-[#f7f9f5]')}
                style={{ borderRight: i < 6 ? '1px solid #f4f2ea' : undefined }}
              />
            ))}
          </div>
          {timed.map((e) => {
            const s = EVENT_STYLES[e.cl]
            const col = keys.indexOf(e.date)
            if (col < 0) return null
            return (
              <div
                key={e.id}
                onClick={() => e.jobId && onJob(e.jobId)}
                title={e.jobId ? '연결된 공고로 이동' : `${e.title} ${e.time}`}
                className={cn(
                  'absolute rounded-[7px] px-2 py-[4px] overflow-hidden leading-[1.2]',
                  e.jobId && 'cursor-pointer hover:brightness-[.97]',
                )}
                style={{
                  left: `calc(${col * COL_W}% + 4px)`,
                  width: `calc(${COL_W}% - 8px)`,
                  top: (e.s - start) * ROW_H + 2,
                  height: Math.max(20, (e.e - e.s) * ROW_H - 4),
                  background: s.bg,
                  borderLeft: `3px solid ${s.border}`,
                  color: s.text,
                }}
              >
                <div className="flex items-center gap-1">
                  <span className="text-[11.5px] font-bold leading-[1.2] whitespace-nowrap overflow-hidden text-ellipsis">
                    {e.title}
                  </span>
                  {e.bell && (
                    <span className="inline-flex text-[#c99a1e]">
                      <Icon name="bellSm" />
                    </span>
                  )}
                </div>
                <div className="text-[10px] opacity-[.72] mt-[1px] whitespace-nowrap overflow-hidden text-ellipsis">
                  {e.time}
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
