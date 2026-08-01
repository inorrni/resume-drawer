import { useMemo } from 'react'
import { ChatAside } from '@/components/layout/chat/ChatAside'
import { KakaoJobMap } from '@/components/jobs/KakaoJobMap'
import { JobDeadlineCalendar } from '@/components/jobs/JobDeadlineCalendar'
import { useJobs } from '@/hooks/useJobs'
import { useProfile } from '@/hooks/useProfile'
import { useHashParam } from '@/lib/useHashNav'

// 공고 탐색 우측 패널 — **실제 공고 마감일 기준** 캘린더 + 공고 지도.
//
// 이전에는 목업 일정(네이버 1차 면접…)과 `2024년 7월` 하드코딩 미니 캘린더였다.
// 달력은 홈과 같은 컴포넌트를 쓴다(JobDeadlineCalendar).
//
// 높이 규칙(2026-07-29 요청): **패널 자체에는 세로 스크롤이 생기지 않게 고정**한다.
// 자리가 부족하면 안쪽 두 블록(달력 / 이번 달·선택일 마감 공고)이 각자 스크롤한다(`fillHeight`).
// 미니 지도는 전체 세로의 **40%**를 차지한다(`basis-[40%]` — 줄지도 늘지도 않는다).
// 달력은 자연 높이만 쓰고(`flex-initial`) 남는 높이는 마감 공고 목록이 받는다.

export function JobsAside() {
  const { data: jobs } = useJobs()
  const { data: profile } = useProfile()
  const rows = useMemo(() => jobs ?? [], [jobs])

  // 상세 화면(`#/jobs?job=<id>`)이면 그 공고를 달력·지도에 연동한다(2026-07-29 요청).
  // 목록으로 돌아오면 null 이 되어 전체 보기로 돌아간다.
  const [detailId] = useHashParam('job')
  const focusJob = useMemo(
    () => (detailId ? rows.find((j) => j.id === detailId) ?? null : null),
    [detailId, rows],
  )

  return (
    <ChatAside>
      {/* 패널 높이를 넘기지 않는 고정 컨테이너 — 스크롤은 안쪽 블록이 가진다 */}
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
        {/* 공고 마감 일정 — 남은 60% */}
        <div className="flex-1 min-h-0 flex flex-col px-[18px] pt-[18px] pb-3 border-b border-[#f0eee6]">
          <div className="flex items-baseline gap-2 mb-3 flex-none">
            <span className="text-sm font-bold text-heading">공고 마감 일정</span>
            {focusJob && (
              <span className="text-[11px] text-brand font-semibold truncate">
                {focusJob.deadline
                  ? `${focusJob.deadline.slice(5).replace('-', '/')} 마감`
                  : '마감일 없음(상시)'}
              </span>
            )}
          </div>
          {/* 목록이 스크롤되므로 표시 상한을 5 → 20 으로 올렸다(잘려 안 보이던 공고까지 닿게) */}
          <JobDeadlineCalendar jobs={rows} listLimit={20} fillHeight focusJob={focusJob} />
        </div>

        {/* 공고 지도(옛 '미니 지도') — 전체 세로의 40% (1/4 에서 늘렸다, 2026-07-29 요청) */}
        <div className="basis-[40%] shrink-0 min-h-0 flex flex-col px-[18px] pt-3 pb-4">
          <div className="flex items-baseline gap-2 mb-2 flex-none">
            <span className="text-sm font-bold text-heading">공고 지도</span>
            {/* 주소가 없는 공고는 이 자리를 비워 둔다(2026-07-29 요청) —
                예전엔 '위치 미기재'를 적었는데, 없는 정보를 굳이 문구로 알릴 필요가 없다. */}
            {focusJob?.location_text && (
              <span className="text-[11px] text-brand font-semibold truncate">
                {focusJob.location_text}
              </span>
            )}
          </div>
          <div className="relative flex-1 min-h-0 rounded-[11px] overflow-hidden border border-[#eae6da]">
            <KakaoJobMap
              jobs={rows}
              commuteMin={profile?.commute_limit_min ?? 60}
              focusJobId={focusJob?.id ?? null}
            />
          </div>
        </div>
      </div>
    </ChatAside>
  )
}
