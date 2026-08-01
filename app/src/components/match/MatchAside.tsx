import { useMemo, useState, type ReactNode } from 'react'
import { maskOrgLabel } from '@/lib/orgMask'
import { Icon } from '@/lib/icons'
import { ChatAside } from '@/components/layout/chat/ChatAside'
import { useCards } from '@/hooks/useCards'
import { useReco } from '@/components/match/recoContext'
import { cn } from '@/lib/cn'
import type { Card } from '@/types/domain'

// 매칭/자소서 우측 패널 — **승인완료 경험카드**.
//
// 원래 이 자리에는 "자소서 작성 TIP"·"추천 표현" 같은 일반론이 있었다.
// 자소서를 쓸 때 실제로 필요한 것은 조언이 아니라 **내가 승인한 근거**이므로 그것으로 바꿨다.
// 카드를 에디터로 끌어다 놓으면 STAR 서술이 초안에 삽입된다(드래그앤드롭).
//
// 2026-07-29: **이력서 화면도 같은 패널을 쓴다**(사용자 지시). 이력서에서는 카드를
// 프로젝트별로 묶어 보여 주므로 `byProject` 프롭을 뒀다 — 같은 목록을 두 벌 만들지 않기 위해서다.

/**
 * 카드의 프로젝트명. `rd_cards` 에 프로젝트 컬럼이 없어 `cluster_key` 앞부분(프로젝트 slug)을 쓴다.
 * `CardsView.projectOf` 의 폴백과 같은 규칙 — 그쪽은 임포트 클러스터가 있으면 라벨을 먼저 보지만
 * 이 패널에는 임포트 상태가 없다.
 */
function projectOf(card: Card): string {
  const head = card.cluster_key?.split(':')[0]
  const label = head && head !== 'none' ? head.replace(/-/g, ' ') : '미지정'
  // 그룹 제목에 고객사·현장 이름이 그대로 들어 있다(`23.05.○○ 교통정보센터 페이지 고도화` 처럼).
  // 화면을 공유하거나 캡처하면 그대로 노출되므로 성격으로 바꿔 보여 준다(2026-07-29).
  return maskOrgLabel(label)
}

/** 드래그로 옮길 때 에디터에 꽂히는 문장. 카드에 있는 사실만 쓴다. */
export function cardToText(c: Card): string {
  const result = c.result_metric || c.result_narrative || ''
  return [c.star_s, c.star_t, c.star_a, result && `그 결과 ${result}`]
    .filter(Boolean)
    .join(' ')
}

/** 드래그 데이터 형식 — 에디터가 이 타입으로 받는다. */
export const CARD_DRAG_TYPE = 'application/x-rd-card'

/**
 * 드래그로 실려 가는 것. 예전에는 문장(text)만 실었는데, 여러 장을 묶어 **AI 가 한 문단으로**
 * 재구성하려면 에디터가 카드 id 를 알아야 해서 형식을 바꿨다(2026-07-29 지시).
 */
export interface CardDragPayload {
  ids: string[]
  /** 사람이 읽는 문장 — 1장짜리 드롭은 지금도 이것을 그대로 넣는다(LLM 호출 없음). */
  text: string
}

