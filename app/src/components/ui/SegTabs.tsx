import { cn } from '@/lib/cn'

export interface SegTab<T extends string> {
  key: T
  label: string
}

interface SegTabsProps<T extends string> {
  tabs: SegTab<T>[]
  value: T
  onChange: (key: T) => void
  className?: string
}

/** 원본의 세그먼트 토글(캘린더 뷰 전환 등). */
export function SegTabs<T extends string>({
  tabs,
  value,
  onChange,
  className,
}: SegTabsProps<T>) {
  return (
    <div className={cn('flex bg-[#f1efe8] rounded-[9px] p-[3px]', className)}>
      {tabs.map((t) => {
        const active = t.key === value
        return (
          <button
            key={t.key}
            onClick={() => onChange(t.key)}
            className={cn(
              'border-none rounded-[7px] px-[14px] py-[7px] text-[12.5px] font-semibold cursor-pointer whitespace-nowrap',
              active
                ? 'bg-brand text-white shadow-[0_1px_2px_rgba(0,0,0,.18)]'
                : 'bg-transparent text-[#8a877d]',
            )}
          >
            {t.label}
          </button>
        )
      })}
    </div>
  )
}
