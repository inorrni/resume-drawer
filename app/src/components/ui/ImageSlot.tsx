import { cn } from '@/lib/cn'

interface ImageSlotProps {
  shape?: 'rounded' | 'rect'
  radius?: number
  placeholder?: string
  className?: string
}

/**
 * 원본 <image-slot> 커스텀 엘리먼트 대체.
 * dc 런타임의 드래그·사이드카 영속 기능은 제외하고 placeholder 표시만 한다.
 */
export function ImageSlot({
  shape = 'rect',
  radius,
  placeholder,
  className,
}: ImageSlotProps) {
  const borderRadius = shape === 'rounded' ? (radius ?? 12) : (radius ?? 0)
  return (
    <div
      className={cn(
        'w-full h-full grid place-items-center bg-[#f3f1ea] border border-dashed border-[#d6d2c4] text-faint text-[11px] text-center px-3 leading-snug',
        className,
      )}
      style={{ borderRadius }}
    >
      {placeholder}
    </div>
  )
}
