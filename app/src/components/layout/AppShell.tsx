import type { ReactNode } from 'react'

/**
 * 3열 데스크톱 레이아웃 컨테이너. 원본 26 (min-width 1600).
 *
 * 이전: 'flex h-screen w-full min-w-[1600px] overflow-hidden'
 * → 창이 1600px 보다 좁으면 **페이지 전체**가 가로 스크롤돼 왼쪽 메뉴까지 화면 밖으로 밀렸다.
 * 지금은 root 에 min-w 를 두지 않아 페이지가 가로로 스크롤되지 않고,
 * 사이드바를 뺀 영역(App.tsx 의 가로 스크롤 래퍼)만 가로 스크롤한다(2026-07-29 요청).
 */
export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex h-screen w-full overflow-hidden bg-canvas">
      {children}
    </div>
  )
}
