import { useState } from 'react'
import { Icon } from '@/lib/icons'
import { SegTabs } from '@/components/ui/SegTabs'
import { calDef, EVENT_LABELS, EVENT_STYLES } from '@/data/mockData'
import type { CalEvent, CalView, EventColor } from '@/types'
import { useCreateEvent, useDeleteEvent, useEvents } from '@/hooks/useEvents'
import { useJobs } from '@/hooks/useJobs'
import { useMemos } from '@/hooks/useMemos'
import type { EventRow } from '@/api/events'
import { WeekView } from './WeekView'
import { TimelineView } from './TimelineView'
import { DayView } from './DayView'
import { MonthView } from './MonthView'
import {
  addDays,
  fmtDayLabel,
  fmtHour,
  startOfWeek,
  weekdayOf,
  ymd,
} from './calDate'

interface CalendarProps {
  cal: CalView
  onCal: (v: CalView) => void
}

const COLOR_OPTS = (Object.keys(EVENT_LABELS) as EventColor[]).map((key) => ({
  key,
  label: EVENT_LABELS[key],
}))

function toCalEvent(e: EventRow): CalEvent {
  return {
    id: e.id,
    title: e.title,
    date: e.event_date,
    allDay: e.all_day,
    // 주간 격자 열 번호. 예전에는 DB 의 weekday 를 그대로 썼지만 이제 날짜가 원본이다.
    day: weekdayOf(new Date(`${e.event_date}T00:00:00`)),
    s: e.start_hour,
    e: e.end_hour,
    cl: e.color as EventColor,
    bell: e.bell,
    jobId: e.job_id,
    time: e.all_day ? '종일' : `${fmtHour(e.start_hour)} - ${fmtHour(e.end_hour)}`,
  }
}

const emptyForm = (date: Date) => ({
  title: '',
  event_date: ymd(date),
  all_day: false,
  start_hour: 10,
  end_hour: 11,
  color: 'green' as EventColor,
  job_id: '',
})

/**
 * 홈 일정 캘린더.
 *
 * 2026-08-03: 네 뷰가 **한 날짜(cursor)** 를 함께 본다. 예전에는 월간만 자체 cursor 를 갖고
 * 나머지는 '이번 주/화요일' 이 하드코딩돼 있어서, 뷰를 바꾸면 보고 있던 기간이 사라졌다.
 * 이동 단위는 뷰에 맞춘다(일간=하루, 주간·타임라인=한 주, 월간=한 달).
 */
