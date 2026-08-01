import { useRef } from 'react'
import { Icon } from '@/lib/icons'
import { ChatAside } from '@/components/layout/chat/ChatAside'
import { ChatHeader } from '@/components/layout/chat/ChatHeader'
import { ChatChips } from '@/components/layout/chat/ChatChips'
import { ChatInput } from '@/components/layout/chat/ChatInput'
import { chatChips, writeTips, recPhrases } from '@/data/matchData'

/** AI 챗봇 (match 변형) 우측 패널. 원본 1499–1540. */
export function MatchChat({ onSend }: { onSend: (text: string) => void }) {
  const inputRef = useRef<HTMLInputElement>(null)

  return (
    <ChatAside>
      <ChatHeader title="AI 챗봇" />

      {/* 인사 + 빠른 질문 + 입력 */}
      <div className="px-4 pt-4 pb-[18px] border-b border-[#f0eee6]">
        <div className="text-sm font-bold text-heading leading-[1.55] mb-[13px]">
          안녕하세요! 👋
          <br />
          <span className="font-medium text-[#7c7a70] text-[13px]">
            자소서 작성과 매칭에 도움을 드릴게요.
          </span>
        </div>
        <ChatChips chips={chatChips} inputRef={inputRef} className="mb-[14px]" />
        <ChatInput inputRef={inputRef} onSend={onSend} />
      </div>

      {/* 자소서 작성 TIP */}
      <div className="px-[18px] py-4 border-b border-[#f0eee6]">
        <div className="flex items-center gap-[7px] mb-[13px]">
          <span className="text-[#5a7a5f] flex">
            <Icon name="guide" />
          </span>
          <span className="text-sm font-bold text-heading">자소서 작성 TIP</span>
        </div>
        <div className="flex flex-col gap-[11px]">
          {writeTips.map((t) => (
            <div
              key={t}
              className="flex gap-2 text-[11.5px] text-[#5a5647] leading-[1.5]"
            >
              <span className="text-[#8fae86] flex-none">▸</span>
              {t}
            </div>
          ))}
        </div>
        <button className="mt-[13px] w-full h-[38px] border border-[#e6e2d6] rounded-[9px] bg-white text-[12.5px] font-semibold text-[#5a5647] cursor-pointer hover:bg-[#f3f1ea]">
          더 많은 팁 보기
        </button>
      </div>

      {/* 추천 표현 */}
      <div className="px-[18px] pt-4 pb-6">
        <div className="flex items-center gap-[7px] mb-[13px]">
          <span className="text-[#5a7a5f] flex">
            <Icon name="quote" />
          </span>
          <span className="text-sm font-bold text-heading">추천 표현</span>
        </div>
        <div className="flex flex-col gap-[9px]">
          {recPhrases.map((p) => (
            <div
              key={p}
              className="border border-card rounded-[10px] px-[13px] py-[11px] text-xs text-[#4a483f] leading-[1.5] bg-[#faf9f4] cursor-grab hover:border-[#cdd7c4] hover:bg-[#f3f6ef]"
            >
              {p}
            </div>
          ))}
        </div>
        <button className="mt-[13px] w-full h-[38px] border border-[#e6e2d6] rounded-[9px] bg-white text-[12.5px] font-semibold text-[#5a5647] cursor-pointer hover:bg-[#f3f1ea]">
          표현 더 보기
        </button>
      </div>
    </ChatAside>
  )
}
