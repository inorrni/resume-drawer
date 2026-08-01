import { useRef } from 'react'
import { Icon } from '@/lib/icons'
import { ChatAside } from '@/components/layout/chat/ChatAside'
import { ChatChips } from '@/components/layout/chat/ChatChips'
import { ChatInput } from '@/components/layout/chat/ChatInput'
import { resumeEvidence, resumeSimilar, resumeChips } from '@/data/resumeData'

const badge =
  'text-[9.5px] font-bold px-[7px] py-[2px] rounded-[5px] bg-[#e6efe1] text-brand'

/** 이력서 뷰 우측 패널: 근거/유사 경험카드 + AI 챗봇. 원본 1400–1454. */
export function ResumeChat({ onSend }: { onSend: (text: string) => void }) {
  const inputRef = useRef<HTMLInputElement>(null)

  return (
    <ChatAside>
      {/* 근거 경험카드 */}
      <div className="px-[18px] py-4 border-b border-[#f0eee6]">
        <div className="flex items-center gap-[6px] mb-[3px]">
          <span className="text-[14.5px] font-bold text-heading">
            근거 경험카드
          </span>
          <span className="text-[#b3b0a5] flex">
            <Icon name="info" />
          </span>
        </div>
        <div className="text-[11px] text-[#8a877d] mb-[13px]">
          기준: 경력사항 - (주)테크플로우
        </div>
        <div className="flex flex-col gap-[10px]">
          {resumeEvidence.map((c) => (
            <div
              key={c.id}
              className="border border-card rounded-[11px] p-[13px] cursor-grab hover:border-[#cdd7c4] hover:bg-[#fbfcf9]"
            >
              <div className="flex items-center justify-between mb-[6px]">
                <div className="flex items-center gap-[7px]">
                  <span className="text-[11px] font-bold text-[#9a978d]">
                    {c.id}
                  </span>
                  <span className={badge}>승인완료</span>
                </div>
                <span className="text-[#c4c1b5] flex">
                  <Icon name="more" />
                </span>
              </div>
              <div className="text-[13px] font-bold text-heading mb-[5px]">
                {c.title}
              </div>
              <div className="text-[11px] text-[#8a877d] mb-2">{c.stack}</div>
              <div className="flex gap-[6px] text-[11.5px] text-[#4a483f] leading-[1.45] mb-2">
                <span className="text-[#8fae86]">•</span>
                {c.bullet}
              </div>
              <div className="text-[10.5px] text-[#a8a599]">{c.date}</div>
            </div>
          ))}
        </div>
        <button className="mt-3 w-full h-[38px] border border-[#e6e2d6] rounded-[9px] bg-white text-[12.5px] font-semibold text-[#5a5647] cursor-pointer hover:bg-[#f3f1ea]">
          더 많은 근거 카드 보기
        </button>
      </div>

      {/* 유사 경험카드 */}
      <div className="px-[18px] py-4 border-b border-[#f0eee6]">
        <div className="flex items-center gap-[6px] mb-[13px]">
          <span className="text-[14.5px] font-bold text-heading">
            유사 경험카드
          </span>
          <span className="text-[#b3b0a5] flex">
            <Icon name="info" />
          </span>
        </div>
        <div className="flex flex-col gap-[10px]">
          {resumeSimilar.map((c) => (
            <div
              key={c.id}
              className="border border-card rounded-[11px] p-[13px] cursor-grab hover:border-[#cdd7c4] hover:bg-[#fbfcf9]"
            >
              <div className="flex items-center justify-between mb-[6px]">
                <div className="flex items-center gap-[7px]">
                  <span className="text-[11px] font-bold text-[#9a978d]">
                    {c.id}
                  </span>
                  <span className={badge}>승인완료</span>
                </div>
                <span className="text-[#c4c1b5] flex">
                  <Icon name="more" />
                </span>
              </div>
              <div className="text-[13px] font-bold text-heading mb-[5px]">
                {c.title}
              </div>
              <div className="text-[11px] text-[#8a877d] mb-2">{c.stack}</div>
              <div className="text-[11px] font-bold text-[#5a7a5f]">
                매칭도 {c.m}%
              </div>
            </div>
          ))}
        </div>
        <button className="mt-3 w-full h-[38px] border border-[#e6e2d6] rounded-[9px] bg-white text-[12.5px] font-semibold text-[#5a5647] cursor-pointer hover:bg-[#f3f1ea]">
          더 많은 유사 카드 보기
        </button>
        <div className="mt-3 border-[1.5px] border-dashed border-[#cdd7c4] rounded-[10px] p-4 text-center bg-[#fbfcf9]">
          <div className="text-[12px] font-semibold text-[#7c9b7f] leading-[1.5]">
            카드를 드래그하여 이력서에 추가하세요
          </div>
          <div className="text-[10.5px] text-[#a8a599] mt-1">(드래그 앤 드롭)</div>
        </div>
      </div>

      {/* AI 챗봇 */}
      <div className="px-[18px] pt-4 pb-6">
        <div className="flex items-center gap-[9px] mb-[14px]">
          <span className="flex-1 text-[14.5px] font-bold text-heading">
            AI 챗봇
          </span>
          <button className="w-[26px] h-[26px] grid place-items-center border-none bg-none text-[#9a978d] cursor-pointer rounded-[6px] hover:bg-[#f3f1ea]">
            <Icon name="expand" />
          </button>
          <button className="w-[26px] h-[26px] grid place-items-center border-none bg-none text-[#9a978d] cursor-pointer rounded-[6px] hover:bg-[#f3f1ea]">
            <Icon name="close" />
          </button>
        </div>
        <ChatChips
          chips={resumeChips.map((label) => ({ label }))}
          inputRef={inputRef}
          className="mb-[13px]"
        />
        <ChatInput inputRef={inputRef} onSend={onSend} />
      </div>
    </ChatAside>
  )
}
