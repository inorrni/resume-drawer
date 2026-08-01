import type { RefObject } from 'react'
import { Icon, type IconName } from '@/lib/icons'
import { cn } from '@/lib/cn'

export interface ChatChip {
  label: string
  icon?: IconName
}

interface ChatChipsProps {
  chips: ChatChip[]
  inputRef: RefObject<HTMLInputElement>
  className?: string
}

/** 빠른 질문 칩 목록. 클릭 시 입력창에 문구를 채우고 포커스(원본 동작). */
export function ChatChips({ chips, inputRef, className }: ChatChipsProps) {
  return (
    <div className={cn('flex flex-col gap-2', className)}>
      {chips.map((c) => (
        <button
          key={c.label}
          onClick={() => {
            const el = inputRef.current
            if (el) {
              el.value = c.label
              el.focus()
            }
          }}
          className="flex items-center gap-[10px] w-full text-left px-[13px] py-[11px] border border-[#eae6da] rounded-[10px] bg-[#fbfaf5] text-[12.5px] font-semibold text-[#4a483f] cursor-pointer hover:border-brand hover:bg-[#f3f6ef]"
        >
          {c.icon && (
            <span className="text-[#7c9b7f] flex">
              <Icon name={c.icon} />
            </span>
          )}
          {c.label}
        </button>
      ))}
    </div>
  )
}
