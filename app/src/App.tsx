import { useState } from 'react'
import { AppShell } from '@/components/layout/AppShell'
import { Sidebar } from '@/components/layout/Sidebar'
import { TopBar } from '@/components/layout/TopBar'
import { ChatBot } from '@/components/chat/ChatBot'
import { HomeView } from '@/components/home/HomeView'
import { CardsView } from '@/components/cards/CardsView'
import { JobsView } from '@/components/jobs/JobsView'
import { JobsAside } from '@/components/jobs/JobsAside'
import { ResumeView } from '@/components/resume/ResumeView'
import { TraitView } from '@/components/trait/TraitView'
import { MatchView } from '@/components/match/MatchView'
import { MatchAside } from '@/components/match/MatchAside'
import { MatchRecoProvider } from '@/components/match/recoContext'
import { SettingsView } from '@/components/settings/SettingsView'
import { useAuth } from '@/auth/AuthProvider'
import { AuthView } from '@/auth/AuthView'
import { Icon } from '@/lib/icons'
import { useHashNav } from '@/lib/useHashNav'
import { askAssistant } from '@/api/assist'
import type { CalView, ChatMsg } from '@/types'

/** 마지막으로 보던 캘린더 뷰(일간/타임라인/주간/월간)를 브라우저에 남긴다. */
const CAL_KEY = 'rd.calView'
const CAL_KEYS: CalView[] = ['day', 'timeline', 'week', 'month']

export default function App() {
  const { session, loading } = useAuth()

  if (loading) {
    return (
      <div className="min-h-screen w-full grid place-items-center bg-canvas text-faint">
        <div className="flex flex-col items-center gap-3">
          <Icon name="logo" size={32} />
          <span className="text-sm">불러오는 중...</span>
        </div>
      </div>
    )
  }
  if (!session) return <AuthView />

  return <AppView />
}

function AppView() {
  // 원본 단일 state 객체 중 App 레벨에 필요한 것(nav/cal/chat)만 보유.
  // 각 뷰의 서브 상태(탭·토글 등)는 해당 뷰가 자체 useState로 관리.
  // 화면 경로는 URL 해시(`#/cards`)에 남긴다 — 새로고침·뒤로가기에서 화면이 유지된다.
  const [nav, setNav] = useHashNav()
  // 캘린더 뷰는 **브라우저에 남긴다** — 재접속하면 마지막에 보던 뷰로 연다(2026-08-03 요청).
  // 해시가 아니라 localStorage 인 이유: 캘린더 뷰는 링크로 공유할 만한 상태가 아니고,
  // 홈(`#/home`) 안의 개인 취향이라 URL 을 더럽힐 필요가 없다.
  // 원본: const [cal, setCal] = useState<CalView>('month')  // 월간 고정 시작
  const [cal, setCalState] = useState<CalView>(() => {
    const saved = localStorage.getItem(CAL_KEY)
    return CAL_KEYS.includes(saved as CalView) ? (saved as CalView) : 'month'
  })
  const setCal = (v: CalView) => {
    setCalState(v)
    localStorage.setItem(CAL_KEY, v)
  }

  // 대화는 **페이지가 아니라 사용자에게 속한다** — App 이 들고 있어 화면을 옮겨도 이어진다.
  const [chat, setChat] = useState<ChatMsg[]>([])
  const [chatBusy, setChatBusy] = useState(false)

  const send = async (text: string) => {
    const history = chat.map((m) => ({ role: m.role, text: m.text }))
    setChat((s) => [...s, { role: 'user', text }])
    setChatBusy(true)
    try {
      const r = await askAssistant(text, history, nav)
      setChat((s) => [...s, { role: 'assistant', text: r.answer }])
    } catch (e) {
      setChat((s) => [
        ...s,
        { role: 'assistant', text: e instanceof Error ? e.message : '답변에 실패했어요.' },
      ])
    } finally {
      setChatBusy(false)
    }
  }

  const centerView = {
    home: <HomeView cal={cal} onCal={setCal} />,
    cards: <CardsView />,
    jobs: <JobsView />,
    resume: <ResumeView />,
    trait: <TraitView />,
    match: <MatchView />,
    settings: <SettingsView />,
  }[nav]

  // 우측 패널은 **실제 내용이 있는 화면에만** 둔다.
  // (예전에는 모든 화면에 챗 패널이 붙어 있었지만 대부분 목업이었고 폭만 먹었다.
  //  AI 대화는 우하단 챗봇으로 옮겼다.)
  const aside = {
    home: null,
    cards: null,
    jobs: <JobsAside />,
    // 이력서도 자소서와 같은 승인 경험카드 패널을 쓴다 — 다만 프로젝트별로 묶는다(2026-07-29 지시).
    resume: (
      <MatchAside
        byProject
        hint={
          <>
            카드를 <b>편집 중인 섹션에 끌어다 놓으면</b> 그 경험의 서술이 본문에 삽입됩니다.
          </>
        }
      />
    ),
    trait: null,
    // 자소서 화면만 카드 다중 선택을 쓴다 — 여러 장을 체크해 끌면 에디터가 AI 로 한 문단을 만든다.
    match: <MatchAside selectable />,
    settings: null,
  }[nav]

  return (
    <AppShell>
      <Sidebar nav={nav} onNav={setNav} />
      {/* 왼쪽 메뉴를 제외한 영역만 가로 스크롤한다(2026-07-29 요청).
          세로 스크롤은 예전처럼 안쪽 main 이 가지므로 여기서는 overflow-y-hidden 으로 못박는다
          (overflow-x 만 auto 로 두면 CSS 규칙상 y 도 auto 가 되어 세로 스크롤이 이중으로 생긴다).
          min-w 1348 = 원본 최소폭 1600 − 사이드바 252. */}
      {/* 스크롤 막대는 감춘다(no-scrollbar) — 스크롤 동작은 그대로(2026-07-29 요청) */}
      {/* 추천 근거 경험은 자소서 화면이 계산하고 우측 패널이 보여 준다 — 둘이 형제라 컨텍스트로 잇는다. */}
      <MatchRecoProvider>
        <div className="no-scrollbar flex-1 min-w-0 h-full overflow-x-auto overflow-y-hidden">
          <div className="flex h-full min-w-[1348px]">
            <main className="no-scrollbar flex-1 min-w-0 h-full overflow-y-auto flex flex-col">
              <TopBar />
              {centerView}
            </main>
            {aside}
          </div>
        </div>
      </MatchRecoProvider>
      <ChatBot nav={nav} chat={chat} busy={chatBusy} onSend={send} />
    </AppShell>
  )
}
