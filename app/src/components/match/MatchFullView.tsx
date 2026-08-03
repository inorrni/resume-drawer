import { useMemo, useState } from 'react'
import { Icon } from '@/lib/icons'
import { Section } from '@/components/ui/Section'
import { cn } from '@/lib/cn'
import { useCards } from '@/hooks/useCards'
import { exportDocx, exportPdf, exportText } from '@/lib/resumeExport'
import type { QuestionArtifact } from '@/api/applications'

// 매칭/자소서 → **전체 보기** 탭 (2026-08-02 신설).
//
// 왜 필요한가: 자소서는 문항별로 쓰지만 **제출은 전체**다. 그런데 지금까지는
// 분량 초과·AI 초안 잔존을 문항을 하나씩 눌러야만 확인할 수 있었다.
// 이 화면은 저장된 문항을 한 번에 모아 보여 주고, 그대로 내보낸다.
//
// 원칙(다른 화면과 같다)
//  · **미작성 문항도 숨기지 않는다** — 무엇이 빠졌는지가 이 화면의 목적이다.
//  · **`[C#]` 인용은 제출 원고가 아니다** — 화면에서는 칩으로 보여 주고, 복사·내보내기에서는 뺀다
//    (분량 계산도 같은 규칙이다 — `MatchView.draftChars`).
//  · **AI 초안이 남아 있으면 상단에서 경고한다** — US8(누가 쓴 글인지 정직하게 표시)의 마무리.

const DEFAULT_MAX = 800