export function Calendar({ cal, onCal }: CalendarProps) {
  const { data: rows } = useEvents()
  // 월간 뷰에 공고 마감일을 함께 얹는다(홈의 별도 "공고 마감 일정" 섹션을 여기로 합쳤다).
  const { data: jobs } = useJobs()
  // 공고 상세에서 남긴 메모 중 날짜(due_date)가 있는 것을 캘린더에 얹는다(2026-08-03 요청).
  const { data: memos } = useMemos()
  const jobRows = jobs ?? []
  const memoRows = (memos ?? []).filter((m) => !!m.due_date)
  const createEvent = useCreateEvent()
  const deleteEvent = useDeleteEvent()

  /**
   * 캘린더의 항목을 누르면 그 공고 상세로 간다(2026-08-03 요청).
   *
   * 원본은 월간 뷰 안에서 `useHashParam('job')` 의 setter 를 썼는데, 그 setter 는
   * **현재 화면 키를 유지**한다 — 홈에서 누르면 `#/home?job=<id>` 가 돼서 아무 일도
   * 일어나지 않았다(공고 상세는 `#/jobs?job=<id>` 에서만 열린다). 한 번에 쓴다.
   */
  const openJob = (id: string) => {
    window.location.hash = `#/jobs?job=${encodeURIComponent(id)}`
  }

  const events = (rows ?? []).map(toCalEvent)

  const [cursor, setCursor] = useState(() => new Date())
  const [adding, setAdding] = useState(false)
  const [form, setForm] = useState(() => emptyForm(new Date()))

  // 이동 단위는 뷰마다 다르다.
  const step = (dir: 1 | -1) => {
    if (cal === 'day') setCursor((d) => addDays(d, dir))
    else if (cal === 'month')
      setCursor((d) => new Date(d.getFullYear(), d.getMonth() + dir, 1))
    else setCursor((d) => addDays(d, dir * 7))
  }

  const rangeLabel = (() => {
    if (cal === 'day') return fmtDayLabel(cursor)
    if (cal === 'month') return `${cursor.getFullYear()}년 ${cursor.getMonth() + 1}월`
    const s = startOfWeek(cursor)
    const e = addDays(s, 6)
    return `${s.getMonth() + 1}.${s.getDate()} ~ ${e.getMonth() + 1}.${e.getDate()}`
  })()

  const openAdd = () => {
    setForm(emptyForm(cursor))
    setAdding((v) => !v)
  }

  const submit = () => {
    if (!form.title.trim()) return
    const d = new Date(`${form.event_date}T00:00:00`)
    createEvent.mutate(
      {
        title: form.title.trim(),
        event_date: form.event_date,
        all_day: form.all_day,
        // weekday 는 구 데이터·구 조회 호환용으로 날짜에서 계산해 같이 넣는다.
        weekday: weekdayOf(d),
        start_hour: form.all_day ? 0 : form.start_hour,
        end_hour: form.all_day ? 24 : Math.max(form.end_hour, form.start_hour + 0.5),
        color: form.color,
        job_id: form.job_id || null,
      },
      {
        onSuccess: () => {
          setForm(emptyForm(cursor))
          setAdding(false)
        },
      },
    )
  }

  const num =
    'h-9 w-[70px] border border-[#e0dccf] rounded-lg bg-white px-2 text-[13px] text-ink outline-none focus:border-brand disabled:bg-[#f3f1ea] disabled:text-[#a8a599]'
  const sel =
    'h-9 border border-[#e0dccf] rounded-lg bg-white px-2 text-[13px] text-ink outline-none focus:border-brand'

  return (
    <div>
      <div className="flex items-center justify-between mb-[14px] flex-wrap gap-3">
        <h2 className="text-[19px] font-bold text-heading">일정 캘린더</h2>
        <div className="flex items-center gap-4">
          <SegTabs tabs={calDef} value={cal} onChange={onCal} />
          <button
            onClick={openAdd}
            className="flex items-center gap-[5px] h-8 px-3 rounded-lg border border-[#e0dccf] bg-white text-[12px] font-semibold text-[#5a5647] cursor-pointer hover:bg-[#f3f1ea]"
          >
            <Icon name="plus" size={14} />
            일정 추가
          </button>
        </div>
      </div>

      {/* 기간 이동 — 네 뷰가 같은 날짜를 본다 */}
      <div className="flex items-center gap-2 mb-3">
        <button
          onClick={() => step(-1)}
          className="w-7 h-7 grid place-items-center rounded-md text-[#8a877d] cursor-pointer hover:bg-[#f3f1ea]"
        >
          ‹
        </button>
        <span className="text-[14px] font-bold text-heading">{rangeLabel}</span>
        <button
          onClick={() => step(1)}
          className="w-7 h-7 grid place-items-center rounded-md text-[#8a877d] cursor-pointer hover:bg-[#f3f1ea]"
        >
          ›
        </button>
        <button
          onClick={() => setCursor(new Date())}
          className="h-7 px-[10px] rounded-md border border-[#e6e2d6] bg-white text-[11.5px] font-semibold text-[#5a5647] cursor-pointer hover:bg-[#f3f1ea]"
        >
          오늘
        </button>
      </div>

      {adding && (
        <div className="mb-4 border border-[#e0dccf] rounded-[11px] p-3 bg-[#faf9f4] flex flex-wrap items-center gap-2">
          <input
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            placeholder="일정 제목"
            className="h-9 flex-1 min-w-[160px] border border-[#e0dccf] rounded-lg bg-white px-3 text-[13px] text-ink outline-none focus:border-brand"
          />
          {/* 원본은 요일 select 였다(날짜가 없어 요일만 골랐다):
              <select value={form.weekday} …>{WEEKDAYS.map(…)}</select> */}
          <input
            type="date"
            value={form.event_date}
            onChange={(e) => setForm({ ...form, event_date: e.target.value })}
            className={sel}
          />
          <label className="flex items-center gap-[5px] text-[12px] text-[#5a5647] cursor-pointer">
            <input
              type="checkbox"
              checked={form.all_day}
              onChange={(e) => setForm({ ...form, all_day: e.target.checked })}
            />
            종일
          </label>
          {/* 시간대: 원본은 min 9 max 18 고정이라 저녁·이른 아침 일정을 넣을 수 없었다. */}
          <input
            type="number" min={0} max={24} step={0.5}
            disabled={form.all_day}
            value={form.start_hour}
            onChange={(e) => setForm({ ...form, start_hour: Number(e.target.value) })}
            className={num}
          />
          <span className="text-muted text-sm">~</span>
          <input
            type="number" min={0} max={24} step={0.5}
            disabled={form.all_day}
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
          {/* 연결 공고 — 캘린더에서 일정을 누르면 이 공고 상세로 간다 */}
          <select
            value={form.job_id}
            onChange={(e) => setForm({ ...form, job_id: e.target.value })}
            className={`${sel} max-w-[220px]`}
          >
            <option value="">공고 연결 안 함</option>
            {jobRows.map((j) => (
              <option key={j.id} value={j.id}>
                {j.company ? `${j.company} · ` : ''}
                {j.title}
              </option>
            ))}
          </select>
          <button
            onClick={submit}
            disabled={createEvent.isPending}
            className="h-9 px-3 rounded-lg bg-brand text-white text-[12.5px] font-semibold cursor-pointer hover:bg-brand-dark disabled:opacity-60"
          >
            {createEvent.isPending ? '추가 중...' : '추가'}
          </button>
          <button
            onClick={() => { setForm(emptyForm(cursor)); setAdding(false) }}
            className="h-9 px-3 rounded-lg border border-[#e6e2d6] bg-white text-[12.5px] font-semibold text-[#5a5647] cursor-pointer hover:bg-[#f3f1ea]"
          >
            취소
          </button>
        </div>
      )}

      {cal === 'week' && (
        <WeekView
          date={cursor}
          events={events}
          jobs={jobRows}
          memos={memoRows}
          onJob={openJob}
          onPickDay={(d) => { setCursor(d); onCal('day') }}
        />
      )}
      {cal === 'timeline' && (
        <TimelineView
          date={cursor}
          events={events}
          jobs={jobRows}
          memos={memoRows}
          onJob={openJob}
          // 원본은 정렬 전 배열 인덱스로 행을 되짚었다: onDelete={(i) => deleteEvent.mutate(eventRows[i].id)}
          onDelete={(id) => deleteEvent.mutate(id)}
        />
      )}
      {cal === 'day' && (
        <DayView
          date={cursor}
          events={events}
          jobs={jobRows}
          memos={memoRows}
          onJob={openJob}
        />
      )}
      {cal === 'month' && (
        <MonthView
          date={cursor}
          jobs={jobRows}
          events={events}
          memos={memoRows}
          onJob={openJob}
          onPickDay={(d) => { setCursor(d); onCal('day') }}
        />
      )}

      {/* 범례 — 일정 추가 폼의 색 선택지와 같은 표(EVENT_LABELS)를 본다 */}
      <div className="flex flex-wrap justify-center gap-[18px] mt-[18px]">
        {COLOR_OPTS.map((c) => (
          <div key={c.key} className="flex items-center gap-[6px] text-[11.5px] text-muted">
            <span
              className="w-[11px] h-[11px] rounded-[3px]"
              style={{ background: EVENT_STYLES[c.key].dot }}
            />
            {c.label}
          </div>
        ))}
        <div className="flex items-center gap-[6px] text-[11.5px] text-muted">
          <span className="w-[11px] h-[11px] rounded-[3px] bg-[#c4472f]" />
          공고 마감 (D-7 이내)
        </div>
      </div>
    </div>
  )
}
