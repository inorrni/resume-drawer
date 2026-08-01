import { useEffect, useRef, useState } from 'react'
import { Icon } from '@/lib/icons'
import { Section } from '@/components/ui/Section'
import { useUpsertJob } from '@/hooks/useJobs'
import { friendlyError } from '@/lib/friendlyError'
import {
  extractJobFields,
  externalIdFromUrl,
  parseCapture,
  resizeToDataUrl,
  type CaptureFields,
} from '@/api/jobCapture'

// 캡처로 공고 추가 — 사람인 등 민간 공고를 목록에 넣는 경로.
//
// 왜 캡처인가(실측 2026-07-28~29): 웹클리퍼 md 의 `## 상세요강` 은 iframe 이라 본문이 비고,
// 그 안의 「모집 분야 및 자격요건」은 기업이 올린 **이미지**다. 요구용어(Java Spring Boot·React …)를
// 얻을 길이 캡처밖에 없다. ALIO 공공기관 공고는 공식 API(EF3)로 들어오므로 여기 대상이 아니다.
//
// 흐름: URL 입력 → 캡처 붙여넣기/선택 → 장별 Document Parse → 합본 1회 LLM 추출 →
//       **사람이 프리필 폼에서 확인·수정** → rd_jobs upsert.
// 확인 단계를 두는 이유는 환각 차단이다 — AI 추출이 확인 없이 공식 정보로 들어가지 않게 한다.
// 캡처 원본은 저장하지 않는다(2026-07-29 결정). 대신 파싱 텍스트를 detail.parsed_text 로 남겨
// "이 요구용어가 어디서 나왔나"를 상세 화면에서 대조할 수 있게 한다.

const inputCls =
  'h-9 border border-[#e0dccf] rounded-lg bg-white px-3 text-[13px] text-ink outline-none focus:border-brand'
const labelCls = 'text-[11px] font-bold text-[#a8a599] mb-[3px]'

type ShotStatus = 'ready' | 'parsing' | 'done' | 'error'
interface Shot {
  id: number
  name: string
  dataUrl: string
  status: ShotStatus
  text?: string
  chars?: number
  error?: string
}

/** 직무명의 괄호는 팀 구분(팀장·팀원)이라 직무가 아니다 — `lib/jobRoles.ts` 의 ALIO 규칙은
 *  괄호 안을 직무로 보므로("보훈특별(ICT-전산)") 그대로 쓰면 직무가 "팀원"이 된다. */
const stripParen = (s: string): string => s.replace(/[(（][^)）]*[)）]/g, '').trim() || s.trim()

const uniq = (xs: string[]): string[] => [...new Set(xs.map((x) => x.trim()).filter(Boolean))]

/** 선택한 직무 + 공통에서 매칭 용어를 모은다. 문장(qualifications)은 넣지 않는다. */
function termsOf(fields: CaptureFields, roleIdx: number): string[] {
  const role = fields.roles[roleIdx]
  return uniq([...(role?.skills ?? []), ...fields.common.skills])
}

