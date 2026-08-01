import { useState } from 'react'
import { Icon } from '@/lib/icons'
import { Section } from '@/components/ui/Section'
import { cn } from '@/lib/cn'
import { useCreateMemo, useDeleteMemo, useMemos } from '@/hooks/useMemos'

// 메모 색 키 → 배경/보더 (원본 목업 팔레트)
const COLORS: Record<string, { bg: string; bd: string }> = {
  yellow: { bg: '#fbf1c4', bd: '#eddc8c' },
  green: { bg: '#dde8d1', bd: '#c2d3b1' },
  beige: { bg: '#f3e6cf', bd: '#e3cea6' },
}
const COLOR_KEYS = Object.keys(COLORS)

function fmtDate(iso: string): string {
  const d = new Date(iso)
  return `${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`
}

/** 홈 메모 보드 — rd_memos 실쿼리 배선(목록/생성/삭제 + 빈 상태). */
export function MemoBoard() {
  const { data: memos, isLoading, isError } = useMemos()
  const createMemo = useCreateMemo()
  const deleteMemo = useDeleteMemo()

  const [adding, setAdding] = useState(false)
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [color, setColor] = useState('yellow')

  const reset = () => {
    setTitle('')
    setBody('')
    setColor('yellow')
    setAdding(false)
  }
  const submit = () => {
    if (!title.trim() && !body.trim()) return
    createMemo.mutate(
      { title: title.trim(), body: body.trim(), color },
      { onSuccess: reset },
    )
  }

  return (
    <Section className="p-5">
      <h2 className="m-0 mb-4 text-[17px] font-bold text-heading">메모 보드</h2>

      {isLoading && (
        <div className="text-[12.5px] text-faint py-6 text-center">
          불러오는 중...
        </div>
      )}
      {isError && (
        <div className="text-[12.5px] text-[#c4472f] py-6 text-center">
          메모를 불러오지 못했어요.
        </div>
      )}

      {!isLoading && !isError && (
        <>
          {memos && memos.length > 0 ? (
            <div className="grid grid-cols-3 gap-3">
              {memos.map((m) => {
                const c = COLORS[m.color] ?? COLORS.yellow
                return (
                  <div
                    key={m.id}
                    className="group relative min-w-0 rounded-[10px] p-[13px] shadow-[0_1px_2px_rgba(0,0,0,.05)] text-[#4a4433]"
                    style={{ background: c.bg, border: `1px solid ${c.bd}` }}
                  >
                    <button
                      onClick={() => deleteMemo.mutate(m.id)}
                      title="삭제"
                      className="absolute top-1 right-1 w-5 h-5 grid place-items-center rounded-full text-[#9a927e] opacity-0 group-hover:opacity-100 hover:bg-black/5 cursor-pointer"
                    >
                      <Icon name="close" size={13} />
                    </button>
                    <div className="text-[12.5px] font-bold mb-[7px] pr-4">
                      {m.title || '(제목 없음)'}
                    </div>
                    <div className="text-[11px] leading-[1.5] text-[#5a5647] break-all">
                      {m.body}
                    </div>
                    <div className="text-[10px] text-[#9a927e] mt-[10px]">
                      {fmtDate(m.created_at)}
                    </div>
                  </div>
                )
              })}
            </div>
          ) : (
            !adding && (
              <div className="text-[12.5px] text-faint py-6 text-center">
                아직 메모가 없어요. 새 메모를 추가해보세요.
              </div>
            )
          )}
        </>
      )}

      {adding && (
        <div className="mt-3 border border-[#e0dccf] rounded-[10px] p-3 bg-[#faf9f4]">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="제목"
            className="w-full h-9 border border-[#e0dccf] rounded-lg bg-white px-3 text-[13px] text-ink outline-none focus:border-brand mb-2"
          />
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="내용"
            rows={2}
            className="w-full border border-[#e0dccf] rounded-lg bg-white px-3 py-2 text-[12.5px] text-ink outline-none focus:border-brand resize-none mb-2"
          />
          <div className="flex items-center gap-2 mb-3">
            <span className="text-[11px] text-muted">색</span>
            {COLOR_KEYS.map((k) => (
              <button
                key={k}
                onClick={() => setColor(k)}
                className={cn(
                  'w-5 h-5 rounded-full cursor-pointer',
                  color === k
                    ? 'ring-2 ring-brand ring-offset-1'
                    : 'ring-1 ring-black/10',
                )}
                style={{ background: COLORS[k].bg }}
              />
            ))}
          </div>
          <div className="flex gap-2 justify-end">
            <button
              onClick={reset}
              className="h-8 px-3 rounded-lg border border-[#e6e2d6] bg-white text-[12.5px] font-semibold text-[#5a5647] cursor-pointer hover:bg-[#f3f1ea]"
            >
              취소
            </button>
            <button
              onClick={submit}
              disabled={createMemo.isPending}
              className="h-8 px-3 rounded-lg bg-brand text-white text-[12.5px] font-semibold cursor-pointer hover:bg-brand-dark disabled:opacity-60"
            >
              {createMemo.isPending ? '저장 중...' : '저장'}
            </button>
          </div>
        </div>
      )}

      {!adding && (
        <button
          onClick={() => setAdding(true)}
          className="mt-4 w-full h-10 border border-dashed border-[#d6d2c4] rounded-[9px] bg-[#faf9f4] text-[13px] font-semibold text-muted cursor-pointer flex items-center justify-center gap-[6px] hover:border-brand hover:text-brand"
        >
          <Icon name="plus" />새 메모
        </button>
      )}
    </Section>
  )
}
