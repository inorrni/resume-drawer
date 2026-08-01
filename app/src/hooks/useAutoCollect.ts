import { useCallback, useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useSaveSettings, useSettings } from '@/hooks/useSettings'
import { collectJobs } from '@/api/collect'
import { defaultJobApiParams, type JobApiParams } from '@/data/alioCodes'
import { friendlyError } from '@/lib/friendlyError'

const HOUR_MS = 3600_000
/** 주기 도래 여부를 다시 판정하는 간격. 앱이 열려 있는 동안만 돈다. */
const TICK_MS = 60_000

export interface AutoCollectState {
  /** 설정된 주기(시간). 0 = 사용 안 함. */
  hours: number
  lastAt: Date | null
  /** 다음 자동수집까지 남은 ms. 주기 미설정이면 null. */
  dueInMs: number | null
  running: boolean
  error: string | null
  lastResult: { collected: number; deduped: number } | null
  /** 주기와 무관하게 지금 수집. */
  collectNow: () => void
}

/**
 * 앱 내 자동수집 — 연동 서비스에서 저장한 조회 파라미터로 EF3를 주기적으로 호출한다.
 * 앱이 열려 있는 동안에만 동작한다(서버 크론이 아님). 마지막 수집 시각은
 * rd_settings.last_collected_at 에 저장돼 새로고침·다른 기기에서도 이어진다.
 */
export function useAutoCollect(): AutoCollectState {
  const { data: settings } = useSettings()
  const saveSettings = useSaveSettings()
  const qc = useQueryClient()

  const [running, setRunning] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [lastResult, setLastResult] =
    useState<AutoCollectState['lastResult']>(null)
  const [now, setNow] = useState(() => Date.now())
  // 동시 실행 방지 — 렌더와 무관하게 즉시 반영돼야 해서 ref.
  const busy = useRef(false)

  const params: JobApiParams = {
    ...defaultJobApiParams,
    ...(settings?.job_api_params ?? {}),
  }
  const hours = Number(params.autoCollectHours) || 0
  const lastAt = settings?.last_collected_at
    ? new Date(settings.last_collected_at)
    : null

  const run = useCallback(async () => {
    if (busy.current) return
    busy.current = true
    setRunning(true)
    setError(null)
    try {
      const res = await collectJobs(params)
      setLastResult({ collected: res.collected, deduped: res.deduped })
      // 수집 시각을 서버에 남겨 다음 주기 판정 기준으로 삼는다.
      await saveSettings.mutateAsync({
        last_collected_at: new Date().toISOString(),
      })
      qc.invalidateQueries({ queryKey: ['jobs'] })
    } catch (e) {
      setError(friendlyError(e) || String(e))
      // 실패해도 시각을 갱신해 매 tick 마다 재시도하지 않게 한다(다음 주기에 재시도).
      await saveSettings
        .mutateAsync({ last_collected_at: new Date().toISOString() })
        .catch(() => {})
    } finally {
      busy.current = false
      setRunning(false)
    }
  }, [params, qc, saveSettings])

  // 1분마다 현재 시각을 갱신 → 아래 판정 effect 와 남은 시간 표시가 함께 움직인다.
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), TICK_MS)
    return () => clearInterval(t)
  }, [])

  const dueInMs =
    hours > 0
      ? lastAt
        ? Math.max(0, lastAt.getTime() + hours * HOUR_MS - now)
        : 0 // 한 번도 수집한 적 없으면 즉시 대상
      : null

  useEffect(() => {
    if (!settings) return // 설정 로드 전에는 판정하지 않음
    if (hours <= 0) return
    if (dueInMs !== 0) return
    void run()
    // run 은 params 로 매 렌더 새로 만들어져 deps 에 넣으면 루프가 된다.
    // 판정에 필요한 값만 deps 로 둔다(중복 실행은 busy ref 가 막는다).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings, hours, dueInMs])

  return {
    hours,
    lastAt,
    dueInMs,
    running,
    error,
    lastResult,
    collectNow: () => void run(),
  }
}
