import { EVENT_STYLES } from '@/data/mockData'
import { Icon } from '@/lib/icons'
import { cn } from '@/lib/cn'
import type { CalEvent } from '@/types'
import type { Job } from '@/types/domain'
import type { Memo } from '@/api/memos'
import { addDays, fmtDayLabel, fmtHour, parseYmd, startOfWeek, ymd } from './calDate'
import { urgencyColor } from './DayMarks'

interface Props {
  date: Date
  events: CalEvent[]
  jobs: Job[]
  memos: Memo[]
  onJob: (id: string) => void
  onDelete?: (id: string) => void
}

type Row =
  | { kind: 'event'; at: number; e: CalEvent }
  | { kind: 'due'; at: number; job: Job }
  | { kind: 'memo'; at: number; memo: Memo }

const MEMO_DOT: Record<string, string> = {
  yellow: '#e2c94e',
  green: '#6f8f66',
  beige: '#cdae7d',
}

/**
 * 타임라인 뷰 — **선택한 주를 날짜별로** 훑는다.
 *
 * 원본은 전체 이벤트를 시각(`e.s`)만으로 정렬했다. 요일 정보를 버려서 월요일 10시와
 * 금요일 9시가 뒤섞여 나왔고, 삭제는 정렬 전 배열 인덱스로 원본을 되짚는 방식이었다:
 *   const sorted = events.map((e, index) => ({ e, index })).sort((a, b) => a.e.s - b.e.s)
 *   onDelete?.(index)   // → Calendar 에서 eventRows[index] 로 매핑
 * 2026-08-03: 날짜별로 묶고, 삭제는 인덱스 대신 이벤트 id 로 한다.
 * 공고 마감·공고 메모도 같은 줄에 얹어 누르면 그 공고로 간다.
 */
export function TimelineView({ date, events, jobs, memos, onJob, onDelete }: Props) {
  const monday = startOfWeek(date)
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i))
  const todayKey = ymd(new Date())

  // 종일·마감·메모는 시각이 없다 → -1 로 그 날 맨 위에 놓는다.
  const rowsOf = (key: string): Row[] => {
    const list: Row[] = [
      ...jobs
        .filter((j) => j.deadline?.slice(0, 10) === key)
        .map((job) => ({ kind: 'due' as const, at: -1, job })),
      ...memos
        .filter((m) => m.due_date === key)
        .map((memo) => ({ kind: 'memo' as const, at: -1, memo })),
      ...events
        .filter((e) => e.date === key)
        .map((e) => ({ kind: 'event' as const, at: e.allDay ? -1 : e.s, e })),
    ]
    return list.sort((a, b) => a.at - b.at)
  }

  const week = days.map((d) => ({ d, key: ymd(d), rows: rowsOf(ymd(d)) }))
  const total = week.reduce((n, w) => n + w.rows.length, 0)

  if (total === 0) {
    return (
      <div className="text-[12.5px] text-faint py-10 text-center">
        이 주에는 일정이 없어요. “일정 추가”로 등록하거나 다른 주로 넘겨 보세요.
      </div>
    )
  }

  return (
    <div className="flex flex-col">
      {week
        .filter((w) => w.rows.length > 0)
        .map((w) => (
          <div key={w.key} className="mb-1">
            <div className="flex items-baseline gap-2 px-1 py-2 border-b border-[#eeece4]">
              <span
                className={cn(
                  'text-[12.5px] font-bold',
                  w.key === todayKey ? 'text-brand' : 'text-[#6a675e]',
                )}
              >
                {fmtDayLabel(parseYmd(w.key))}
              </span>
              {w.key === todayKey && (
                <span className="text-[10px] font-bold text-white bg-brand px-[6px] py-px rounded-[8px]">
                  오늘
                </span>
              )}
              <span className="text-[11px] text-[#a8a599]">{w.rows.length}건</span>
            </div>

            {w.rows.map((r, i) => {
              if (r.kind === 'due') {
                return (
                  <div
                    key={`d${i}`}
                    onClick={() => onJob(r.job.id)}
                    className="flex items-start gap-4 px-1 py-3 border-b border-[#f2f0e8] cursor-pointer hover:bg-[#f7f6f0]"
                  >
                    <span className="w-[52px] flex-none text-xs font-bold text-[#6a675e] pt-[2px]">
                      마감
                    </span>
                    <span
                      className="w-[11px] h-[11px] rounded-full flex-none mt-1"
                      style={{ background: urgencyColor(r.job.deadline!) }}
                    />
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-semibold text-ink truncate">
                        {r.job.title}
                      </div>
                      <div className="text-[11.5px] text-faint mt-[2px] truncate">
                        {r.job.company ?? '기관미상'} · 공고 마감
                      </div>
                    </div>
                  </div>
                )
              }
              if (r.kind === 'memo') {
                return (
                  <div
                    key={`m${i}`}
                    onClick={() => r.memo.job_id && onJob(r.memo.job_id)}
                    className={cn(
                      'flex items-start gap-4 px-1 py-3 border-b border-[#f2f0e8]',
                      r.memo.job_id && 'cursor-pointer hover:bg-[#f7f6f0]',
                    )}
                  >
                    <span className="w-[52px] flex-none text-xs font-bold text-[#6a675e] pt-[2px]">
                      메모
                    </span>
                    <span
                      className="w-[11px] h-[11px] rounded-full flex-none mt-1"
                      style={{ background: MEMO_DOT[r.memo.color] ?? '#e2c94e' }}
                    />
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-semibold text-ink truncate">
                        {r.memo.title || r.memo.body}
                      </div>
                      {r.memo.title && r.memo.body && (
                        <div className="text-[11.5px] text-faint mt-[2px] truncate">
                          {r.memo.body}
                        </div>
                      )}
                    </div>
                  </div>
                )
              }
              const e = r.e
              return (
                <div
                  key={e.id}
                  className="group flex items-start gap-4 px-1 py-3 border-b border-[#f2f0e8]"
                >
                  <span className="w-[52px] flex-none text-xs font-bold text-[#6a675e] pt-[2px]">
                    {e.allDay ? '종일' : fmtHour(e.s)}
                  </span>
                  <span
                    className="w-[11px] h-[11px] rounded-full flex-none mt-1"
                    style={{ background: EVENT_STYLES[e.cl].dot }}
                  />
                  <div
                    onClick={() => e.jobId && onJob(e.jobId)}
                    className={cn('flex-1 min-w-0', e.jobId && 'cursor-pointer')}
                  >
                    <div className="text-sm font-semibold text-ink truncate">{e.title}</div>
                    <div className="text-[11.5px] text-faint mt-[2px]">
                      {e.allDay ? '종일 일정' : e.time}
                      {e.jobId && ' · 공고 연결'}
                    </div>
                  </div>
                  {onDelete && (
                    <button
                      onClick={() => onDelete(e.id)}
                      title="삭제"
                      className="opacity-0 group-hover:opacity-100 text-faint hover:text-[#c4472f] cursor-pointer mt-[2px]"
                    >
                      <Icon name="close" size={14} />
                    </button>
                  )}
                </div>
              )
            })}
          </div>
        ))}
    </div>
  )
}