export function MatchAside({
  byProject = false,
  selectable = false,
  hint,
}: {
  /** 카드를 프로젝트별로 묶어 보여 준다(이력서 화면). */
  byProject?: boolean
  /** 체크박스로 여러 장을 골라 한 번에 끌 수 있게 한다(자소서 화면). */
  selectable?: boolean
  /** 헤더 아래 안내 문구. 화면마다 카드를 쓰는 방법이 달라 밖에서 넣는다. */
  hint?: ReactNode
} = {}) {
  const { data: cards, isLoading } = useCards()
  const approved = (cards ?? []).filter((c) => c.status === 'approved')
  const [openId, setOpenId] = useState<string | null>(null)
  // 추천 근거 경험(EF5) — 자소서 화면이 계산한 것을 승인 경험카드 **위**에 얹는다(2026-07-29 지시).
  const { reco } = useReco()
  /** 체크한 카드. 체크된 카드를 끌면 체크된 전부가 함께 간다. */
  const [picked, setPicked] = useState<string[]>([])
  const togglePick = (id: string) =>
    setPicked((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]))

  /** 추천에 올라온 카드는 아래 목록에서 뺀다 — 같은 카드가 두 번 보이면 어느 쪽을 끌지 헷갈린다. */
  const recoIds = new Set(selectable ? reco.matches.map((m) => m.card_id) : [])
  const shown = approved.filter((c) => !recoIds.has(c.id))
  /** 카드 id → 카드. 추천 목록은 요약만 갖고 있어서, 끌 때 쓸 STAR 서술은 여기서 찾는다. */
  const byId = new Map(approved.map((c) => [c.id, c]))

  /**
   * 드래그 payload 를 만든다. 여러 장이 체크돼 있고 끄는 카드가 거기 포함되면 체크된 전부가 간다.
   * (에디터는 2장 이상이면 EF6 로 한 문단으로 합친다.)
   */
  const dragPayload = (ids: string[], fallback?: string): CardDragPayload => ({
    ids,
    text:
      ids
        .map((id) => {
          const c = byId.get(id)
          return c ? cardToText(c) : ''
        })
        .filter(Boolean)
        .join('\n\n') ||
      fallback ||
      '',
  })

  /** 프로젝트 → 카드. 카드 순서는 원래 목록 순서를 유지하고, 그룹은 먼저 나온 순서대로. */
  const groups = useMemo(() => {
    const m = new Map<string, Card[]>()
    for (const c of shown) {
      const p = projectOf(c)
      const list = m.get(p)
      if (list) list.push(c)
      else m.set(p, [c])
    }
    return [...m.entries()].map(([project, list]) => ({ project, cards: list }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cards, reco.matches])

  return (
    <ChatAside>
      {/* ── 추천 근거 경험 (EF5) ──
          자소서 화면이 계산한 결과를 승인 경험카드 위에 얹는다. 여기 체크는 **AI 초안의 근거**이고,
          아래 승인 카드의 체크는 **함께 끌 카드**다 — 쓰임이 달라 문구로 구분해 둔다. */}
      {selectable && (
        <div className="px-[18px] pt-[18px] pb-4 border-b border-[#f0eee6]">
          <div className="flex items-center gap-[7px]">
            <span className="w-[28px] h-[28px] rounded-[9px] bg-[#eef1e9] grid place-items-center text-brand">
              <Icon name="target" />
            </span>
            <span className="flex-1 text-[15px] font-bold text-heading">추천 근거 경험</span>
            <span className="text-[11.5px] text-[#8a877d]">
              선택 <b className="text-brand">{reco.picked.length}</b> / {reco.matches.length}
            </span>
          </div>

          {/* 추천이 정말 "이 문항"을 따라가는지 보이게 기준을 밝힌다 —
              EF5 는 공고 요구용어에 문항 키워드를 더해 매칭한다. */}
          <p className="mt-[10px] mb-3 text-[11.5px] text-[#8a877d] leading-[1.55]">
            체크한 카드만 <b>AI 초안 생성</b>의 근거로 쓰입니다. 카드를 <b>에디터로 끌어다 놓으면</b>{' '}
            AI 가 공고·문항에 맞춰 문단으로 고쳐 넣고, 체크된 카드를 끌면 체크된 전부를 한 문단으로
            합칩니다.
            <br />
            {reco.questionLabel ? (
              <>
                기준 문항: <b>{reco.questionLabel}</b>
                {reco.terms.length > 0 && <> · 키워드 {reco.terms.join(', ')}</>}
              </>
            ) : (
              '문항을 선택하면 그 문항에 맞춰 다시 추천합니다.'
            )}
          </p>

          {reco.loading ? (
            <p className="m-0 text-xs text-[#8a877d]">매칭 계산 중...</p>
          ) : reco.matches.length ? (
            <div className="flex flex-col gap-[9px]">
              {reco.matches.map((m) => {
                const on = reco.picked.includes(m.card_id)
                return (
                  <div
                    key={m.card_id}
                    draggable
                    onDragStart={(e) => {
                      // 체크된 카드를 끌면 체크된 전부가, 아니면 이 카드 하나만 간다(아래 승인 목록과 같은 규칙).
                      const ids = on && reco.picked.length > 0 ? reco.picked : [m.card_id]
                      const payload = dragPayload(ids, [m.title, m.summary].filter(Boolean).join(' '))
                      e.dataTransfer.setData(CARD_DRAG_TYPE, JSON.stringify(payload))
                      e.dataTransfer.setData('text/plain', payload.text)
                      e.dataTransfer.effectAllowed = 'copy'
                    }}
                    onClick={() => reco.onTogglePick?.(m.card_id)}
                    className={cn(
                      'flex flex-col gap-[6px] p-3 rounded-[11px] cursor-grab active:cursor-grabbing bg-white border-[1.5px]',
                      on ? 'border-brand' : 'border-card hover:border-[#d7e0cd]',
                    )}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        onClick={(e) => {
                          e.stopPropagation()
                          reco.onTogglePick?.(m.card_id)
                        }}
                        title="AI 초안의 근거로 선택"
                        className={cn(
                          'w-[16px] h-[16px] rounded-[4px] grid place-items-center text-[10px] font-bold',
                          on ? 'bg-brand text-white' : 'bg-[#eeece4] text-transparent',
                        )}
                      >
                        ✓
                      </span>
                      <span className="text-[10.5px] font-bold text-[#5a7a5f]">
                        일치도 {Math.round(m.score * 100)}%
                      </span>
                    </div>
                    <div className="text-[12.5px] font-bold text-heading leading-[1.35] break-words">
                      {m.title}
                    </div>
                    {m.period && <div className="text-[10px] text-[#a8a599]">{m.period}</div>}
                    {/* 문항 키워드로 덮은 용어는 굵게 — 공고 요구만 덮은 카드와 구분된다. */}
                    <div className="text-[10px] text-[#5a7a5f] border-t border-[#f0eee6] pt-[6px] leading-[1.4]">
                      덮은 요구:{' '}
                      {m.matched_terms.map((t, i) => (
                        <span key={t}>
                          {i > 0 && ', '}
                          {reco.terms.includes(t) ? <b>{t}</b> : t}
                        </span>
                      ))}
                    </div>
                  </div>
                )
              })}
            </div>
          ) : (
            <p className="m-0 text-xs text-[#8a877d] leading-[1.7]">
              {reco.message ?? '매칭된 근거 카드가 없습니다. 매칭 실행을 눌러 계산하세요.'}
            </p>
          )}
        </div>
      )}

      <div className="px-[18px] pt-[18px] pb-3 border-b border-[#f0eee6] sticky top-0 bg-white z-[2]">
        <div className="flex items-center gap-[7px]">
          <span className="w-[28px] h-[28px] rounded-[9px] bg-[#eef1e9] grid place-items-center text-brand">
            <Icon name="layers" />
          </span>
          <span className="flex-1 text-[15px] font-bold text-heading">승인 경험카드</span>
          <span className="text-[11.5px] text-[#8a877d]">
            {shown.length}장{recoIds.size > 0 && ` (추천 ${recoIds.size}장 제외)`}
          </span>
        </div>
        <p className="mt-[10px] mb-0 text-[11.5px] text-[#8a877d] leading-[1.55]">
          {hint ?? (
            <>
              카드를 <b>에디터로 끌어다 놓으면</b> 그 경험의 서술이 초안에 삽입됩니다.
              {selectable && (
                <>
                  {' '}
                  AI 가 공고·문항에 맞춰 고쳐 쓰며, <b>여러 장을 체크해 끌면</b> 한 문단으로 합칩니다.
                </>
              )}
            </>
          )}
        </p>
        {selectable && picked.length > 0 && (
          <div className="mt-2 flex items-center gap-2">
            <span className="text-[11px] font-bold text-brand">{picked.length}장 선택됨</span>
            <button
              onClick={() => setPicked([])}
              className="h-6 px-2 border border-[#e0dccf] rounded-[6px] bg-white text-[10.5px] text-[#5a5647] cursor-pointer hover:bg-[#f3f1ea]"
            >
              선택 해제
            </button>
          </div>
        )}
      </div>

      <div className="px-[18px] py-4 flex flex-col gap-[10px]">
        {isLoading ? (
          <p className="m-0 text-xs text-[#8a877d]">불러오는 중...</p>
        ) : shown.length === 0 ? (
          <p className="m-0 text-xs text-[#8a877d] leading-[1.7]">
            {approved.length === 0 ? (
              <>
                승인된 카드가 없습니다. <b>AI 경험카드 관리</b>에서 후보를 검토하고 승인해 주세요.
              </>
            ) : (
              <>승인된 카드가 모두 위 추천에 올라와 있습니다.</>
            )}
          </p>
        ) : (
          // `shown` = 추천에 올라온 카드를 뺀 목록. `approved` 를 그대로 쓰면 추천 카드가 여기 또 나온다.
          (byProject ? groups : [{ project: '', cards: shown }]).flatMap((g) => [
            // 프로젝트 구분선 — 묶어 보여 줄 때만.
            ...(g.project
              ? [
                  <div key={`h:${g.project}`} className="flex items-center gap-[7px] pt-1">
                    <span className="text-[11.5px] font-bold text-[#5a5647] break-words">
                      {g.project}
                    </span>
                    <span className="text-[10.5px] text-[#a8a599] flex-none">
                      {g.cards.length}장
                    </span>
                    <span className="flex-1 h-px bg-[#f0eee6]" />
                  </div>,
                ]
              : []),
            ...g.cards.map((c) => {
            const open = openId === c.id
            const sel = picked.includes(c.id)
            const result = c.result_metric || c.result_narrative
            return (
              <div
                key={c.id}
                draggable
                onDragStart={(e) => {
                  // 체크된 카드를 끌면 체크된 전부가, 아니면 이 카드 하나만 간다.
                  const ids =
                    sel && picked.length > 0 ? shown.filter((x) => picked.includes(x.id)).map((x) => x.id) : [c.id]
                  const payload = dragPayload(ids)
                  e.dataTransfer.setData(CARD_DRAG_TYPE, JSON.stringify(payload))
                  // 예전에는 문장만 실었다 — 여러 장을 AI 로 합치려면 id 가 필요해 형식을 바꿨다(2026-07-29).
                  // e.dataTransfer.setData(CARD_DRAG_TYPE, text)
                  // 에디터 밖으로 떨어뜨려도 의미가 통하게 평문도 같이 싣는다.
                  e.dataTransfer.setData('text/plain', payload.text)
                  e.dataTransfer.effectAllowed = 'copy'
                }}
                onClick={() => setOpenId(open ? null : c.id)}
                className={cn(
                  'rounded-[11px] border-[1.5px] bg-white p-3 cursor-grab active:cursor-grabbing',
                  open || sel ? 'border-brand' : 'border-card hover:border-[#d7e0cd]',
                )}
              >
                <div className="flex items-start gap-[6px]">
                  {selectable ? (
                    <span
                      onClick={(e) => {
                        e.stopPropagation()
                        togglePick(c.id)
                      }}
                      title="초안에 함께 넣을 카드로 선택"
                      className={cn(
                        'mt-[2px] w-[16px] h-[16px] flex-none rounded-[4px] grid place-items-center text-[10px] font-bold cursor-pointer',
                        sel ? 'bg-brand text-white' : 'bg-[#eeece4] text-transparent',
                      )}
                    >
                      ✓
                    </span>
                  ) : (
                    <span className="mt-[2px] text-[#c4c1b5] flex flex-none">
                      <Icon name="grip" />
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="text-[12.5px] font-bold text-heading leading-[1.4] break-words">
                      {c.title}
                    </div>
                    {c.period && (
                      <div className="text-[10.5px] text-[#a8a599] mt-[3px]">{c.period}</div>
                    )}
                  </div>
                </div>

                {result && (
                  <div className="mt-2 text-[10.5px] text-[#5a7a5f] leading-[1.45] line-clamp-2">
                    {result}
                  </div>
                )}

                {(c.skill_tags.length > 0 || c.competency_tags.length > 0) && (
                  <div className="mt-2 flex flex-wrap gap-[4px]">
                    {[...c.skill_tags, ...c.competency_tags].slice(0, 4).map((t) => (
                      <span
                        key={t}
                        className="text-[9.5px] font-semibold text-muted bg-[#f3f1ea] px-[6px] py-[2px] rounded-[5px]"
                      >
                        {t}
                      </span>
                    ))}
                  </div>
                )}

                {open && (
                  <div className="mt-[10px] pt-[10px] border-t border-[#f0eee6] flex flex-col gap-[6px]">
                    {([
                      ['S', c.star_s],
                      ['T', c.star_t],
                      ['A', c.star_a],
                      ['R', result],
                    ] as const).map(([k, v]) =>
                      v ? (
                        <div key={k} className="flex gap-[7px]">
                          <span className="w-[14px] flex-none text-[10px] font-bold text-brand">
                            {k}
                          </span>
                          <span className="text-[11px] text-[#4a483f] leading-[1.55]">{v}</span>
                        </div>
                      ) : null,
                    )}
                  </div>
                )}
              </div>
            )
            }),
          ])
        )}
      </div>
    </ChatAside>
  )
}
