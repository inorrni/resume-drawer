import { useRef } from 'react'
import { Icon } from '@/lib/icons'
import { ChatAside } from '@/components/layout/chat/ChatAside'
import { ChatHeader } from '@/components/layout/chat/ChatHeader'
import { ChatInput } from '@/components/layout/chat/ChatInput'
import { cn } from '@/lib/cn'
import { evidenceCards, similarCards, type RefCard } from '@/data/cardsData'

/** 근거/유사 카드 상태 배지 스타일 (원본 cardStatus). */
function statusClass(ok: boolean) {
  return cn(
    'text-[9.5px] font-bold px-[7px] py-[2px] rounded-[5px]',
    ok ? 'bg-[#e6efe1] text-brand' : 'bg-[#faf1d8] text-[#a07d2c]',
  )
}

/** 근거 경험카드 카드 (원본 evidenceCards 렌더). */
function EvidenceCard({ c }: { c: RefCard }) {
  return (
    <div className="border border-[#d7e0cd] rounded-[11px] p-[13px] bg-[#fbfcf9]">
      <div className="flex items-center justify-between mb-[6px]">
        <span className="text-[11px] font-bold text-[#9a978d]">{c.id}</span>
        <div className="flex items-center gap-[6px]">
          <span className={statusClass(c.ok)}>{c.status}</span>
          <span className="text-[#c4c1b5] flex">
            <Icon name="more" />
          </span>
        </div>
      </div>
      <div className="text-[13px] font-bold text-heading mb-[5px]">{c.title}</div>
      <div className="text-[11.5px] text-[#7c7a70] leading-[1.5] mb-[9px]">
        {c.desc}
      </div>
      <div className="text-[11px] font-bold text-brand">일치도 {c.match}%</div>
      <div className="mt-[10px] border border-dashed border-[#cdd7c4] rounded-lg p-2 text-center text-[11px] font-semibold text-[#7c9b7f] cursor-grab">
        드래그해서 에디터에 추가하세요
      </div>
    </div>
  )
}

/** 유사 경험카드 카드 (원본 similarCards 렌더). */
function SimilarCard({ c }: { c: RefCard }) {
  return (
    <div className="border border-card rounded-[11px] p-3 cursor-grab hover:border-[#cdd7c4] hover:bg-[#fbfcf9]">
      <div className="flex items-center justify-between mb-[5px]">
        <span className="text-[10.5px] font-bold text-[#9a978d]">{c.id}</span>
        <div className="flex items-center gap-[6px]">
          <span className={statusClass(c.ok)}>{c.status}</span>
          <span className="text-[#c4c1b5] flex">
            <Icon name="more" />
          </span>
        </div>
      </div>
      <div className="text-[12.5px] font-bold text-heading mb-1">{c.title}</div>
      <div className="text-[11px] text-[#8a877d] leading-[1.45] mb-[7px]">
        {c.desc}
      </div>
      <div className="text-[10.5px] font-bold text-[#5a7a5f]">
        일치도 {c.match}%
      </div>
    </div>
  )
}

/** AI 챗봇 패널 (cards 변형). 원본 1278–1329. */
export function CardsChat({ onSend }: { onSend: (text: string) => void }) {
  const inputRef = useRef<HTMLInputElement>(null)

  return (
    <ChatAside>
      <ChatHeader title="AI 챗봇" />

      {/* 인사 + 입력 */}
      <div className="px-4 pt-4 pb-[18px] border-b border-[#f0eee6]">
        <div className="text-[14px] font-bold text-heading leading-[1.55] mb-[13px]">
          궁금한 점을 물어보세요!
          <br />
          <span className="font-medium text-[#7c7a70] text-[13px]">
            경험 검색, 분류, 작성 도움을 드릴게요.
          </span>
        </div>
        <ChatInput inputRef={inputRef} onSend={onSend} />
      </div>

      {/* 근거 경험카드 */}
      <div className="px-[18px] py-4 border-b border-[#f0eee6]">
        <div className="flex items-center gap-[7px] mb-3">
          <span className="text-[#5a7a5f] flex">
            <Icon name="target" />
          </span>
          <span className="text-[14px] font-bold text-heading">근거 경험카드</span>
          <span className="text-xs text-[#8a877d]">(1)</span>
        </div>
        {evidenceCards.map((c) => (
          <EvidenceCard key={c.id} c={c} />
        ))}
      </div>

      {/* 유사 경험카드 */}
      <div className="px-[18px] py-4 border-b border-[#f0eee6]">
        <div className="flex items-center gap-[7px] mb-3">
          <span className="text-[#5a7a5f] flex">
            <Icon name="layers" />
          </span>
          <span className="text-[14px] font-bold text-heading">유사 경험카드</span>
          <span className="text-xs text-[#8a877d]">(5)</span>
        </div>
        <div className="flex flex-col gap-[10px]">
          {similarCards.map((c) => (
            <SimilarCard key={c.id} c={c} />
          ))}
        </div>
        <button className="mt-[13px] w-full h-[38px] border border-[#e6e2d6] rounded-[9px] bg-white text-[12.5px] font-semibold text-[#5a5647] cursor-pointer hover:bg-[#f3f1ea]">
          더 많은 카드 보기
        </button>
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
            카드를 드래그해서 에디터에 추가하면 해당 경험을 자소서나 이력서에 쉽게 활용할 수 있어요!
          </div>
        </div>
      </div>
    </ChatAside>
  )
}
