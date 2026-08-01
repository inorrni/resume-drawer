import { EVENT_STYLES } from '@/data/mockData'
import type { CalEvent } from '@/types'

const HOURS = Array.from({ length: 10 }, (_, i) => 9 + i)

/** 일간 뷰(화요일=day 1). 원본 172–190. events는 rd_events 배선. */
export function DayView({ events }: { events: CalEvent[] }) {
  const dayEvents = events.filter((e) => e.day === 1)
  return (
    <div>
      <div className="text-[13px] font-bold text-brand mb-[10px]">
        화요일 일정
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
          className="flex-1 relative h-[432px]"
          style={{
            backgroundImage:
              'repeating-linear-gradient(#f0eee6 0 1px,transparent 1px 48px)',
            borderTop: '1px solid #f0eee6',
          }}
        >
          {dayEvents.map((e, idx) => {
            const s = EVENT_STYLES[e.cl]
            return (
              <div
                key={idx}
                className="absolute left-2 right-2 rounded-lg px-[11px] py-[9px] overflow-hidden"
                style={{
                  top: (e.s - 9) * 48 + 2,
                  height: (e.e - e.s) * 48 - 4,
                  background: s.bg,
                  borderLeft: `3px solid ${s.border}`,
                  color: s.text,
                }}
              >
                <span className="text-[13px] font-bold leading-[1.25]">
                  {e.title}
                </span>
                <div className="text-[11px] opacity-[.72] mt-[3px]">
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
