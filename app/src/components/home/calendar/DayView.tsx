import { EVENT_STYLES } from '@/data/mockData'
import type { CalEvent } from '@/types'
import type { Job } from '@/types/domain'
import type { Memo } from '@/api/memos'
import { fmtDayLabel, gridHours, gridRange, ROW_H, ymd } from './calDate'
import { DayMarks } from './DayMarks'

interface Props {
  date: Date
  events: CalEvent[]
  jobs: Job[]
  memos: Memo[]
  onJob: (id: string) => void
}

/**
 * 일간 뷰 — **선택한 날짜 하루**.
 *
 * 원본(요일만 저장하던 시절)은 오늘이 무슨 요일이든 늘 화요일 일정만 보여 줬다:
 *   const HOURS = Array.from({ length: 10 }, (_, i) => 9 + i)   // 09~18 고정
 *   const dayEvents = events.filter((e) => e.day === 1)         // day 1 = 화요일 하드코딩
 *   <div className="text-[13px] font-bold text-brand mb-[10px]">화요일 일정</div>
 * 2026-08-03: 날짜 기준으로 바꾸고, 시간대를 넓히고(calDate.gridRange),
 * 공고 마감·공고 메모·종일 일정을 격자 위에 얹었다.
 */
export function DayView({ date, events, jobs, memos, onJob }: Props) {
  const key = ymd(date)
  const dayEvents = events.filter((e) => e.date === key)
  const timed = dayEvents.filter((e) => !e.allDay)
  const allDay = dayEvents.filter((e) => e.allDay)
  const { start, end } = gridRange(dayEvents)
  const height = (end - start) * ROW_H
  const isToday = key === ymd(new Date())

  return (
    <div>
      <div className="flex items-baseline gap-2 mb-[10px]">
        <span className="text-[13px] font-bold text-brand">{fmtDayLabel(date)}</span>
        {isToday && (
          <span className="text-[10.5px] font-bold text-white bg-brand px-[7px] py-px rounded-[9px]">
            오늘
          </span>
        )}
        <span className="text-[11.5px] text-[#a8a599]">일정 {dayEvents.length}건</span>
      </div>

      {/* 시각이 없는 것들 — 공고 마감 · 공고 메모 · 종일 일정 */}
      <DayMarks
        date={key}
        jobs={jobs}
        memos={memos}
        allDayEvents={allDay}
        onJob={onJob}
        className="mb-2"
      />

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
          className="flex-1 relative"
          style={{
            height,
            backgroundImage: `repeating-linear-gradient(#f0eee6 0 1px,transparent 1px ${ROW_H}px)`,
            borderTop: '1px solid #f0eee6',
          }}
        >
          {timed.length === 0 && (
            <div className="absolute inset-0 grid place-items-center text-[12px] text-faint">
              이 날은 시간 일정이 없어요.
            </div>
          )}
          {timed.map((e) => {
            const s = EVENT_STYLES[e.cl]
            return (
              <div
                key={e.id}
                onClick={() => e.jobId && onJob(e.jobId)}
                title={e.jobId ? '연결된 공고로 이동' : e.title}
                className={`absolute left-2 right-2 rounded-lg px-[11px] py-[7px] overflow-hidden ${
                  e.jobId ? 'cursor-pointer hover:brightness-[.97]' : ''
                }`}
                style={{
                  top: (e.s - start) * ROW_H + 2,
                  height: Math.max(22, (e.e - e.s) * ROW_H - 4),
                  background: s.bg,
                  borderLeft: `3px solid ${s.border}`,
                  color: s.text,
                }}
              >
                <span className="text-[13px] font-bold leading-[1.25]">{e.title}</span>
                <div className="text-[11px] opacity-[.72] mt-[3px]">{e.time}</div>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