/** 제출 원고 기준 본문 — 인용 표기를 뺀다. 분량 계산·복사·내보내기가 모두 이 값을 쓴다. */
const stripCitations = (s: string) =>
  s
    .replace(/\[C\d+\]/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()

/** 본문을 화면에 그릴 때 쓰는 조각 — 인용 마커를 칩으로 띄우기 위해 잘라 둔다. */
function splitByCitation(s: string): { text: string; marker?: string }[] {
  const out: { text: string; marker?: string }[] = []
  let last = 0
  for (const m of s.matchAll(/\[C(\d+)\]/g)) {
    const at = m.index ?? 0
    if (at > last) out.push({ text: s.slice(last, at) })
    out.push({ text: '', marker: `C${m[1]}` })
    last = at + m[0].length
  }
  if (last < s.length) out.push({ text: s.slice(last) })
  return out
}

export function MatchFullView({
  questions,
  jobLabel,
  onEdit,
}: {
  questions: QuestionArtifact[]
  /** 상단에 표시할 지원 공고(기관 · 직무). 없으면 생략. */
  jobLabel: string | null
  /** "편집" 을 누르면 문항별 작성 탭으로 돌아가 그 문항을 연다. */
  onEdit: (questionId: string) => void
}) {
  const { data: cards } = useCards()
  const cardTitle = useMemo(
    () => new Map((cards ?? []).map((c) => [c.id, c.title])),
    [cards],
  )
  const [copied, setCopied] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const rows = questions.map((q) => {
    const body = stripCitations(q.content_md ?? '')
    return {
      q,
      body,
      chars: body.length,
      max: q.max_chars ?? DEFAULT_MAX,
      written: body.length > 0,
    }
  })

  const written = rows.filter((r) => r.written)
  const totalChars = written.reduce((s, r) => s + r.chars, 0)
  const overs = written.filter((r) => r.chars > r.max)
  const aiLeft = written.filter((r) => r.q.ai_generated)

  /** 내보내기·전체 복사용 마크다운. 미작성 문항은 넣지 않는다(제출본에 빈 항목을 넣을 수 없다). */
  const markdown = useMemo(
    () =>
      rows
        .filter((r) => r.written)
        .map((r) => `## ${r.q.question_no}. ${r.q.question_text ?? ''}\n\n${r.body}`)
        .join('\n\n')
        .trim(),
    // rows 는 매 렌더 새로 만들어진다 — 실제 입력은 questions 다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [questions],
  )

  const fileName = `자소서_${(jobLabel ?? '전체').replace(/[\\/:*?"<>|]/g, '')}`.slice(0, 60)

  const copy = async (text: string, key: string) => {
    if (!text) return
    try {
      await navigator.clipboard.writeText(text)
      setCopied(key)
      setTimeout(() => setCopied((k) => (k === key ? null : k)), 1500)
    } catch {
      setErr('복사에 실패했어요. 브라우저가 클립보드를 막고 있을 수 있습니다.')
    }
  }

  /** 내보내기는 이력서 화면과 **같은 모듈**을 쓴다(`resumeExport.ts`) — 형식을 두 벌 만들지 않는다. */
  const doExport = async (kind: 'pdf' | 'docx' | 'txt') => {
    if (!markdown) return
    setErr(null)
    setBusy(true)
    try {
      if (kind === 'pdf') exportPdf(markdown, fileName)
      else if (kind === 'txt') exportText(markdown, fileName)
      // docx 는 zip 조립이라 비동기다 — 실패를 삼키면 "눌러도 아무 일이 없다"가 된다.
      else await exportDocx(markdown, fileName)
    } catch (e) {
      setErr(e instanceof Error ? e.message : '내보내기에 실패했어요.')
    } finally {
      setBusy(false)
    }
  }

  if (questions.length === 0)
    return (
      <Section className="p-8 text-center text-[13px] text-[#8a877d]">
        문항이 없습니다. <b>문항별 작성</b> 탭에서 문항을 추가하고 초안을 작성해 보세요.
      </Section>
    )

  return (
    <div className="flex flex-col gap-4">
      {/* ── 요약 + 내보내기 ── */}
      <Section className="p-5">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div className="min-w-0">
            {jobLabel && (
              <div className="text-[12px] text-[#8a877d] mb-[6px] break-words">{jobLabel}</div>
            )}
            <h2 className="m-0 text-[17px] font-bold text-heading">
              {written.length}문항 작성 · 총 {totalChars.toLocaleString()}자
              <span className="text-[13px] font-semibold text-[#8a877d]">
                {' '}
                / 전체 {rows.length}문항
              </span>
            </h2>
            <p className="mt-2 mb-0 text-[11.5px] text-[#8a877d] leading-[1.6]">
              글자 수는 <b>제출 기준</b>입니다 — 근거 인용 표기(<code>[C1]</code>)는 빼고 셉니다.
              복사·내보내기에도 인용은 들어가지 않습니다.
            </p>
          </div>

          <div className="flex items-center gap-[7px] flex-wrap">
            <button
              onClick={() => copy(markdown, 'all')}
              disabled={!markdown}
              className="flex items-center gap-[6px] h-[38px] px-[14px] border border-[#e0dccf] rounded-[10px] bg-white text-[12.5px] font-semibold text-[#4a483f] cursor-pointer hover:bg-[#f3f1ea] disabled:opacity-50"
            >
              <Icon name="copy" />
              {copied === 'all' ? '복사됨' : '전체 복사'}
            </button>
            <button
              onClick={() => doExport('pdf')}
              disabled={!markdown || busy}
              className="flex items-center gap-[6px] h-[38px] px-[14px] border border-[#e0dccf] rounded-[10px] bg-white text-[12.5px] font-semibold text-[#4a483f] cursor-pointer hover:bg-[#f3f1ea] disabled:opacity-50"
            >
              <Icon name="download" />
              PDF
            </button>
            <button
              onClick={() => doExport('docx')}
              disabled={!markdown || busy}
              className="flex items-center gap-[6px] h-[38px] px-[14px] border border-[#e0dccf] rounded-[10px] bg-white text-[12.5px] font-semibold text-[#4a483f] cursor-pointer hover:bg-[#f3f1ea] disabled:opacity-50"
            >
              <Icon name="download" />
              Word
            </button>
            <button
              onClick={() => doExport('txt')}
              disabled={!markdown || busy}
              className="flex items-center gap-[6px] h-[38px] px-[14px] border border-[#e0dccf] rounded-[10px] bg-white text-[12.5px] font-semibold text-[#4a483f] cursor-pointer hover:bg-[#f3f1ea] disabled:opacity-50"
            >
              <Icon name="download" />
              텍스트
            </button>
          </div>
        </div>

        {/* 제출 전에 걸리는 것들 — 숨기지 않고 상단에 모아 둔다. */}
        {(aiLeft.length > 0 || overs.length > 0 || written.length < rows.length) && (
          <div className="mt-4 flex flex-col gap-[6px]">
            {aiLeft.length > 0 && (
              <div className="px-3 py-2 rounded-[9px] bg-[#faf6ea] border border-[#ece2c8] text-[11.5px] text-[#8a6d2c] leading-[1.55]">
                <b>AI 초안 {aiLeft.length}개</b>가 그대로 남아 있습니다 (
                {aiLeft.map((r) => `${r.q.question_no}번`).join(', ')}). 직접 검토하고 고쳐 저장하면{' '}
                <b>본인 확정본</b>으로 바뀝니다.
              </div>
            )}
            {overs.length > 0 && (
              <div className="px-3 py-2 rounded-[9px] bg-[#fdf0ec] border border-[#f0d5cc] text-[11.5px] text-[#a4442c] leading-[1.55]">
                <b>분량 초과 {overs.length}개</b> —{' '}
                {overs.map((r) => `${r.q.question_no}번 ${r.chars}/${r.max}자`).join(' · ')}. 접수가
                거부될 수 있으니 제출 전에 줄여 주세요.
              </div>
            )}
            {written.length < rows.length && (
              <div className="px-3 py-2 rounded-[9px] bg-[#f3f1ea] text-[11.5px] text-[#7c7a70] leading-[1.55]">
                미작성 {rows.length - written.length}개 —{' '}
                {rows
                  .filter((r) => !r.written)
                  .map((r) => `${r.q.question_no}번`)
                  .join(', ')}
                . 내보내기에는 포함되지 않습니다.
              </div>
            )}
          </div>
        )}

        {err && (
          <div className="mt-3 px-3 py-2 rounded-[9px] bg-[#fdf0ec] border border-[#f0d5cc] text-[12px] text-[#a4442c]">
            {err}
          </div>
        )}
      </Section>

      {/* ── 문항별 본문 ── */}
      {rows.map((r) => {
        const cited = (r.q.cited_card_ids ?? []).filter((id) => cardTitle.has(id))
        return (
          <Section key={r.q.id} className="p-5">
            <div className="flex items-start justify-between gap-3 flex-wrap">
              <h3 className="m-0 flex-1 min-w-0 text-[14.5px] font-bold text-heading leading-[1.5] break-words">
                {r.q.question_no}. {r.q.question_text ?? '(문항 없음)'}
              </h3>
              <div className="flex items-center gap-[7px] flex-none">
                <span
                  className="text-[11px] font-bold px-[9px] py-[3px] rounded-[6px]"
                  style={
                    !r.written
                      ? { background: '#f3f1ea', color: '#8a877d' }
                      : r.q.ai_generated
                        ? { background: '#faf1d8', color: '#a07d2c' }
                        : { background: '#e6efe1', color: '#3a5a40' }
                  }
                >
                  {!r.written ? '미작성' : r.q.ai_generated ? 'AI 초안' : '본인 확정'}
                </span>
                <span
                  className={cn(
                    'text-[11.5px] font-semibold',
                    r.chars > r.max ? 'text-[#a4442c]' : 'text-[#8a877d]',
                  )}
                >
                  {r.chars} / {r.max}자
                </span>
              </div>
            </div>

            {r.written ? (
              <>
                <div className="mt-3 p-4 rounded-[11px] bg-[#faf9f4] border border-[#f0eee6] text-[13px] text-[#3a3830] leading-[1.9] whitespace-pre-wrap break-words">
                  {splitByCitation(r.q.content_md ?? '').map((part, i) =>
                    part.marker ? (
                      <span
                        key={i}
                        title="근거 카드 인용 — 제출 원고에는 들어가지 않습니다"
                        className="mx-[2px] align-middle text-[10px] font-bold text-brand bg-[#eef2e8] border border-[#d7e0cd] px-[5px] py-[1px] rounded-[8px]"
                      >
                        {part.marker}
                      </span>
                    ) : (
                      <span key={i}>{part.text}</span>
                    ),
                  )}
                </div>

                {cited.length > 0 && (
                  <div className="mt-3 flex flex-wrap items-center gap-[6px]">
                    <span className="text-[11px] font-bold text-heading">근거 경험</span>
                    {cited.map((id) => (
                      <span
                        key={id}
                        className="text-[10.5px] font-semibold text-[#5a7a5f] bg-[#f3f1ea] px-[7px] py-[3px] rounded-[10px]"
                      >
                        {cardTitle.get(id)}
                      </span>
                    ))}
                  </div>
                )}

                <div className="mt-3 flex items-center gap-[7px]">
                  <button
                    onClick={() => onEdit(r.q.id)}
                    className="flex items-center gap-[5px] h-[32px] px-3 border border-[#e0dccf] rounded-[8px] bg-white text-[11.5px] font-semibold text-[#5a5647] cursor-pointer hover:bg-[#f3f1ea]"
                  >
                    <Icon name="pen" />
                    편집
                  </button>
                  <button
                    onClick={() => copy(r.body, r.q.id)}
                    className="flex items-center gap-[5px] h-[32px] px-3 border border-[#e0dccf] rounded-[8px] bg-white text-[11.5px] font-semibold text-[#5a5647] cursor-pointer hover:bg-[#f3f1ea]"
                  >
                    <Icon name="copy" />
                    {copied === r.q.id ? '복사됨' : '이 문항 복사'}
                  </button>
                </div>
              </>
            ) : (
              <div className="mt-3 flex items-center gap-[10px]">
                <span className="text-[12px] text-[#8a877d]">아직 작성하지 않은 문항입니다.</span>
                <button
                  onClick={() => onEdit(r.q.id)}
                  className="flex items-center gap-[5px] h-[32px] px-3 border border-[#e0dccf] rounded-[8px] bg-white text-[11.5px] font-semibold text-[#5a5647] cursor-pointer hover:bg-[#f3f1ea]"
                >
                  <Icon name="pen" />
                  작성하기
                </button>
              </div>
            )}
          </Section>
        )
      })}
    </div>
  )
}
