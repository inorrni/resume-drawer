import { cn } from '@/lib/cn'
import { EVENT_STYLES } from '@/data/mockData'
import type { CalEvent } from '@/types'
import type { Job } from '@/types/domain'
import type { Memo } from '@/api/memos'

// 시각이 없어 시간 격자에 그릴 수 없는 것들을 하루 칸 위에 한 줄로 얹는다:
//   · 공고 마감(rd_jobs.deadline)   · 공고 메모(rd_memos.due_date)   · 종일 일정
// 일간·주간 뷰가 같이 쓴다(각자 그리면 색·클릭 동작이 곧 어긋난다).

/** 마감까지 남은 일수로 색을 정한다(공고 목록 표·월간 뷰와 같은 기준). */
export function urgencyColor(deadline: string): string {
  const d = Math.ceil((new Date(deadline).getTime() - Date.now()) / 86400000)
  if (d < 0) return '#b3b0a5'
  if (d <= 7) return '#c4472f'
  if (d <= 30) return '#a07d2c'
  return '#3a5a40'
}

/** 메모 색(노랑/초록/베이지) → 점 색. */
const MEMO_DOT: Record<string, string> = {
  yellow: '#e2c94e',
  green: '#6f8f66',
  beige: '#cdae7d',
}

interface Props {
  date: string // YYYY-MM-DD
  jobs: Job[]
  memos: Memo[]
  allDayEvents?: CalEvent[]
  onJob: (id: string) => void
  className?: string
  compact?: boolean // 주간 뷰의 좁은 칸
}

export function DayMarks({
  date,
  jobs,
  memos,
  allDayEvents = [],
  onJob,
  className,
  compact,
}: Props) {
  const due = jobs.filter((j) => j.deadline?.slice(0, 10) === date)
  const notes = memos.filter((m) => m.due_date === date)
  if (!due.length && !notes.length && !allDayEvents.length) return null

  return (
    <div className={cn('flex flex-wrap gap-[4px]', className)}>
      {due.map((j) => (
        <span
          key={j.id}
          onClick={() => onJob(j.id)}
          title={`${j.company ?? ''} ${j.title} — 마감`}
          className={cn(
            'truncate max-w-full font-semibold text-white px-[6px] py-[1px] rounded-[4px] cursor-pointer hover:brightness-110',
            compact ? 'text-[9.5px]' : 'text-[11px]',
          )}
          style={{ background: urgencyColor(j.deadline!) }}
        >
          마감 · {j.company ?? j.title}
        </span>
      ))}

      {/* 공고 메모 — 누르면 그 공고 상세로 간다(2026-08-03 요청) */}
      {notes.map((m) => (
        <span
          key={m.id}
          onClick={() => m.job_id && onJob(m.job_id)}
          title={m.body || m.title}
          className={cn(
            'flex items-center gap-[4px] truncate max-w-full font-semibold text-[#6a675e] bg-white border border-[#e6e2d6] px-[6px] py-[1px] rounded-[4px]',
            compact ? 'text-[9.5px]' : 'text-[11px]',
            m.job_id && 'cursor-pointer hover:bg-[#f7f6f0]',
          )}
        >
          <span
            className="w-[6px] h-[6px] rounded-full flex-none"
            style={{ background: MEMO_DOT[m.color] ?? '#e2c94e' }}
          />
          {m.title || m.body}
        </span>
      ))}

      {allDayEvents.map((e) => {
        const s = EVENT_STYLES[e.cl]
        return (
          <span
            key={e.id}
            onClick={() => e.jobId && onJob(e.jobId)}
            title={e.title}
            className={cn(
              'truncate max-w-full font-semibold px-[6px] py-[1px] rounded-[4px]',
              compact ? 'text-[9.5px]' : 'text-[11px]',
              e.jobId && 'cursor-pointer hover:brightness-[.97]',
            )}
            style={{ background: s.bg, color: s.text, borderLeft: `3px solid ${s.border}` }}
          >
            종일 · {e.title}
          </span>
        )
      })}
    </div>
  )
}
