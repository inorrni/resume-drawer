import type { ReactNode } from 'react'

/** 우측 AI 챗 패널 공통 컨테이너 (원본 aside width 308). */
export function ChatAside({ children }: { children: ReactNode }) {
  return (
    <aside className="dc-scroll w-[308px] flex-none h-full overflow-y-auto bg-white border-l border-card-alt flex flex-col">
      {children}
    </aside>
  )
}
