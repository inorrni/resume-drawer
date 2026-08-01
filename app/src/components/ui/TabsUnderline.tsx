import { cn } from '@/lib/cn'

export interface UnderlineTab<T extends string> {
  key: T
  label: string
}

interface TabsUnderlineProps<T extends string> {
  tabs: UnderlineTab<T>[]
  value: T
  onChange: (key: T) => void
  className?: string
}

/** 원본의 밑줄 탭 (border-bottom 2.5px). jobs/resume/trait/match/settings 공용. */
export function TabsUnderline<T extends string>({
  tabs,
  value,
  onChange,
  className,
}: TabsUnderlineProps<T>) {
  return (
    <div className={cn('flex gap-6', className)}>
      {tabs.map((t) => {
        const active = t.key === value
        return (
          <button
            key={t.key}
            onClick={() => onChange(t.key)}
            className={cn(
              'pb-3 px-[2px] text-sm font-bold cursor-pointer whitespace-nowrap border-b-[2.5px]',
              active
                ? 'border-brand text-heading'
                : 'border-transparent text-[#a8a599]',
            )}
          >
            {t.label}
          </button>
        )
      })}
    </div>
  )
}
