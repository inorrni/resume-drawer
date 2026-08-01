import { EVENT_STYLES } from '@/data/mockData'
import { Icon } from '@/lib/icons'
import type { CalEvent } from '@/types'

// start 포맷은 원본 quirk 유지 (소수부 있으면 :30).
const fmt = (s: number) =>
  `${s < 10 ? '0' : ''}${Math.floor(s)}:${s % 1 ? '30' : '00'}`

interface Props {
  events: CalEvent[]
  onDelete?: (index: number) => void
}

/** 타임라인 뷰. 원본 156–168. events는 rd_events 배선. */
export function TimelineView({ events, onDelete }: Props) {
  if (events.length === 0) {
    return (
      <div className="text-[12.5px] text-faint py-10 text-center">
        등록된 일정이 없어요. “일정 추가”로 등록해보세요.
      </div>
    )
  }
  // 원본 인덱스를 보존한 채 시작 시각 정렬(삭제 시 인덱스 매핑용).
  const sorted = events
    .map((e, index) => ({ e, index }))
    .sort((a, b) => a.e.s - b.e.s)

  return (
    <div className="flex flex-col">
      {sorted.map(({ e, index }) => (
        <div
          key={index}
          className="group flex items-start gap-4 px-1 py-3 border-b border-[#f2f0e8]"
        >
          <span className="w-[52px] flex-none text-xs font-bold text-[#6a675e] pt-[2px]">
            {fmt(e.s)}
          </span>
          <span
            className="w-[11px] h-[11px] rounded-full flex-none mt-1"
            style={{ background: EVENT_STYLES[e.cl].dot }}
          />
          <div className="flex-1">
            <div className="text-sm font-semibold text-ink">{e.title}</div>
            <div className="text-[11.5px] text-faint mt-[2px]">{e.time}</div>
          </div>
          {onDelete && (
            <button
              onClick={() => onDelete(index)}
              title="삭제"
              className="opacity-0 group-hover:opacity-100 text-faint hover:text-[#c4472f] cursor-pointer mt-[2px]"
            >
              <Icon name="close" size={14} />
            </button>
          )}
        </div>
      ))}
    </div>
  )
}
