import { Icon } from '@/lib/icons'
import { weekDayLabels, EVENT_STYLES } from '@/data/mockData'
import type { CalEvent } from '@/types'
import { cn } from '@/lib/cn'

const HOURS = Array.from({ length: 10 }, (_, i) => 9 + i) // 09:00 ~ 18:00
const COL_W = 100 / 7

/** 주간 뷰. 원본 122–152. */
export function WeekView({ events }: { events: CalEvent[] }) {
  return (
    <div>
      <div className="flex pl-[44px] mb-2">
        {weekDayLabels.map((d, i) => (
          <div key={i} className="flex-1 text-center">
            <span
              className={cn(
                i === 2
                  ? 'inline-flex items-center gap-1 text-[12.5px] font-bold text-white bg-brand px-[9px] py-[3px] rounded-[13px]'
                  : 'text-[12.5px] font-semibold text-muted',
              )}
            >
              {d.day} {d.dow}
            </span>
          </div>
        ))}
      </div>
      <div className="flex">
        <div className="w-[44px] flex-none relative h-[432px]">
          {HOURS.map((h) => (
            <div
              key={h}
              className="absolute right-2 text-[10.5px] text-[#a8a599]"
              style={{ top: (h - 9) * 48 - 6 }}
            >
              {String(h).padStart(2, '0')}:00
            </div>
          ))}
        </div>
        <div
          className="flex-1 relative h-[432px] rounded-[2px]"
          style={{
            backgroundImage:
              'repeating-linear-gradient(#f0eee6 0 1px,transparent 1px 48px)',
            borderTop: '1px solid #f0eee6',
          }}
        >
          <div className="absolute inset-0 flex pointer-events-none">
            {Array.from({ length: 7 }).map((_, i) => (
              <div
                key={i}
                className="flex-1"
                style={{ borderRight: i < 6 ? '1px solid #f4f2ea' : undefined }}
              />
            ))}
          </div>
          {events.map((e, idx) => {
            const s = EVENT_STYLES[e.cl]
            return (
              <div
                key={idx}
                className="absolute rounded-[7px] px-2 py-[5px] overflow-hidden leading-[1.2]"
                style={{
                  left: `calc(${e.day * COL_W}% + 4px)`,
                  width: `calc(${COL_W}% - 8px)`,
                  top: (e.s - 9) * 48 + 2,
                  height: (e.e - e.s) * 48 - 4,
                  background: s.bg,
                  borderLeft: `3px solid ${s.border}`,
                  color: s.text,
                }}
              >
                <div className="flex items-center gap-1">
                  <span className="text-[11.5px] font-bold leading-[1.2] whitespace-nowrap overflow-hidden text-ellipsis">
                    {e.title}
                  </span>
                  {e.bell && (
                    <span className="inline-flex text-[#c99a1e]">
                      <Icon name="bellSm" />
                    </span>
                  )}
                </div>
                <div className="text-[10px] opacity-[.72] mt-[2px] whitespace-nowrap overflow-hidden text-ellipsis">
                  {e.time}
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
