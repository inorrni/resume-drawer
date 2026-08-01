import { useState } from 'react'
import { Icon } from '@/lib/icons'
import { SegTabs } from '@/components/ui/SegTabs'
import { calDef, calLegend, EVENT_STYLES } from '@/data/mockData'
import type { CalEvent, CalView, EventColor } from '@/types'
import {
  useCreateEvent,
  useDeleteEvent,
  useEvents,
} from '@/hooks/useEvents'
import { useJobs } from '@/hooks/useJobs'
import type { EventRow } from '@/api/events'
import { WeekView } from './WeekView'
import { TimelineView } from './TimelineView'
import { DayView } from './DayView'
import { MonthView } from './MonthView'

interface CalendarProps {
  cal: CalView
  onCal: (v: CalView) => void
}

const WEEKDAYS = ['월', '화', '수', '목', '금', '토', '일']
const COLOR_OPTS: { key: EventColor; label: string }[] = [
  { key: 'green', label: '초록' },
  { key: 'dgreen', label: '진초록' },
  { key: 'beige', label: '베이지' },
  { key: 'blue', label: '파랑' },
  { key: 'yellow', label: '노랑' },
]

const fmtHour = (h: number) =>
  `${String(Math.floor(h)).padStart(2, '0')}:${h % 1 ? '30' : '00'}`

function toCalEvent(e: EventRow): CalEvent {
  return {
    title: e.title,
    day: e.weekday,
    s: e.start_hour,
    e: e.end_hour,
    cl: e.color as EventColor,
    bell: e.bell,
    time: `${fmtHour(e.start_hour)} - ${fmtHour(e.end_hour)}`,
  }
}

const EMPTY = { title: '', weekday: 0, start_hour: 10, end_hour: 11, color: 'green' as EventColor }

/** 홈 일정 캘린더. 이벤트는 rd_events 실쿼리 배선(추가/삭제 + 빈 상태). 원본 104–219. */
export function Calendar({ cal, onCal }: CalendarProps) {
  const { data: rows } = useEvents()
  // 월간 뷰에 공고 마감일을 함께 얹는다(홈의 별도 "공고 마감 일정" 섹션을 여기로 합쳤다).
  const { data: jobs } = useJobs()
  const jobRows = jobs ?? []
  const createEvent = useCreateEvent()
  const deleteEvent = useDeleteEvent()

  const eventRows = rows ?? []
  const events = eventRows.map(toCalEvent)

  const [adding, setAdding] = useState(false)
  const [form, setForm] = useState(EMPTY)

  const submit = () => {
    if (!form.title.trim()) return
    createEvent.mutate(
      {
        title: form.title.trim(),
        weekday: form.weekday,
        start_hour: form.start_hour,
        end_hour: Math.max(form.end_hour, form.start_hour + 0.5),
        color: form.color,
      },
      { onSuccess: () => { setForm(EMPTY); setAdding(false) } },
    )
  }

  const num =
    'h-9 w-[70px] border border-[#e0dccf] rounded-lg bg-white px-2 text-[13px] text-ink outline-none focus:border-brand'
  const sel =
    'h-9 border border-[#e0dccf] rounded-lg bg-white px-2 text-[13px] text-ink outline-none focus:border-brand'

  return (
    <div>
      <div className="flex items-center justify-between mb-[18px] flex-wrap gap-3">
        <h2 className="text-[19px] font-bold text-heading">일정 캘린더</h2>
        <div className="flex items-center gap-4">
          <SegTabs tabs={calDef} value={cal} onChange={onCal} />
          <button
            onClick={() => setAdding((v) => !v)}
            className="flex items-center gap-[5px] h-8 px-3 rounded-lg border border-[#e0dccf] bg-white text-[12px] font-semibold text-[#5a5647] cursor-pointer hover:bg-[#f3f1ea]"
          >
            <Icon name="plus" size={14} />
            일정 추가
          </button>
        </div>
      </div>

      {adding && (
        <div className="mb-4 border border-[#e0dccf] rounded-[11px] p-3 bg-[#faf9f4] flex flex-wrap items-center gap-2">
          <input
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            placeholder="일정 제목"
            className="h-9 flex-1 min-w-[160px] border border-[#e0dccf] rounded-lg bg-white px-3 text-[13px] text-ink outline-none focus:border-brand"
          />
          <select
            value={form.weekday}
            onChange={(e) => setForm({ ...form, weekday: Number(e.target.value) })}
            className={sel}
          >
            {WEEKDAYS.map((d, i) => (
              <option key={d} value={i}>{d}요일</option>
            ))}
          </select>
          <input
            type="number" min={9} max={18} step={0.5}
            value={form.start_hour}
            onChange={(e) => setForm({ ...form, start_hour: Number(e.target.value) })}
            className={num}
          />
          <span className="text-muted text-sm">~</span>
          <input
            type="number" min={9} max={18} step={0.5}
            value={form.end_hour}
            onChange={(e) => setForm({ ...form, end_hour: Number(e.target.value) })}
            className={num}
          />
          <select
            value={form.color}
            onChange={(e) => setForm({ ...form, color: e.target.value as EventColor })}
            className={sel}
          >
            {COLOR_OPTS.map((c) => (
              <option key={c.key} value={c.key}>{c.label}</option>
            ))}
          </select>
          <span
            className="w-5 h-5 rounded-full"
            style={{ background: EVENT_STYLES[form.color].dot }}
          />
          <button
            onClick={submit}
            disabled={createEvent.isPending}
            className="h-9 px-3 rounded-lg bg-brand text-white text-[12.5px] font-semibold cursor-pointer hover:bg-brand-dark disabled:opacity-60"
          >
            {createEvent.isPending ? '추가 중...' : '추가'}
          </button>
          <button
            onClick={() => { setForm(EMPTY); setAdding(false) }}
            className="h-9 px-3 rounded-lg border border-[#e6e2d6] bg-white text-[12.5px] font-semibold text-[#5a5647] cursor-pointer hover:bg-[#f3f1ea]"
          >
            취소
          </button>
        </div>
      )}

      {cal === 'week' && <WeekView events={events} />}
      {cal === 'timeline' && (
        <TimelineView
          events={events}
          onDelete={(i) => {
            const row = eventRows[i]
            if (row) deleteEvent.mutate(row.id)
          }}
        />
      )}
      {cal === 'day' && <DayView events={events} />}
      {cal === 'month' && <MonthView jobs={jobRows} events={events} />}

      {/* 범례 */}
      <div className="flex justify-center gap-[22px] mt-[18px]">
        {calLegend.map((l) => (
          <div
            key={l.label}
            className="flex items-center gap-[6px] text-[11.5px] text-muted"
          >
            <span
              className="w-[11px] h-[11px] rounded-[3px]"
              style={{ background: l.color }}
            />
            {l.label}
          </div>
        ))}
      </div>
    </div>
  )
}
