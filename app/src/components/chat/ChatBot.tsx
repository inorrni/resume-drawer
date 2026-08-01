import { useEffect, useRef, useState } from 'react'
import { Icon } from '@/lib/icons'
import { cn } from '@/lib/cn'
import type { ChatMsg, NavKey } from '@/types'

// 전역 AI 챗봇 — 고정 챗 패널을 대신한다.
//
// 왜 바꿨나: 페이지마다 우측에 챗 패널이 붙어 있었는데 내용이 대부분 목업이었고,
// 화면 폭도 308px 씩 먹었다. 대화는 **페이지가 아니라 사용자에게 속하므로**
// 떠 있는 아이콘 하나로 모으고, 대화 상태는 App 이 들고 있어 페이지를 옮겨도 이어진다.

/** 페이지마다 "여기서 뭘 물어볼 수 있는지" 2개씩. 이동할 때 잠깐 띄운다. */
export const PAGE_HINTS: Record<NavKey, [string, string]> = {
  home: ['지원 현황 요약해줘', '마감 임박한 공고 알려줘'],
  cards: ['승인된 경험 카드 보여줘', 'React 관련 경험 찾아줘'],
  jobs: ['부산 지역 공고 보여줘', '이번 주 마감인 공고 있어?'],
  match: ['이 공고에 부족한 역량은?', '근거로 쓸 만한 카드 골라줘'],
  resume: ['이력서에 넣을 경험 추천해줘', '경력 요약 문장 만들어줘'],
  trait: ['내 강점 키워드 뽑아줘', '어떤 역량이 자주 나와?'],
  settings: ['수집 조건은 어떻게 설정해?', '지금 수집 파라미터 알려줘'],
}

interface Props {
  nav: NavKey
  chat: ChatMsg[]
  busy: boolean
  onSend: (text: string) => void
}

export function ChatBot({ nav, chat, busy, onSend }: Props) {
  const [open, setOpen] = useState(false)
  const [hint, setHint] = useState<[string, string] | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const bodyRef = useRef<HTMLDivElement>(null)
  const first = useRef(true)

  // 페이지를 옮기면 그 화면에서 물어볼 만한 예시 2개를 잠깐 보여준다.
  // (첫 진입에는 띄우지 않는다 — 화면을 열자마자 말풍선이 뜨면 성가시다)
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    if (open) return
    setHint(PAGE_HINTS[nav])
    const t = setTimeout(() => setHint(null), 6000)
    return () => clearTimeout(t)
  }, [nav, open])

  // 새 메시지가 오면 아래로.
  useEffect(() => {
    bodyRef.current?.scrollTo({ top: bodyRef.current.scrollHeight })
  }, [chat, busy])

  const submit = () => {
    const el = inputRef.current
    if (!el) return
    const v = el.value.trim()
    if (!v || busy) return
    el.value = ''
    onSend(v)
  }

  const ask = (q: string) => {
    setOpen(true)
    setHint(null)
    if (!busy) onSend(q)
  }

  return (
    <>
      {/* 접힌 상태: 페이지 이동 힌트 2개 */}
      {!open && hint && (
        <div className="fixed right-[92px] bottom-[30px] z-40 flex flex-col items-end gap-[6px]">
          {hint.map((q) => (
            <button
              key={q}
              onClick={() => ask(q)}
              className="max-w-[260px] px-[12px] py-[8px] rounded-[14px] rounded-br-[4px] bg-white border border-card shadow-[0_2px_10px_rgba(0,0,0,.10)] text-[12px] text-[#4a483f] text-right cursor-pointer hover:border-brand hover:text-brand"
            >
              {q}
            </button>
          ))}
        </div>
      )}

      {/* 패널 */}
      {open && (
        <div className="fixed right-[24px] bottom-[96px] z-40 w-[360px] h-[520px] bg-white border border-card rounded-[16px] shadow-[0_8px_32px_rgba(0,0,0,.18)] flex flex-col overflow-hidden">
          <div className="flex items-center gap-[9px] px-4 py-3 border-b border-[#f0eee6]">
            <span className="w-[28px] h-[28px] rounded-[9px] bg-[#eef1e9] grid place-items-center text-brand">
              <Icon name="spark" />
            </span>
            <span className="flex-1 text-[14px] font-bold text-heading">이력서랍 AI</span>
            <button
              onClick={() => setOpen(false)}
              className="w-7 h-7 grid place-items-center text-faint cursor-pointer rounded-md hover:bg-[#f3f1ea]"
            >
              <Icon name="close" />
            </button>
          </div>

          <div ref={bodyRef} className="dc-scroll flex-1 overflow-y-auto px-4 py-3">
            {chat.length === 0 ? (
              <div className="text-[13px] text-[#7c7a70] leading-[1.6]">
                안녕하세요 👋
                <br />
                저장된 경험 카드·공고·지원 내역을 찾아드릴게요.
                <div className="mt-3 flex flex-col gap-[6px]">
                  {PAGE_HINTS[nav].map((q) => (
                    <button
                      key={q}
                      onClick={() => ask(q)}
                      className="text-left px-3 py-2 rounded-[9px] border border-[#e6e2d6] bg-white text-[12px] text-[#4a483f] cursor-pointer hover:border-brand hover:text-brand"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-[10px]">
                {chat.map((m, i) => (
                  <div
                    key={i}
                    className={cn(
                      'max-w-[86%] px-3 py-2 rounded-[12px] text-[12.5px] leading-[1.65] whitespace-pre-wrap',
                      m.role === 'user'
                        ? 'self-end bg-brand text-white rounded-br-[4px]'
                        : 'self-start bg-[#f3f1ea] text-[#3a3830] rounded-bl-[4px]',
                    )}
                  >
                    {m.text}
                  </div>
                ))}
                {busy && (
                  <div className="self-start px-3 py-2 rounded-[12px] bg-[#f3f1ea] text-[12.5px] text-[#8a877d]">
                    찾아보는 중...
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="p-3 border-t border-[#f0eee6] flex items-center gap-2">
            <input
              ref={inputRef}
              placeholder="내 데이터에 대해 물어보세요"
              onKeyDown={(e) => e.key === 'Enter' && submit()}
              className="flex-1 h-9 px-3 border border-[#e0dccf] rounded-[9px] text-[12.5px] outline-none focus:border-brand"
            />
            <button
              onClick={submit}
              disabled={busy}
              className="w-9 h-9 flex-none rounded-[9px] bg-brand text-white grid place-items-center cursor-pointer hover:bg-brand-dark disabled:opacity-50"
            >
              <Icon name="send" />
            </button>
          </div>
        </div>
      )}

      {/* 떠 있는 버튼 */}
      <button
        onClick={() => {
          setOpen((v) => !v)
          setHint(null)
        }}
        title="이력서랍 AI"
        className="fixed right-[24px] bottom-[24px] z-40 w-[56px] h-[56px] rounded-full bg-brand text-white grid place-items-center shadow-[0_4px_16px_rgba(58,90,64,.35)] cursor-pointer hover:bg-brand-dark"
      >
        <Icon name={open ? 'close' : 'spark'} size={22} />
      </button>
    </>
  )
}
