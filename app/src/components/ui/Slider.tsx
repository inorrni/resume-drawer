import { Icon } from '@/lib/icons'

interface SliderProps {
  label: string
  sub: string
  value: number
  display: string
  min: number
  max: number
  step: number
  ticks: string[]
  hint: string
  onChange: (value: number) => void
}

/** 원본 목업 생성 파라미터 슬라이더 행 (label+값 표시 · range · 눈금 · 힌트). 원본 1077–1085. */
export function Slider({
  label,
  sub,
  value,
  display,
  min,
  max,
  step,
  ticks,
  hint,
  onChange,
}: SliderProps) {
  return (
    <div className="grid grid-cols-[172px_minmax(88px,1fr)_58px_128px] gap-3 items-center">
      <div className="min-w-0">
        <div className="flex items-center gap-[5px] text-[13px] font-bold text-heading">
          {label}
          <span className="text-[#c4c1b5] flex">
            <Icon name="info" />
          </span>
        </div>
        <div className="text-[10.5px] text-[#9a978d] mt-[2px]">{sub}</div>
      </div>
      <div>
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onChange(parseFloat(e.target.value))}
          className="w-full accent-brand cursor-pointer"
        />
        <div className="flex justify-between mt-[2px] text-[9.5px] text-[#b3b0a5]">
          {ticks.map((tk, i) => (
            <span key={i}>{tk}</span>
          ))}
        </div>
      </div>
      <div className="h-9 border border-[#e0dccf] rounded-[8px] grid place-items-center text-[13px] font-bold text-[#3a3830]">
        {display}
      </div>
      <div className="text-[10.5px] text-[#9a978d] leading-[1.4]">{hint}</div>
    </div>
  )
}
