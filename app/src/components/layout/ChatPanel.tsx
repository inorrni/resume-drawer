import { useRef } from 'react'
import { Icon } from '@/lib/icons'
import { ImageSlot } from '@/components/ui/ImageSlot'
import { quickActions, todaySchedule } from '@/data/mockData'
import type { ChatMsg } from '@/types'
import { cn } from '@/lib/cn'

interface ChatPanelProps {
  chat: ChatMsg[]
  onSend: (text: string) => void
  onQuick: (label: string, reply: string) => void
}

// 미니 캘린더 (일요일 시작, 앞 1칸 공백, 10일 강조). 원본 miniCells.
const MINI_DOW = ['일', '월', '화', '수', '목', '금', '토']
const MINI_CELLS: (number | null)[] = [null, ...Array.from({ length: 31 }, (_, i) => i + 1)]

/** 우측 AI 어시스턴트 패널 (home 변형). 원본 1187–1274. */
export function ChatPanel({ chat, onSend, onQuick }: ChatPanelProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const hasChat = chat.length > 0

  const submit = () => {
    const el = inputRef.current
    if (!el) return
    const v = el.value.trim()
    if (!v) return
    el.value = ''
    onSend(v)
  }

  return (
    <aside className="dc-scroll w-[308px] flex-none h-full overflow-y-auto bg-white border-l border-card-alt flex flex-col">
      {/* 헤더 */}
      <div className="flex items-center gap-[9px] px-[18px] pt-[18px] pb-[14px] border-b border-[#f0eee6] sticky top-0 bg-white z-[2]">
        <span className="w-[30px] h-[30px] rounded-[9px] bg-[#eef1e9] grid place-items-center text-brand">
          <Icon name="spark" />
        </span>
        <span className="flex-1 text-[15px] font-bold text-heading">
          AI 어시스턴트
        </span>
        <button className="w-7 h-7 grid place-items-center text-faint cursor-pointer rounded-md hover:bg-[#f3f1ea]">
          <Icon name="expand" />
        </button>
        <button className="w-7 h-7 grid place-items-center text-faint cursor-pointer rounded-md hover:bg-[#f3f1ea]">
          <Icon name="close" />
        </button>
      </div>

      {/* 인사 + 채팅/빠른실행 + 입력 */}
      <div className="px-4 pt-4 pb-[18px] border-b border-[#f0eee6]">
        <div className="text-[15px] font-bold text-heading leading-[1.5] mb-[14px]">
          안녕하세요! 👋
          <br />
          무엇을 도와드릴까요?
        </div>

        {hasChat && (
          <div className="flex flex-col gap-[10px] mb-[14px]">
            {chat.map((m, i) => {
              const user = m.role === 'user'
              return (
                <div
                  key={i}
                  className={cn(
                    'flex animate-msgIn',
                    user ? 'justify-end' : 'justify-start',
                  )}
                >
                  <div
                    className={cn(
                      'max-w-[82%] px-3 py-[9px] rounded-[12px] text-[12.5px] leading-[1.5]',
                      user
                        ? 'bg-brand text-white rounded-br-[4px]'
                        : 'bg-[#f1efe8] text-[#3a3830] rounded-bl-[4px]',
                    )}
                  >
                    {m.text}
                  </div>
                </div>
              )
            })}
          </div>
        )}

        {!hasChat && (
          <div className="flex flex-col gap-2">
            {quickActions.map((q) => (
              <button
                key={q.label}
                onClick={() => onQuick(q.label, q.reply)}
                className="flex items-center gap-[10px] w-full text-left px-[13px] py-[11px] border border-[#eae6da] rounded-[10px] bg-[#fbfaf5] text-[12.5px] font-semibold text-[#4a483f] cursor-pointer hover:border-brand hover:bg-[#f3f6ef]"
              >
                <span className="text-[#7c9b7f]">
                  <Icon name={q.icon} />
                </span>
                {q.label}
              </button>
            ))}
          </div>
        )}

        <div className="flex items-center gap-2 mt-[14px] border border-[#e0dccf] rounded-[11px] pl-[14px] pr-[5px] py-[5px] bg-white focus-within:border-brand">
          <input
            ref={inputRef}
            onKeyDown={(e) => {
              if (e.key === 'Enter') submit()
            }}
            placeholder="메시지를 입력하세요..."
            className="flex-1 border-none outline-none text-[13px] text-ink bg-transparent"
          />
          <button
            onClick={submit}
            className="w-[34px] h-[34px] flex-none border-none rounded-lg bg-brand text-white grid place-items-center cursor-pointer hover:bg-brand-dark"
          >
            <Icon name="send" />
          </button>
        </div>
        <div className="text-[11px] text-[#a8a599] mt-[9px]">
          단축키: ⌘ / Ctrl + K
        </div>
      </div>

      {/* 오늘의 일정 */}
      <div className="px-[18px] py-4 border-b border-[#f0eee6]">
        <div className="flex items-center justify-between mb-3">
          <span className="text-sm font-bold text-heading">오늘의 일정</span>
          <a href="#" className="text-[11.5px] text-[#7c9b7f] no-underline">
            전체 보기
          </a>
        </div>
        <div className="flex flex-col gap-[11px]">
          {todaySchedule.map((t) => (
            <div key={t.time} className="flex items-center gap-[11px]">
              <span className="w-[3px] h-6 rounded-sm bg-[#7d9b76]" />
              <span className="text-[12.5px] font-bold text-[#4a483f] w-[42px]">
                {t.time}
              </span>
              <span className="text-[12.5px] text-[#3a3830]">{t.label}</span>
            </div>
          ))}
        </div>
      </div>

      {/* 미니 캘린더 */}
      <div className="px-[18px] py-4 border-b border-[#f0eee6]">
        <div className="flex items-center justify-between mb-3">
          <button className="w-6 h-6 grid place-items-center text-faint cursor-pointer">
            <Icon name="chevL" />
          </button>
          <span className="text-[13.5px] font-bold text-heading">
            2024년 7월
          </span>
          <button className="w-6 h-6 grid place-items-center text-faint cursor-pointer">
            <Icon name="chevR" />
          </button>
        </div>
        <div className="grid grid-cols-7 gap-[2px]">
          {MINI_DOW.map((d, i) => (
            <div
              key={d}
              className="text-center text-[10.5px] font-semibold py-[3px]"
              style={{ color: i === 0 ? '#c07a6a' : i === 6 ? '#7c93c0' : '#9a978d' }}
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
                  hi ? 'font-bold bg-brand text-white' : 'font-medium text-[#4a483f]',
                )}
              >
                {n}
              </div>
            )
          })}
        </div>
      </div>

      {/* 미니 지도 */}
      <div className="px-[18px] pt-4 pb-6">
        <div className="flex items-baseline gap-2 mb-1">
          <span className="text-sm font-bold text-heading">미니 지도</span>
          <span className="text-[11px] text-faint">(통근 시간)</span>
        </div>
        <div className="text-[11.5px] text-[#8a877d] mb-[11px]">
          설정 위치: 부산 해운대구
        </div>
        <div className="w-full h-[132px] rounded-[11px] overflow-hidden relative border border-[#eae6da]">
          <ImageSlot shape="rect" placeholder="통근 지도" />
        </div>
        <div className="flex gap-[14px] mt-3">
          <div className="flex items-center gap-[5px] text-[11px] text-muted">
            <span className="w-[9px] h-[9px] rounded-full bg-brand" />
            20분 이하
          </div>
          <div className="flex items-center gap-[5px] text-[11px] text-muted">
            <span className="w-[9px] h-[9px] rounded-full bg-[#9fb897]" />
            30분 이하
          </div>
          <div className="flex items-center gap-[5px] text-[11px] text-muted">
            <span className="w-[9px] h-[9px] rounded-full bg-[#d3d0c4]" />
            40분 이하
          </div>
        </div>
      </div>
    </aside>
  )
}
