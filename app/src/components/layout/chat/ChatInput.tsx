import type { RefObject } from 'react'
import { Icon } from '@/lib/icons'

interface ChatInputProps {
  inputRef: RefObject<HTMLInputElement>
  onSend: (text: string) => void
}

/** 챗 입력창 + 전송 버튼. inputRef는 부모가 소유(칩이 값을 채울 수 있게). */
export function ChatInput({ inputRef, onSend }: ChatInputProps) {
  const submit = () => {
    const el = inputRef.current
    if (!el) return
    const v = el.value.trim()
    if (!v) return
    el.value = ''
    onSend(v)
  }
  return (
    <div className="flex items-center gap-2 border border-[#e0dccf] rounded-[11px] pl-[14px] pr-[5px] py-[5px] bg-white focus-within:border-brand">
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
  )
}
