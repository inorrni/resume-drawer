import { useRef } from 'react'
import { Icon } from '@/lib/icons'
import { ChatAside } from '@/components/layout/chat/ChatAside'
import { ChatHeader } from '@/components/layout/chat/ChatHeader'
import { ChatChips } from '@/components/layout/chat/ChatChips'
import { ChatInput } from '@/components/layout/chat/ChatInput'
import { traitChips, evidenceFiles } from '@/data/traitData'

/** 성향 분석 우측 챗 패널 + 근거 파일 (원본 1458–1495). */
export function TraitChat({ onSend }: { onSend: (text: string) => void }) {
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
            성향 분석에 대해 궁금한 점을 물어보세요.
          </span>
        </div>
        <ChatChips chips={traitChips} inputRef={inputRef} className="mb-[14px]" />
        <ChatInput inputRef={inputRef} onSend={onSend} />
      </div>

      {/* 근거 파일 */}
      <div className="px-[18px] py-4 border-b border-[#f0eee6]">
        <div className="flex items-center mb-[13px]">
          <span className="flex-1 text-sm font-bold text-heading">
            근거 파일 <span className="font-medium text-[#8a877d]">(5)</span>
          </span>
          <button className="w-[26px] h-[26px] border border-[#e6e2d6] rounded-[7px] bg-white grid place-items-center text-[#5a7a5f] cursor-pointer hover:bg-[#f3f1ea]">
            <Icon name="plus" />
          </button>
        </div>
        <div className="flex flex-col gap-[11px]">
          {evidenceFiles.map((f) => (
            <div key={f.name} className="flex items-center gap-[10px]">
              <span className="flex" style={{ color: f.color }}>
                <Icon name="fileSm" />
              </span>
              <div className="flex-1 min-w-0">
                <div className="text-[12.5px] text-[#3a3830] whitespace-nowrap overflow-hidden text-ellipsis">
                  {f.name}
                </div>
                <div className="text-[10.5px] text-[#a8a599] mt-[1px]">
                  {f.date}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Tip */}
      <div className="px-[18px] pt-4 pb-6">
        <div className="bg-[#f6f4ec] border border-[#eae6da] rounded-[11px] p-[14px]">
          <div className="flex items-center gap-[6px] text-[12.5px] font-bold text-[#a07d2c] mb-[7px]">
            <span className="flex">
              <Icon name="tip" />
            </span>
            Tip
          </div>
          <div className="text-[11.5px] text-[#6a675e] leading-[1.6]">
            근거 파일을 추가할수록 더 정확한 분석이 가능합니다. 다양한 경험과 피드백
            자료를 업로드 해보세요!
          </div>
        </div>
      </div>
    </ChatAside>
  )
}
