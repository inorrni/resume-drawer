import { cn } from '@/lib/cn'

interface ToggleProps {
  on: boolean
  onClick: () => void
  className?: string
}

/** 원본 스위치(track+knob). resume 섹션 on/off, settings 생성 옵션 공용. */
export function Toggle({ on, onClick, className }: ToggleProps) {
  return (
    <button
      onClick={onClick}
      className={cn(
        'w-10 h-[23px] flex-none rounded-[12px] cursor-pointer relative',
        on ? 'bg-brand' : 'bg-[#d3cfc2]',
        className,
      )}
    >
      <span
        className={cn(
          'absolute top-[2.5px] w-[18px] h-[18px] rounded-full bg-white shadow-[0_1px_2px_rgba(0,0,0,.3)]',
          on ? 'left-[19px]' : 'left-[2.5px]',
        )}
      />
    </button>
  )
}
