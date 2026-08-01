import { useState } from 'react'
import { Icon } from '@/lib/icons'
import { Section } from '@/components/ui/Section'
import type { Job } from '@/types/domain'

// 캡처로 추가한 공고의 상세(rd_jobs.detail.kind === 'capture').
//
// JobDetail 은 ALIO `detail.do` 필드(recrutSeNm·aplyQlfcCn·files…)를 전제로 짜여 있어
// 캡처 공고에서는 전부 빈 값이 된다. 그래서 화면을 갈라 뒀다 — **JobDetail 은 건드리지 않았다.**
//
// 캡처 이미지는 보관하지 않는다(2026-07-29 결정). 그래서 "AI 가 뭘 보고 이렇게 썼나"를
// 확인할 유일한 근거가 `detail.parsed_text`(문서 파싱 텍스트)다 — 우측에 그대로 띄운다.
// 문서 파싱은 표 구조는 살리지만 **줄 조각 순서를 섞을 수 있다**(실측 2026-07-29) →
// 문장은 참고용이고, 확정 정보는 원문 공고 링크로 본다.

interface CaptureRoleView {
  name?: unknown
  duties?: unknown
  skills?: unknown
  qualifications?: unknown
  preferred?: unknown
}

const txt = (v: unknown): string | null =>
  typeof v === 'string' ? v.trim() || null : typeof v === 'number' ? String(v) : null

const list = (v: unknown): string[] =>
  Array.isArray(v) ? v.map((x) => txt(x)).filter((x): x is string => !!x) : []

function Field({ label, value }: { label: string; value: string | null }) {
  if (!value) return null
  return (
    <div className="min-w-0">
      <div className="text-[11px] font-bold text-[#a8a599] mb-[3px]">{label}</div>
      <div className="text-[12.5px] text-[#3a3830] leading-[1.55] break-words">{value}</div>
    </div>
  )
}

function Bullets({ label, items }: { label: string; items: string[] }) {
  if (!items.length) return null
  return (
    <div className="mb-3 last:mb-0">
      <div className="text-[12px] font-bold text-heading mb-[5px]">{label}</div>
      <ul className="m-0 pl-[18px] flex flex-col gap-[3px]">
        {items.map((t, i) => (
          <li key={i} className="text-[12.5px] text-[#4a483f] leading-[1.65] break-words">
            {t}
          </li>
        ))}
      </ul>
    </div>
  )
}

