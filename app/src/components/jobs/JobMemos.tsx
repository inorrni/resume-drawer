import { useState } from 'react'
import { Icon } from '@/lib/icons'
import { Section } from '@/components/ui/Section'
import { cn } from '@/lib/cn'
import { useCreateMemo, useDeleteMemo, useJobMemos } from '@/hooks/useMemos'
import type { Job } from '@/types/domain'

// 공고 메모 (2026-08-03 요청) — "공고에 메모 남기면 일정에서 보이게".
//
// 홈 메모보드와 같은 `rd_memos` 를 쓰되 `job_id` 로 이 공고에 묶고, `due_date` 가 있으면
// 홈 캘린더(일간·주간·타임라인·월간)에 함께 뜬다. 캘린더에서 그 메모를 누르면 이 화면으로 돌아온다.
// 날짜 기본값은 공고 마감일이다 — 메모 대부분이 "마감 전에 뭘 하자"라서.

const COLORS: Record<string, { bg: string; bd: string }> = {
  yellow: { bg: '#fbf1c4', bd: '#eddc8c' },
  green: { bg: '#dde8d1', bd: '#c2d3b1' },
  beige: { bg: '#f3e6cf', bd: '#e3cea6' },
}

export function JobMemos({ job }: { job: Job }) {
  const { data: memos, isLoading } = useJobMemos(job.id)
  const createMemo = useCreateMemo()
  const deleteMemo = useDeleteMemo()

  const [open, setOpen] = useState(false)
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [color, setColor] = useState('yellow')
  const [due, setDue] = useState(job.deadline?.slice(0, 10) ?? '')

  const submit = () => {
    if (!title.trim() && !body.trim()) return
    createMemo.mutate(
      {
        title: title.trim(),
        body: body.trim(),
        color,
        job_id: job.id,
        due_date: due || null,
      },
      {
        onSuccess: () => {
          setTitle('')
          setBody('')
          setDue(job.deadline?.slice(0, 10) ?? '')
          setOpen(false)
        },
      },
    )
  }

  return (
    <Section className="p-5">
      <div className="flex items-baseline gap-2 mb-3">
        <h2 className="m-0 text-[16px] font-bold text-heading">메모</h2>
        <span className="text-[11.5px] text-[#8a877d]">
          날짜를 넣으면 홈 <b>일정 캘린더</b>에 함께 표시됩니다
        </span>
        <div className="flex-1" />
        <button
          onClick={() => setOpen((v) => !v)}
          className="flex items-center gap-[5px] h-8 px-3 rounded-lg border border-[#e0dccf] bg-white text-[12px] font-semibold text-[#5a5647] cursor-pointer hover:bg-[#f3f1ea]"
        >
          <Icon name="plus" size={14} />
          메모 추가
        </button>
      </div>

      {open && (
        <div className="mb-4 border border-[#e0dccf] rounded-[11px] p-3 bg-[#faf9f4] flex flex-col gap-2">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="메모 제목 (예: 자소서 문항 확인)"
            className="h-9 border border-[#e0dccf] rounded-lg bg-white px-3 text-[13px] text-ink outline-none focus:border-brand"
          />
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="내용"
            className="min-h-[64px] border border-[#e0dccf] rounded-lg bg-white p-[10px] text-[12.5px] leading-[1.6] text-ink outline-none focus:border-brand resize-y"
          />
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[11.5px] text-[#8a877d]">캘린더 날짜</span>
            <input
              type="date"
              value={due}
              onChange={(e) => setDue(e.target.value)}
              className="h-9 border border-[#e0dccf] rounded-lg bg-white px-2 text-[13px] text-ink outline-none focus:border-brand"
            />
            {Object.keys(COLORS).map((k) => (
              <span
                key={k}
                onClick={() => setColor(k)}
                className={cn(
                  'w-6 h-6 rounded-full cursor-pointer border-2',
                  color === k ? 'border-[#4a483f]' : 'border-transparent',
                )}
                style={{ background: COLORS[k].bg }}
              />
            ))}
            <div className="flex-1" />
            <button
              onClick={() => setOpen(false)}
              className="h-9 px-3 rounded-lg border border-[#e6e2d6] bg-white text-[12.5px] font-semibold text-[#5a5647] cursor-pointer hover:bg-[#f3f1ea]"
            >
              취소
            </button>
            <button
              onClick={submit}
              disabled={createMemo.isPending}
              className="h-9 px-3 rounded-lg bg-brand text-white text-[12.5px] font-semibold cursor-pointer hover:bg-brand-dark disabled:opacity-60"
            >
              {createMemo.isPending ? '저장 중...' : '저장'}
            </button>
          </div>
        </div>
      )}

      {isLoading ? (
        <p className="m-0 text-[12.5px] text-[#8a877d]">불러오는 중...</p>
      ) : !memos?.length ? (
        <p className="m-0 text-[12.5px] text-[#8a877d] leading-[1.7]">
          이 공고에 남긴 메모가 없습니다. 날짜를 함께 넣으면 홈 캘린더에서 그 날 칸에 보입니다.
        </p>
      ) : (
        <div className="grid grid-cols-3 gap-3">
          {memos.map((m) => {
            const c = COLORS[m.color] ?? COLORS.yellow
            return (
              <div
                key={m.id}
                className="group relative rounded-[11px] p-3 border"
                style={{ background: c.bg, borderColor: c.bd }}
              >
                <button
                  onClick={() => deleteMemo.mutate(m.id)}
                  title="삭제"
                  className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 text-[#8a877d] hover:text-[#c4472f] cursor-pointer"
                >
                  <Icon name="close" size={13} />
                </button>
                {m.title && (
                  <div className="text-[12.5px] font-bold text-[#4a483f] pr-4">{m.title}</div>
                )}
                {m.body && (
                  <div className="text-[11.5px] text-[#5a5647] leading-[1.6] mt-1 whitespace-pre-wrap">
                    {m.body}
                  </div>
                )}
                {m.due_date && (
                  <div className="mt-2 text-[10.5px] font-semibold text-[#6a675e]">
                    📅 {m.due_date}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </Section>
  )
}
