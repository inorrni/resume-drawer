import { supabase } from '@/lib/supabase'
import type { JobApiParams } from '@/data/alioCodes'

/** EF3 collect-jobs 수집 결과. */
export interface CollectResult {
  collected: number
  deduped: number
  jobs: { id: string; title: string | null; company: string | null }[]
  partial: boolean
  errors: { adapter: string; message: string }[]
}

/** EF3 미리보기 — 저장하지 않고 원본 응답만 가져온다. */
export interface CollectPreview {
  requestUrl: string
  totalCount: number | null
  listRow: Record<string, unknown> | null
  detail: Record<string, unknown> | null
  detailRequestUrl: string | null
  normalized: Record<string, unknown> | null
}

async function invokeCollect(body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke('collect-jobs', { body })
  if (error) throw error
  if (!data?.ok) throw new Error(data?.error?.message ?? '공고 수집에 실패했어요.')
  return data.data
}

/** 설정된 파라미터로 실제 수집 → rd_jobs upsert. */
export async function collectJobs(params: JobApiParams): Promise<CollectResult> {
  return (await invokeCollect({
    adapters: ['alio'],
    query: { params, limit: params.numOfRows },
  })) as CollectResult
}

/** 목록 1건 + 그 공고의 상세 원본 응답. 저장하지 않는다. */
export async function previewJobApi(params: JobApiParams): Promise<CollectPreview> {
  const data = await invokeCollect({
    action: 'preview',
    adapters: ['alio'],
    query: { params },
  })
  // 배포된 함수가 preview 액션을 모르면 action 을 무시하고 '수집'을 수행한 뒤
  // {collected,jobs,...} 를 돌려준다 → 화면엔 아무것도 안 뜨고 공고만 저장된다.
  // 그 상태를 조용히 넘기지 않고 재배포가 필요하다고 알린다.
  if (!data?.preview) {
    const n = typeof data?.collected === 'number' ? data.collected : null
    throw new Error(
      '배포된 collect-jobs 함수가 미리보기를 지원하지 않아요. ' +
        '`npx supabase functions deploy collect-jobs` 로 재배포해주세요.' +
        (n !== null ? ` (구버전이 미리보기 대신 수집을 실행해 ${n}건이 저장됐습니다.)` : ''),
    )
  }
  return data.preview as CollectPreview
}
