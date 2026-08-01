import { Icon } from '@/lib/icons'

/** 챗 패널 헤더 (spark + 제목 + expand/close). */
export function ChatHeader({ title }: { title: string }) {
  return (
    <div className="flex items-center gap-[9px] px-[18px] pt-[18px] pb-[14px] border-b border-[#f0eee6] sticky top-0 bg-white z-[2]">
      <span className="w-[30px] h-[30px] rounded-[9px] bg-[#eef1e9] grid place-items-center text-brand">
        <Icon name="spark" />
      </span>
      <span className="flex-1 text-[15px] font-bold text-heading">{title}</span>
      <button className="w-7 h-7 grid place-items-center text-faint cursor-pointer rounded-md hover:bg-[#f3f1ea]">
        <Icon name="expand" />
      </button>
      <button className="w-7 h-7 grid place-items-center text-faint cursor-pointer rounded-md hover:bg-[#f3f1ea]">
        <Icon name="close" />
      </button>
    </div>
  )
}
