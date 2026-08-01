import { useState } from 'react'
import { Icon } from '@/lib/icons'
import { useAuth } from '@/auth/AuthProvider'

/** 상단 바: 전체검색 · AI ONLINE · 알림 · 프로필(로그인 사용자 + 로그아웃). 원본 64–77. */
export function TopBar() {
  const { user, signOut } = useAuth()
  const [open, setOpen] = useState(false)
  const email = user?.email ?? ''
  const initial = email.charAt(0).toUpperCase() || '?'

  return (
    <div className="flex items-center gap-5 px-[30px] pt-5">
      {/* 전체 검색: 동작하지 않는 입력칸이라 숨긴다. 검색은 챗봇(우하단)이 대신한다.
      <div className="relative flex-1 max-w-[560px]">
        <span className="absolute right-4 top-1/2 -translate-y-1/2 text-faint">
          <Icon name="search" />
        </span>
        <input
          placeholder="전체 검색 (문서, 경험, 공고 검색)"
          className="w-full h-[46px] border border-[#e0dccf] rounded-[11px] bg-white pl-[18px] pr-[46px] text-sm text-ink outline-none shadow-[0_1px_2px_rgba(0,0,0,.03)] focus:border-brand"
        />
      </div>
      */}
      <div className="flex-1" />
      {/* AI ONLINE: 실제 상태를 반영하지 않는 표시라 숨긴다.
      <div className="flex items-center gap-[7px] text-[13px] font-semibold text-brand">
        AI ONLINE
        <span className="w-2 h-2 rounded-full bg-[#3a8a4a] shadow-[0_0_0_3px_rgba(58,138,74,.18)]" />
      </div>
      */}
      <button className="w-10 h-10 border border-[#e6e2d6] rounded-[10px] bg-white grid place-items-center text-[#6a675e] cursor-pointer hover:bg-[#f3f1ea]">
        <Icon name="bell" />
      </button>

      <div className="relative">
        <button
          onClick={() => setOpen((v) => !v)}
          className="flex items-center gap-[9px] h-10 border border-[#e6e2d6] rounded-[22px] bg-white pl-[5px] pr-3 cursor-pointer hover:bg-[#f3f1ea]"
        >
          <span className="w-[30px] h-[30px] rounded-full bg-[linear-gradient(135deg,#b8c4ae,#8ba07f)] grid place-items-center text-white text-xs font-bold">
            {initial}
          </span>
          <span className="text-[13px] font-semibold text-ink max-w-[160px] truncate">
            {email}
          </span>
          <span className="text-faint">
            <Icon name="chevDown" />
          </span>
        </button>

        {open && (
          <>
            {/* 바깥 클릭 닫기 */}
            <div
              className="fixed inset-0 z-10"
              onClick={() => setOpen(false)}
            />
            <div className="absolute right-0 top-[46px] z-20 w-[220px] bg-white border border-card rounded-[11px] shadow-[0_4px_16px_rgba(0,0,0,.12)] p-2">
              <div className="px-3 py-2 text-[12px] text-faint truncate border-b border-[#f0eee6] mb-1">
                {email}
              </div>
              <button
                onClick={() => {
                  setOpen(false)
                  void signOut()
                }}
                className="w-full text-left px-3 py-2 rounded-[8px] text-[13px] font-semibold text-[#c4472f] hover:bg-[#f6e2dd] cursor-pointer"
              >
                로그아웃
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