export function JobCaptureAdd({ onClose }: { onClose: () => void }) {
  const upsert = useUpsertJob()
  const fileRef = useRef<HTMLInputElement>(null)
  const seq = useRef(0)

  const [originUrl, setOriginUrl] = useState('')
  const [shots, setShots] = useState<Shot[]>([])
  const [busy, setBusy] = useState<string | null>(null)
  const [readError, setReadError] = useState<string | null>(null)
  /** 문서 파싱 응답에서 content 를 뺀 메타. 과금·페이지 필드 이름을 확인하지 못했으므로
   *  추정해 이름을 박지 않고 **응답을 그대로** 보여준다(첫 성공 1건). */
  const [parseMeta, setParseMeta] = useState<string | null>(null)

  const [fields, setFields] = useState<CaptureFields | null>(null)
  const [parsedText, setParsedText] = useState('')
  const [model, setModel] = useState('')
  const [roleIdx, setRoleIdx] = useState(0)
  const [showText, setShowText] = useState(false)

  const [form, setForm] = useState({ title: '', company: '', location: '', deadline: '' })
  const [skillsText, setSkillsText] = useState('')

  const saveError = friendlyError(upsert.error)

  const addBlobs = async (blobs: { blob: Blob; name: string }[]) => {
    const added: Shot[] = []
    for (const { blob, name } of blobs) {
      try {
        added.push({
          id: ++seq.current,
          name,
          dataUrl: await resizeToDataUrl(blob),
          status: 'ready',
        })
      } catch (e) {
        added.push({
          id: ++seq.current,
          name,
          dataUrl: '',
          status: 'error',
          error: e instanceof Error ? e.message : '이미지를 읽지 못했습니다.',
        })
      }
    }
    setShots((prev) => [...prev, ...added])
  }

  // 붙여넣기는 문서 전체에서 받는다 — 패널 안 특정 칸에 포커스를 맞춰야 한다면
  // "왜 안 붙여지지" 하는 상황이 생긴다. 텍스트 붙여넣기(URL 등)는 이미지가 아니라 무시된다.
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const items = [...(e.clipboardData?.items ?? [])].filter((i) => i.type.startsWith('image/'))
      if (!items.length) return
      e.preventDefault()
      const blobs = items
        .map((i, n) => {
          const blob = i.getAsFile()
          return blob ? { blob, name: blob.name || `붙여넣은 캡처 ${n + 1}` } : null
        })
        .filter((x): x is { blob: File; name: string } => !!x)
      void addBlobs(blobs)
    }
    document.addEventListener('paste', onPaste)
    return () => document.removeEventListener('paste', onPaste)
  }, [])

  /** 장별로 Document Parse → 합본으로 필드 추출. 한 장이 실패해도 나머지로 진행한다. */
  const readShots = async () => {
    const targets = shots.filter((s) => s.dataUrl && s.status !== 'done')
    if (!targets.length && !shots.some((s) => s.status === 'done')) return
    setReadError(null)

    // 읽어낸 텍스트는 **지역 맵**에 모은다 — setShots 는 비동기라 직후에 state 로 읽으면
    // 아직 갱신되지 않은 값이 나온다(빈 합본으로 추출을 호출하는 버그가 된다).
    const textById = new Map<number, string>(
      shots.filter((s) => s.text).map((s) => [s.id, s.text as string]),
    )

    for (const [i, s] of targets.entries()) {
      setBusy(`캡처 읽는 중 ${i + 1}/${targets.length}`)
      setShots((prev) => prev.map((x) => (x.id === s.id ? { ...x, status: 'parsing' } : x)))
      try {
        const r = await parseCapture(s.dataUrl, s.name)
        textById.set(s.id, r.text)
        if (!parseMeta && r.meta && Object.keys(r.meta).length)
          setParseMeta(JSON.stringify(r.meta).slice(0, 400))
        setShots((prev) =>
          prev.map((x) =>
            x.id === s.id ? { ...x, status: 'done', text: r.text, chars: r.chars, error: undefined } : x,
          ),
        )
      } catch (e) {
        textById.delete(s.id)
        setShots((prev) =>
          prev.map((x) =>
            x.id === s.id
              ? { ...x, status: 'error', error: e instanceof Error ? e.message : '읽기 실패' }
              : x,
          ),
        )
      }
    }

    // 캡처를 넣은 순서대로 잇는다(공고 화면의 위→아래 순서를 유지해야 LLM 이 맥락을 잡는다).
    const joined = shots
      .map((s) => textById.get(s.id))
      .filter((t): t is string => !!t)
      .join('\n\n')

    if (joined.length < 100) {
      setBusy(null)
      setReadError('캡처에서 읽어낸 텍스트가 너무 짧습니다. 공고 본문이 담긴 캡처를 넣어주세요.')
      return
    }

    setBusy('공고 정보 추출 중')
    try {
      const r = await extractJobFields(joined, originUrl)
      setFields(r.fields)
      setParsedText(joined)
      setModel(r.model)
      setRoleIdx(0)
      setForm({
        title: r.fields.title,
        company: r.fields.company,
        location: r.fields.location_text,
        deadline: r.fields.deadline ?? '',
      })
      setSkillsText(termsOf(r.fields, 0).join(', '))
    } catch (e) {
      setReadError(e instanceof Error ? e.message : '공고 정보를 뽑지 못했어요.')
    } finally {
      setBusy(null)
    }
  }

  /** 직무를 바꾸면 요구용어를 그 직무 기준으로 다시 채운다(직접 고친 내용은 덮어쓴다). */
  const pickRole = (i: number) => {
    setRoleIdx(i)
    if (fields) setSkillsText(termsOf(fields, i).join(', '))
  }

  const save = () => {
    if (!fields || !form.title.trim() || !originUrl.trim()) return
    const role = fields.roles[roleIdx] ?? null
    const skills = uniq(skillsText.split(','))
    // 선택한 직무를 맨 앞에 둔다 — 목록 '직무' 열이 job_titles[0] 을 쓴다.
    const titles = uniq(
      [role?.name ?? '', ...fields.roles.map((r) => r.name)].map(stripParen),
    )
    upsert.mutate(
      {
        source: 'capture',
        external_id: externalIdFromUrl(originUrl),
        title: form.title.trim(),
        company: form.company.trim() || null,
        location_text: form.location.trim() || null,
        origin_url: originUrl.trim(),
        deadline: form.deadline.trim() || null,
        requirements: {
          skills,
          // 직무명 자체도 용어로 쓴다(괄호=팀 구분은 뗀다). 문장형 우대사항은
          // 매칭 용어에서 제외되는 기존 규칙(match_engine.sql)에 그대로 맡긴다.
          keywords: role ? [stripParen(role.name)] : [],
          preferred: uniq([...(role?.preferred ?? []), ...fields.common.preferred]),
        },
        job_titles: titles,
        detail: {
          kind: 'capture',
          selected_role: role?.name ?? null,
          // 고르지 않은 직무도 남긴다 — 나중에 지원 직무를 바꿀 수 있게.
          roles: fields.roles,
          common: fields.common,
          process: fields.process,
          employment_type: fields.employment_type,
          education: fields.education,
          career: fields.career,
          salary: fields.salary,
          parsed_text: parsedText,
          pages: shots.filter((s) => s.status === 'done').length,
          model,
          generated_at: new Date().toISOString(),
        },
      },
      { onSuccess: onClose },
    )
  }

  const doneCount = shots.filter((s) => s.status === 'done').length
  const pendingCount = shots.filter((s) => s.dataUrl && s.status !== 'done').length

  return (
    <Section className="mt-2 p-4 bg-[#faf9f4]">
      <div className="flex items-center gap-2 mb-3">
        <Icon name="scan" size={16} />
        <h3 className="m-0 text-[13.5px] font-bold text-heading">캡처로 공고 추가</h3>
        <div className="flex-1" />
        <button
          onClick={onClose}
          className="h-7 px-2 rounded-lg border border-[#e6e2d6] bg-white text-[12px] font-semibold text-[#5a5647] cursor-pointer hover:bg-[#f3f1ea]"
        >
          닫기
        </button>
      </div>

      {/* 1) 원문 URL — rd_jobs.origin_url 이 not null 이고, rec_idx 가 중복 방지 키가 된다 */}
      <div className="flex flex-col mb-3">
        <span className={labelCls}>원문 공고 URL (필수)</span>
        <input
          value={originUrl}
          onChange={(e) => setOriginUrl(e.target.value)}
          placeholder="https://www.saramin.co.kr/zf_user/jobs/relay/view?rec_idx=..."
          className={inputCls}
        />
        <span className="mt-[3px] text-[11px] text-[#a8a599]">
          같은 URL로 다시 올리면 공고가 새로 쌓이지 않고 갱신됩니다.
        </span>
      </div>

      {/* 2) 캡처 수집 */}
      <div className="flex flex-col mb-3">
        <span className={labelCls}>공고 화면 캡처</span>
        <div
          onClick={() => fileRef.current?.click()}
          className="border border-dashed border-[#d8d3c4] rounded-[10px] bg-white px-4 py-5 text-center cursor-pointer hover:border-brand"
        >
          <div className="text-[12.5px] font-semibold text-[#5a5647]">
            여기를 눌러 이미지를 고르거나, <span className="text-brand">Ctrl+V</span>로 캡처를
            붙여넣으세요
          </div>
          <div className="mt-[5px] text-[11.5px] text-[#a8a599] leading-[1.6]">
            모집분야·자격요건 표 / 접수기간(마감일) / 핵심정보가 담기게 캡처하세요. 사람인의
            <b> 우대사항은 팝오버를 펼친 뒤</b> 캡처해야 내용이 담깁니다.
          </div>
        </div>
        <input
          ref={fileRef}
          type="file"
          multiple
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const files = [...(e.target.files ?? [])]
            if (files.length) void addBlobs(files.map((f) => ({ blob: f, name: f.name })))
            e.target.value = ''
          }}
        />
      </div>

      {shots.length > 0 && (
        <div className="mb-3 flex flex-col gap-[6px]">
          {shots.map((s) => (
            <div
              key={s.id}
              className="flex items-center gap-2 h-8 px-3 rounded-lg bg-white border border-[#eee9dc] text-[12px]"
            >
              <Icon name="fileSm" size={13} />
              <span className="min-w-0 flex-1 truncate text-[#3a3830]">{s.name}</span>
              <span
                className={
                  s.status === 'error' ? 'text-[#b0553f] font-semibold' : 'text-[#a8a599]'
                }
              >
                {s.status === 'ready' && '대기'}
                {s.status === 'parsing' && '읽는 중...'}
                {s.status === 'done' && `${s.chars}자`}
                {s.status === 'error' && (s.error ?? '실패')}
              </span>
              {!busy && (
                <button
                  onClick={() => setShots((prev) => prev.filter((x) => x.id !== s.id))}
                  title="제외"
                  className="grid place-items-center w-5 h-5 rounded border-none bg-transparent text-[#a8a599] cursor-pointer hover:text-[#b0553f]"
                >
                  <Icon name="close" size={12} />
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      <div className="flex items-center gap-2 mb-1">
        <button
          onClick={() => void readShots()}
          disabled={!!busy || (pendingCount === 0 && doneCount === 0)}
          className="h-8 px-3 rounded-lg bg-brand text-white text-[12.5px] font-semibold cursor-pointer hover:bg-brand-dark disabled:opacity-60"
        >
          {busy ?? (pendingCount > 0 ? `캡처 읽기 (${pendingCount}장)` : '다시 추출')}
        </button>
        <span className="text-[11px] text-[#a8a599]">
          캡처 1장당 문서 파싱 1회 호출(장당 과금) + 정보 추출 1회
        </span>
      </div>

      {parseMeta && (
        <div className="mt-1 text-[10.5px] text-[#b8b5a8] break-all leading-[1.5]">
          문서 파싱 응답: {parseMeta}
        </div>
      )}

      {readError && (
        <div className="mt-2 px-3 py-2 rounded-lg border border-[#e6c4bc] bg-[#fbf0ec] text-[12px] text-[#b0553f]">
          {readError}
        </div>
      )}

      {/* 3) 프리필 확인 — 저장 전 사람이 고친다 */}
      {fields && (
        <div className="mt-4 pt-4 border-t border-[#eae5d6]">
          <div className="flex items-center gap-2 mb-3">
            <h4 className="m-0 text-[12.5px] font-bold text-heading">읽어낸 내용 확인</h4>
            <span className="px-[7px] py-[2px] rounded-[6px] bg-[#faf6ea] border border-[#ece2c8] text-[10.5px] font-bold text-[#8a6d2c]">
              AI 추출 · 원문 확인 필요
            </span>
          </div>

          {fields.roles.length > 0 && (
            <div className="mb-3">
              <span className={labelCls}>지원할 모집분야 (요구용어가 이 직무 기준으로 저장됩니다)</span>
              <div className="flex flex-wrap gap-[6px] mt-1">
                {fields.roles.map((r, i) => (
                  <button
                    key={`${r.name}-${i}`}
                    onClick={() => pickRole(i)}
                    className={`h-7 px-[10px] rounded-[8px] text-[12px] font-semibold cursor-pointer border ${
                      i === roleIdx
                        ? 'bg-brand text-white border-brand'
                        : 'bg-white text-[#5a5647] border-[#e0dccf] hover:bg-[#f3f1ea]'
                    }`}
                  >
                    {r.name || `분야 ${i + 1}`}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-[10px]">
            <div className="col-span-2 flex flex-col">
              <span className={labelCls}>공고/포지션 (필수)</span>
              <input
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                className={inputCls}
              />
            </div>
            <div className="flex flex-col">
              <span className={labelCls}>기업</span>
              <input
                value={form.company}
                onChange={(e) => setForm({ ...form, company: e.target.value })}
                className={inputCls}
              />
            </div>
            <div className="flex flex-col">
              <span className={labelCls}>위치</span>
              <input
                value={form.location}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
                className={inputCls}
              />
            </div>
            <div className="flex flex-col">
              <span className={labelCls}>마감일</span>
              <input
                type="date"
                value={form.deadline}
                onChange={(e) => setForm({ ...form, deadline: e.target.value })}
                className={inputCls}
              />
            </div>
            <div className="flex flex-col">
              <span className={labelCls}>고용형태 · 경력 · 학력</span>
              <div className="h-9 flex items-center px-3 rounded-lg bg-white border border-[#eee9dc] text-[12px] text-[#7c7a70] truncate">
                {[fields.employment_type, fields.career, fields.education]
                  .filter(Boolean)
                  .join(' · ') || '읽어낸 값 없음'}
              </div>
            </div>
            <div className="col-span-2 flex flex-col">
              <span className={labelCls}>
                요구용어 (매칭에 쓰입니다 · 쉼표로 구분)
              </span>
              <textarea
                value={skillsText}
                onChange={(e) => setSkillsText(e.target.value)}
                rows={2}
                className="border border-[#e0dccf] rounded-lg bg-white px-3 py-2 text-[13px] text-ink outline-none focus:border-brand resize-y"
              />
              <span className="mt-[3px] text-[11px] text-[#a8a599]">
                문장이 아니라 기술·자격증 이름만 남기세요. 문서 파싱이 줄 순서를 섞을 수 있어
                문장은 매칭에 쓰지 않습니다.
              </span>
            </div>
          </div>

          {/* 원문 대조 — 캡처 이미지를 보관하지 않으므로 파싱 텍스트가 유일한 근거다 */}
          <button
            onClick={() => setShowText((v) => !v)}
            className="mt-3 h-7 px-2 rounded-lg border border-[#e6e2d6] bg-white text-[11.5px] font-semibold text-[#5a5647] cursor-pointer hover:bg-[#f3f1ea]"
          >
            {showText ? '캡처에서 읽은 원문 접기' : `캡처에서 읽은 원문 보기 (${parsedText.length}자)`}
          </button>
          {showText && (
            <pre className="mt-2 mb-0 max-h-[280px] overflow-auto px-3 py-2 rounded-lg bg-white border border-[#eee9dc] text-[11.5px] leading-[1.6] text-[#4a483f] whitespace-pre-wrap break-words">
              {parsedText}
            </pre>
          )}

          {saveError && (
            <div className="mt-3 px-3 py-2 rounded-lg border border-[#e6c4bc] bg-[#fbf0ec] text-[12px] text-[#b0553f]">
              {saveError}
            </div>
          )}

          <div className="mt-3 flex gap-2 justify-end">
            <button
              onClick={onClose}
              className="h-8 px-3 rounded-lg border border-[#e6e2d6] bg-white text-[12.5px] font-semibold text-[#5a5647] cursor-pointer hover:bg-[#f3f1ea]"
            >
              취소
            </button>
            <button
              onClick={save}
              disabled={upsert.isPending || !form.title.trim() || !originUrl.trim()}
              className="h-8 px-3 rounded-lg bg-brand text-white text-[12.5px] font-semibold cursor-pointer hover:bg-brand-dark disabled:opacity-60"
            >
              {upsert.isPending ? '저장 중...' : '공고 목록에 추가'}
            </button>
          </div>
        </div>
      )}
    </Section>
  )
}
