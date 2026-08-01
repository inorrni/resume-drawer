import { Icon } from '@/lib/icons'
import { navDef } from '@/data/mockData'
import type { NavKey } from '@/types'

interface SidebarProps {
  nav: NavKey
  onNav: (key: NavKey) => void
}

/** 좌측 서랍(파일 캐비닛) 네비게이션. 원본 <aside> 29–58 + navItems. */
export function Sidebar({ nav, onNav }: SidebarProps) {
  return (
    <aside
      className="w-[252px] flex-none h-full flex flex-col px-[14px] py-4"
      style={{
        background:
          'linear-gradient(180deg,#8f8f88 0%,#7c7c75 45%,#6f6f68 100%)',
        borderRight: '3px solid #5a5a54',
        boxShadow: 'inset -6px 0 14px rgba(0,0,0,.22)',
      }}
    >
      {/* 로고 */}
      <div
        className="flex items-center gap-[11px] px-3 py-[14px] mb-5 rounded-[9px]"
        style={{
          background:
            'linear-gradient(180deg,rgba(255,255,255,.14),rgba(0,0,0,.14))',
          boxShadow:
            'inset 0 1px 0 rgba(255,255,255,.28),inset 0 -1px 2px rgba(0,0,0,.3)',
        }}
      >
        <span className="text-[#eef0ea]">
          <Icon name="logo" />
        </span>
        <div className="leading-[1.05]">
          <div className="text-[19px] font-extrabold text-[#f3f4ef] tracking-[-.5px]">
            이력서랍
          </div>
          <div className="text-[9px] font-semibold tracking-[2px] text-[#c7c9c1] mt-[2px]">
            RESUME DRAWER
          </div>
        </div>
      </div>

      {/* 네비 */}
      <nav className="flex flex-col gap-[11px]">
        {navDef.map((item) => {
          const active = nav === item.key
          return (
            <button
              key={item.key}
              onClick={() => onNav(item.key)}
              className="flex items-center gap-3 w-full pl-[15px] pr-3 py-[13px] rounded-[9px] text-[13.5px] font-semibold cursor-pointer relative"
              style={{
                border: `1px solid ${active ? '#c6cebc' : '#bfbfb6'}`,
                background: active
                  ? 'linear-gradient(180deg,#eef2e8,#dae2ce)'
                  : 'linear-gradient(180deg,#eeeee7,#d5d5cc)',
                color: active ? '#2c4531' : '#4a483f',
                boxShadow: active
                  ? 'inset 0 1px 0 rgba(255,255,255,.85),0 2px 3px rgba(0,0,0,.28)'
                  : 'inset 0 1px 0 rgba(255,255,255,.75),0 1px 2px rgba(0,0,0,.22)',
              }}
            >
              <span
                className="flex"
                style={{ color: active ? '#3a5a40' : '#8a887e' }}
              >
                <Icon name={item.icon} />
              </span>
              <span className="flex-1 text-left whitespace-nowrap overflow-hidden text-ellipsis">
                {item.label}
              </span>
              <span
                className="absolute right-2 w-[5px] h-[22px] rounded-[3px]"
                style={{
                  background: active ? '#3a5a40' : '#b3b3a8',
                  boxShadow: 'inset 0 1px 1px rgba(0,0,0,.25)',
                }}
              />
            </button>
          )
        })}
      </nav>

      <div className="flex-1" />

      {/* 하단 서랍 + 라벨 플레이트 */}
      <div
        className="rounded-[11px] px-4 pt-[22px] pb-5"
        style={{
          background: 'linear-gradient(180deg,#8a8a83,#6c6c65)',
          boxShadow:
            'inset 0 2px 3px rgba(255,255,255,.16),inset 0 -3px 8px rgba(0,0,0,.34)',
          border: '1px solid #5c5c56',
        }}
      >
        <div
          className="h-4 rounded-[9px] mx-[26px] mb-5"
          style={{
            background: 'linear-gradient(180deg,#d7d7cf,#a9a9a1)',
            boxShadow:
              'inset 0 1px 0 rgba(255,255,255,.7),0 2px 3px rgba(0,0,0,.32)',
          }}
        />
        <div
          className="rounded-[7px] px-[10px] py-[15px] text-center"
          style={{
            background: 'linear-gradient(180deg,#efe9da,#ddd6c4)',
            boxShadow: 'inset 0 2px 5px rgba(0,0,0,.22)',
            border: '1px solid #b9b2a0',
          }}
        >
          <div className="text-[11px] font-bold tracking-[2.5px] text-[#5a5347]">
            RESUME DRAWER
          </div>
          <div className="text-[9.5px] font-semibold tracking-[2px] text-[#8a8271] mt-1">
            PERSONAL DATA
          </div>
        </div>
      </div>
    </aside>
  )
}
