import type { HTMLAttributes } from 'react'
import { cn } from '@/lib/cn'

/**
 * 원본 목업에서 반복되는 흰 카드(section) 크롬.
 * 패딩은 위치마다 달라 caller가 className으로 지정.
 */
export function Section({
  className,
  children,
  ...rest
}: HTMLAttributes<HTMLElement>) {
  return (
    <section
      className={cn(
        'bg-white border border-card rounded-card shadow-card',
        className,
      )}
      {...rest}
    >
      {children}
    </section>
  )
}