export function JobDetailCapture({ job, onBack }: { job: Job; onBack: () => void }) {
  const [showText, setShowText] = useState(false)
  const d = (job.detail ?? {}) as Record<string, unknown>

  const roles = (Array.isArray(d.roles) ? d.roles : []) as CaptureRoleView[]
  const selected = txt(d.selected_role)
  const common = (d.common ?? {}) as Record<string, unknown>
  const process = list(d.process)
  const parsedText = txt(d.parsed_text) ?? ''
  const skills = job.requirements?.skills ?? []
  const preferred = job.requirements?.preferred ?? []

  const dday =
    job.deadline !== null
      ? Math.ceil((new Date(job.deadline).getTime() - Date.now()) / 86400000)
      : null

  return (
    <div className="px-[30px] pt-[6px] pb-[34px]">
      {/* hero */}
      <div className="pt-[22px] pb-4">
        <button
          onClick={onBack}
          className="flex items-center gap-[6px] mb-3 h-8 px-3 border border-[#e0dccf] rounded-[9px] bg-white text-[12px] font-semibold text-[#5a5647] cursor-pointer hover:bg-[#f3f1ea]"
        >
          <Icon name="chevL" />
          공고 목록
        </button>
        <div className="flex items-start justify-between gap-6">
          <div className="min-w-0">
            <h1 className="m-0 text-[26px] font-extrabold tracking-[-0.5px] text-heading leading-[1.35] break-words">
              {job.title}
            </h1>
            <p className="mt-[10px] mb-0 text-[14px] text-[#7c7a70]">
              {job.company ?? '기업 미상'}
              {selected && ` · ${selected}`}
              {job.location_text && ` · ${job.location_text}`}
            </p>
          </div>
          <div className="flex items-center gap-[10px] flex-none">
            {dday !== null && dday >= 0 && (
              <span className="h-[42px] px-4 grid place-items-center rounded-[10px] bg-[#f3f1ea] text-[13px] font-bold text-[#5a5647]">
                D-{dday}
              </span>
            )}
            <a
              href={job.origin_url}
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-[7px] h-[42px] px-5 rounded-[10px] bg-brand text-white text-[13.5px] font-bold no-underline hover:bg-brand-dark"
            >
              <Icon name="link" />
              원문 공고 보기
            </a>
          </div>
        </div>
      </div>

      {/* 캡처에서 읽은 공고임을 숨기지 않는다 — 값이 원문과 다를 수 있다 */}
      <div className="mb-4 px-4 py-3 rounded-[10px] bg-[#faf6ea] border border-[#ece2c8] text-[12.5px] text-[#8a6d2c] leading-[1.6]">
        화면 캡처 {txt(d.pages) ?? '?'}장을 문서 파싱·AI 로 읽어 만든 공고입니다(모델{' '}
        {txt(d.model) ?? '미기록'}). 조건은 원문 공고에서 다시 확인하세요 — 문서 파싱이 줄 순서를
        섞는 경우가 있습니다.
      </div>

      <div className="grid grid-cols-2 gap-4 min-w-0 items-start">
        {/* 좌: 공고가 요구하는 조건 */}
        <div className="flex flex-col gap-4 min-w-0">
          <Section className="p-5">
            <h2 className="m-0 mb-4 text-[16px] font-bold text-heading">채용 개요</h2>
            <div className="grid grid-cols-2 gap-x-4 gap-y-[14px]">
              <Field label="고용형태" value={txt(d.employment_type)} />
              <Field label="경력조건" value={txt(d.career)} />
              <Field label="학력조건" value={txt(d.education)} />
              <Field label="급여" value={txt(d.salary)} />
              <Field label="근무지역" value={job.location_text} />
              <Field label="마감일" value={job.deadline} />
              <Field label="출처" value={job.source} />
              <Field label="식별자" value={job.external_id} />
            </div>
          </Section>

          {roles.map((r, i) => {
            const name = txt(r.name) ?? `모집분야 ${i + 1}`
            const isSel = !!selected && name === selected
            return (
              <Section key={`${name}-${i}`} className="p-5">
                <div className="flex items-center gap-2 mb-3">
                  <h2 className="m-0 text-[15px] font-bold text-heading">{name}</h2>
                  {isSel && (
                    <span className="px-[7px] py-[2px] rounded-[6px] bg-brand text-white text-[10.5px] font-bold">
                      지원 직무
                    </span>
                  )}
                </div>
                {txt(r.duties) && (
                  <div className="mb-3">
                    <div className="text-[12px] font-bold text-heading mb-[5px]">담당업무</div>
                    <div className="text-[12.5px] text-[#4a483f] leading-[1.7] whitespace-pre-wrap break-words">
                      {txt(r.duties)}
                    </div>
                  </div>
                )}
                <Bullets label="자격요건" items={list(r.qualifications)} />
                <Bullets label="우대사항" items={list(r.preferred)} />
              </Section>
            )
          })}

          {(list(common.qualifications).length > 0 || list(common.preferred).length > 0) && (
            <Section className="p-5">
              <h2 className="m-0 mb-3 text-[15px] font-bold text-heading">공통 자격·우대</h2>
              <Bullets label="공통 자격요건" items={list(common.qualifications)} />
              <Bullets label="공통 우대사항" items={list(common.preferred)} />
            </Section>
          )}

          {process.length > 0 && (
            <Section className="p-5">
              <h2 className="m-0 mb-3 text-[15px] font-bold text-heading">전형절차</h2>
              <div className="flex flex-wrap items-center gap-[6px]">
                {process.map((p, i) => (
                  <span key={i} className="flex items-center gap-[6px]">
                    <span className="h-7 px-[10px] grid place-items-center rounded-[8px] bg-[#f3f1ea] text-[12px] font-semibold text-[#5a5647]">
                      {p}
                    </span>
                    {i < process.length - 1 && <Icon name="chevR" size={12} />}
                  </span>
                ))}
              </div>
            </Section>
          )}
        </div>

        {/* 우: 매칭 재료와 그 근거 */}
        <div className="flex flex-col gap-4 min-w-0">
          <Section className="p-5">
            <h2 className="m-0 mb-3 text-[16px] font-bold text-heading">매칭 요구용어</h2>
            {skills.length ? (
              <div className="flex flex-wrap gap-[6px]">
                {skills.map((s) => (
                  <span
                    key={s}
                    className="h-7 px-[10px] grid place-items-center rounded-[8px] bg-[#eef4ff] border border-[#d5e2fb] text-[12px] font-semibold text-[#3a4aa0]"
                  >
                    {s}
                  </span>
                ))}
              </div>
            ) : (
              <p className="m-0 text-[12.5px] text-[#8a877d] leading-[1.6]">
                요구용어가 비어 있어 매칭 기준이 없습니다. 캡처를 다시 읽거나 공고를 지우고 다시
                추가하세요.
              </p>
            )}
            {preferred.length > 0 && (
              <p className="mt-3 mb-0 text-[11.5px] text-[#a8a599] leading-[1.6]">
                우대사항 {preferred.length}건은 문장형이라 매칭 용어에서 제외됩니다(기존 규칙).
              </p>
            )}
          </Section>

          {/* 캡처 원본을 보관하지 않으므로 이 텍스트가 유일한 대조 근거다 */}
          <Section className="p-5">
            <div className="flex items-center gap-2 mb-3">
              <h2 className="m-0 text-[16px] font-bold text-heading">캡처에서 읽은 원문</h2>
              <span className="text-[11.5px] text-[#a8a599]">{parsedText.length}자</span>
              <div className="flex-1" />
              {parsedText && (
                <button
                  onClick={() => setShowText((v) => !v)}
                  className="h-7 px-2 rounded-lg border border-[#e6e2d6] bg-white text-[11.5px] font-semibold text-[#5a5647] cursor-pointer hover:bg-[#f3f1ea]"
                >
                  {showText ? '접기' : '펼치기'}
                </button>
              )}
            </div>
            {!parsedText ? (
              <p className="m-0 text-[12.5px] text-[#8a877d]">저장된 파싱 텍스트가 없습니다.</p>
            ) : showText ? (
              <pre className="m-0 max-h-[520px] overflow-auto px-3 py-2 rounded-lg bg-[#faf9f4] border border-[#eee9dc] text-[11.5px] leading-[1.65] text-[#4a483f] whitespace-pre-wrap break-words">
                {parsedText}
              </pre>
            ) : (
              <p className="m-0 text-[12.5px] text-[#8a877d] leading-[1.6]">
                표 경계는 ' | ' 로 남아 있습니다. 요구용어가 이상하면 여기서 원문을 확인하세요.
              </p>
            )}
          </Section>
        </div>
      </div>
    </div>
  )
}
