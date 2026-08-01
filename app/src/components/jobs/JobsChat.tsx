import { useRef } from 'react'
import { Icon } from '@/lib/icons'
import { ImageSlot } from '@/components/ui/ImageSlot'
import { ChatAside } from '@/components/layout/chat/ChatAside'
import { ChatHeader } from '@/components/layout/chat/ChatHeader'
import { ChatChips } from '@/components/layout/chat/ChatChips'
import { ChatInput } from '@/components/layout/chat/ChatInput'
import { jobChips, jobSchedule, jobCalLegend } from '@/data/jobsData'
import { cn } from '@/lib/cn'

// 미니 캘린더 (일요일 시작, 앞 1칸 공백, 10일 강조). 원본 miniDow/miniCells.
const MINI_DOW = ['일', '월', '화', '수', '목', '금', '토']
const MINI_CELLS: (number | null)[] = [
  null,
  ...Array.from({ length: 31 }, (_, i) => i + 1),
]

/** 공고 탐색(jobs) 챗 패널. 원본 1333–1396. */
export function JobsChat({ onSend }: { onSend: (text: string) => void }) {
  const inputRef = useRef<HTMLInputElement>(null)

  return (
    <ChatAside>
      <ChatHeader title="챗봇" />

      {/* 인사 + 빠른질문 + 입력 */}
      <div className="px-4 pt-4 pb-[18px] border-b border-[#f0eee6]">
        <div className="text-[14px] font-bold text-heading leading-[1.55] mb-[13px]">
          안녕하세요! 👋
          <br />
          <span className="font-medium text-muted text-[13px]">
            원하는 공고를 찾아드릴게요.
          </span>
        </div>
        <ChatChips chips={jobChips} inputRef={inputRef} className="mb-[14px]" />
        <ChatInput inputRef={inputRef} onSend={onSend} />
      </div>

      {/* 일정 캘린더 */}
      <div className="px-[18px] py-4 border-b border-[#f0eee6]">
        <div className="text-sm font-bold text-heading mb-3">일정 캘린더</div>
        <div className="flex items-center justify-between mb-[11px]">
          <button className="w-6 h-6 grid place-items-center text-faint cursor-pointer">
            <Icon name="chevL" />
          </button>
          <span className="text-[13.5px] font-bold text-heading">2024년 7월</span>
          <button className="w-6 h-6 grid place-items-center text-faint cursor-pointer">
            <Icon name="chevR" />
          </button>
        </div>
        <div className="grid grid-cols-7 gap-[2px]">
          {MINI_DOW.map((d, i) => (
            <div
              key={d}
              className="text-center text-[10.5px] font-semibold py-[3px]"
              style={{
                color: i === 0 ? '#c07a6a' : i === 6 ? '#7c93c0' : '#9a978d',
              }}
            >
              {d}
            </div>
          ))}
          {MINI_CELLS.map((n, i) => {
            if (n === null) return <div key={`b${i}`} />
            const hi = n === 10
            return (
              <div
                key={n}
                className={cn(
                  'h-[26px] grid place-items-center text-[11.5px] rounded-full',
                  hi
                    ? 'font-bold bg-brand text-white'
                    : 'font-medium text-[#4a483f]',
                )}
              >
                {n}
              </div>
            )
          })}
        </div>
        <div className="flex flex-wrap gap-[10px] mt-3">
          {jobCalLegend.map((l) => (
            <div
              key={l.label}
              className="flex items-center gap-[5px] text-[10.5px] text-muted"
            >
              <span
                className="w-2 h-2 rounded-full flex-none"
                style={{ background: l.color }}
              />
              {l.label}
            </div>
          ))}
        </div>
      </div>

      {/* 최근 일정 */}
      <div className="px-[18px] py-4 border-b border-[#f0eee6]">
        <div className="text-sm font-bold text-heading mb-[13px]">최근 일정</div>
        <div className="flex flex-col gap-[13px]">
          {jobSchedule.map((s) => (
            <div key={s.d} className="flex items-center gap-[11px]">
              <span
                className="w-[3px] h-8 rounded-sm flex-none"
                style={{ background: s.c }}
              />
              <div className="flex-1 min-w-0">
                <div className="text-xs font-bold text-[#4a483f]">
                  {s.d}{' '}
                  <span className="font-medium text-[#8a877d]">{s.t}</span>
                </div>
                <div className="text-xs text-[#3a3830] mt-[2px]">{s.l}</div>
              </div>
            </div>
          ))}
        </div>
        <div className="text-right mt-3">
          <a href="#" className="text-[11.5px] text-[#7c9b7f] no-underline">
            전체 일정 보기
          </a>
        </div>
      </div>

      {/* 미니 지도 */}
      <div className="px-[18px] pt-4 pb-6">
        <div className="text-sm font-bold text-heading mb-[11px]">미니 지도</div>
        <div className="w-full h-[132px] rounded-[11px] overflow-hidden relative border border-[#eae6da]">
          <ImageSlot shape="rect" placeholder="지역 지도" />
        </div>
        <button className="mt-3 w-full h-[38px] border border-[#e6e2d6] rounded-[9px] bg-white text-[12.5px] font-semibold text-[#5a5647] cursor-pointer hover:bg-[#f3f1ea]">
          전체 지도 보기
        </button>
      </div>
    </ChatAside>
  )
}
