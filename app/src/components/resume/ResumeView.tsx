import { useEffect, useRef, useState } from 'react'
import { Icon } from '@/lib/icons'
import { Section } from '@/components/ui/Section'
import { Toggle } from '@/components/ui/Toggle'
import { ImageSlot } from '@/components/ui/ImageSlot'
// 우측 열(버전 히스토리·템플릿)을 걷어내면서 `cn` 을 쓰는 자리가 없어졌다(2026-07-29).
// → 섹션 순서 드래그의 상태 표시(끌리는 행·놓일 자리)에 다시 필요해졌다(2026-08-02).
import { cn } from '@/lib/cn'
import {
  useAddResumeVersion,
  useProfile,
  useResumeVersions,
  useSaveResumeSections,
} from '@/hooks/useProfile'
import { resumeVersionLabel } from '@/api/resumeVersions'
import { exportDocx, exportPdf, exportText, toMarkdown } from '@/lib/resumeExport'
import { mergeResumeImport, parseResumeMarkdown, skillGroups } from '@/lib/resumeImport'
// 승인 경험카드는 본문 아래가 아니라 **우측 패널**(MatchAside)로 옮겼다(2026-07-29 지시).
// import { useCards } from '@/hooks/useCards'
import { friendlyError } from '@/lib/friendlyError'
import {
  sectionNames,
  coreSkills as defaultCore,
  // `versions` 목업은 rd_resume_versions 실데이터로 대체했다(2026-07-27).
  // versions,
  exportOpts,
} from '@/data/resumeData'
import type { ResumeSections } from '@/types/domain'

// 이력서 작성 (resume) 중앙 뷰.
//
// ⚠️ 복원본이다. 2026-07-27 에 이 파일을 통째로 덮어써 원본을 잃었고,
//    원본 목업 `docs/목업/최종/Resume Drawer.dc.html` 630~800줄 + `@/data/resumeData.ts` 로 재구성했다.
//    (교체는 주석 처리 후 확인·삭제 — 리포 CLAUDE.md "코드 교체 규칙" 참조)
//
// 원본과 다른 점(사용자 지시):
//  1. 우측 AI 패널(ResumeChat)을 쓰지 않는다. 거기 있던 근거·유사 경험카드는 본문 아래로 옮겼고,
//     목업 대신 **실제 승인 경험카드**를 보여준다.
//  2. 한글(.hwp) 내보내기 제거.
//  3. **각 섹션 본문을 직접 편집·저장**한다 → `rd_profiles.resume_sections`(jsonb).
//
// 2026-07-29 변경(사용자 지시):
//  4. 제목 옆 **버전 드롭다운**(성향 분석 화면과 같은 방식). 섹션 구성을 켜고 끄면 major(v3.0),
//     섹션을 옮기거나 이미 있는 내용을 고치면 minor(v2.1). 과거 버전은 **읽기 전용**으로 본다.
//  5. 우측 열(문서 정보·버전 히스토리·내보내기 옵션·템플릿)을 없애고, 그 자리에
//     자소서 화면과 같은 **승인 경험카드 패널**(App.tsx 의 `aside.resume`)을 둔다 — 프로젝트별로 묶어서.
//     사라진 내보내기 진입점은 히어로의 "내보내기" 버튼을 실제 메뉴로 배선해 대신한다.
//  6. 본문 아래 근거 경험카드는 우측 패널과 겹치므로 제거.

/** 본문을 자유 서술로 쓰는 섹션(기본정보·핵심역량은 형태가 달라 따로 다룬다). */
const TEXT_SECTIONS = sectionNames.filter((n) => n !== '기본정보' && n !== '핵심역량')

/** 처음 열었을 때 보여줄 기본값 — 복원한 목업 내용을 그대로 초기값으로 쓴다. */
const DEFAULTS: ResumeSections = {
  enabled: Object.fromEntries(sectionNames.map((n, i) => [n, i !== sectionNames.length - 1])),
  basic: {
    name: '김 이력',
    title: '개발자 | 백엔드 중심 풀스택 개발자',
    email: 'career.kim@example.com',
    phone: '010-1234-5678',
    address: '서울특별시 강남구',
    link: 'https://github.com/kimcareer',
    birth: '1995.03.15',
  },
  intro:
    '사용자 가치를 중심으로 빠르게 학습하고, 기술적 문제를 해결하며 서비스를 개선하는 개발자입니다. 데이터와 효율을 기반으로 더 나은 시스템을 만드는 것을 지향합니다.',
  core: [...defaultCore],
  text: {
    경력사항:
      '(주)테크플로우 · 백엔드 개발자 · 2022.03 ~ 재직 중\n' +
      '• 마이크로서비스 기반의 주문/결제 시스템 개발 및 운영 (Java, Spring Boot)\n' +
      '• Redis, Kafka를 활용한 고성능 이벤트 처리 시스템 구축\n' +
      '• 서비스 API 평균 응답 시간 35% 개선 및 장애 발생률 40% 감소\n\n' +
      '(주)데이터웨이 · 백엔드 개발자 · 2020.07 ~ 2022.02\n' +
      '• 사용자 행동 데이터 수집/분석 플랫폼 개발 (Python, Django)\n' +
      '• Airflow를 이용한 데이터 파이프라인 자동화\n' +
      '• 대시보드 개발로 데이터 분석 업무 효율 30% 향상',
    프로젝트:
      '쇼핑몰 마이크로서비스 리팩터링 · 2023.01 ~ 2023.04\n' +
      '모놀리식 구조를 마이크로서비스로 전환하여 확장성과 배포 효율 개선\n' +
      'Spring Boot / Docker / AWS ECS / MySQL / Redis\n' +
      '• 배포 시간 60% 단축, 인프라 비용 25% 절감\n\n' +
      '데이터 기반 추천 시스템 구축 · 2022.08 ~ 2022.11\n' +
      '사용자 행동 데이터를 활용한 개인화 추천 시스템 구축\n' +
      'Python / FastAPI / PostgreSQL / Scikit-learn\n' +
      '• 클릭률(CTR) 18% 향상, 추천 정확도 22% 개선',
    기술스택: '',
    학력: '',
    자격증: '',
    수상: '',
    교육: '',
    기타활동: '',
  },
}

// 템플릿 변경 패널은 우측 열과 함께 걷어냈다(2026-07-29) — 되살릴 때 아래 블록도 함께 푼다.
// const TEMPLATES = ['기본형', '컴팩트형'] as const

const inputCls =
  'w-full h-9 px-3 border border-[#e0dccf] rounded-[8px] bg-white text-[12.5px] text-ink outline-none focus:border-brand'

/** 칩 한 알. 핵심역량과 기술스택이 같은 모양이어야 해서 한 곳에 둔다(2026-08-02). */
const chipCls =
  'text-[12px] font-semibold text-[#3a5a40] bg-[#eef2e8] border border-[#d7e0cd] px-[11px] py-[5px] rounded-[14px]'


/**
 * 저장된 순서를 현재 섹션 목록에 맞춘다(2026-08-02).
 * 저장본에 없는 섹션(나중에 늘어난 것)은 뒤에 붙이고, 사라진 이름은 버린다 —
 * 그래야 옛 버전을 열어도 섹션이 통째로 빠지지 않는다.
 */
const orderOf = (s?: ResumeSections | null): string[] => {
  const saved = (s?.order ?? []).filter((n) => sectionNames.includes(n))
  return [...saved, ...sectionNames.filter((n) => !saved.includes(n))]
}

/** 켜져 있는 섹션의 집합. 이 값이 바뀌면 "섹션 구성 추가/제거" = major 버전이다. */
const enabledKey = (s?: ResumeSections | null) =>
  Object.entries(s?.enabled ?? {})
    .filter(([, v]) => v)
    .map(([k]) => k)
    .sort()
    .join('|')

export function ResumeView() {
  const { data: profile, isLoading } = useProfile()
  // const { data: cards } = useCards()   // 근거 경험카드 → 우측 패널로 이동(2026-07-29)
  const save = useSaveResumeSections()
  const addVersion = useAddResumeVersion()
  const { data: verList } = useResumeVersions()

  const [draft, setDraft] = useState<ResumeSections>(DEFAULTS)
  // 변경 여부의 기준선. 저장본이 있으면 그것, 없으면 기본값이다 —
  // 기준선 없이 저장본(`{}`)과 비교하면 첫 진입부터 "저장 안 됨"으로 보인다.
  const [baseline, setBaseline] = useState<string>('')
  const [loaded, setLoaded] = useState(false)
  const [editingRaw, setEditing] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  // 템플릿 변경 패널은 우측 열과 함께 걷어냈다(2026-07-29) — 되살릴 때 `TEMPLATES` 와 함께 푼다.
  // const [tpl, setTpl] = useState<string>(TEMPLATES[0])
  /** null = 최신(편집 가능). 과거 버전을 고르면 그 스냅샷을 읽기 전용으로 본다. */
  const [verId, setVerId] = useState<string | null>(null)
  const [exportOpen, setExportOpen] = useState(false)
  /** "파일 추가" 는 숨긴 file input 을 대신 누른다(버튼 모양을 그대로 두려고). */
  const fileRef = useRef<HTMLInputElement>(null)

  // 저장본이 있으면 그것으로, 없으면 기본값으로 채운다(입력 중 덮어쓰지 않게 한 번만).
  useEffect(() => {
    if (loaded || !profile) return
    const saved = profile.resume_sections ?? {}
    const next: ResumeSections = {
      enabled: { ...DEFAULTS.enabled, ...(saved.enabled ?? {}) },
      // 저장본 순서에 없는 섹션은 뒤에 붙인다(원본: saved.order ?? sectionNames).
      order: orderOf(saved as ResumeSections),
      basic: { ...DEFAULTS.basic, ...(saved.basic ?? {}) },
      intro: saved.intro ?? DEFAULTS.intro,
      core: saved.core ?? DEFAULTS.core,
      text: { ...DEFAULTS.text, ...(saved.text ?? {}) },
    }
    setDraft(next)
    setBaseline(JSON.stringify(next))
    setLoaded(true)
  }, [profile, loaded])

  const dirty = loaded && JSON.stringify(draft) !== baseline

  // ── 버전 ──
  // 목록은 최신순. 과거 버전을 고르면 화면 전체가 그 스냅샷을 읽기 전용으로 그린다.
  const latest = verList?.[0] ?? null
  const viewing = verId ? (verList?.find((v) => v.id === verId) ?? null) : null
  const readOnly = !!viewing
  const editing = editingRaw && !readOnly
  /** 화면에 그릴 내용 — 과거 버전을 보는 중이면 그 스냅샷, 아니면 편집 중인 초안. */
  const shown = viewing ? viewing.sections : draft

  // 새 버전이 쌓여 고른 버전이 목록에서 밀려나면 최신으로 돌아온다.
  useEffect(() => {
    if (verId && !verList?.some((v) => v.id === verId)) setVerId(null)
  }, [verList, verId])

  /** 화면에 그릴 섹션 순서. 목록·본문·내보내기가 모두 이 하나를 본다. */
  const order = orderOf(shown)

  // ── 섹션 순서 드래그 ──
  // "드래그하여 순서 변경"이라고 써 있는데 grip 은 장식이고 핸들러가 없었다(2026-08-02).
  // HTML5 DnD 로 붙인다 — 새 의존성 없이 목록 하나에 필요한 최소한이다.
  const [dragIdx, setDragIdx] = useState<number | null>(null)
  const [overIdx, setOverIdx] = useState<number | null>(null)
  const moveSection = (from: number, to: number) => {
    if (readOnly || from === to) return
    setDraft((d) => {
      const next = orderOf(d)
      const [moved] = next.splice(from, 1)
      next.splice(to, 0, moved)
      return { ...d, order: next }
    })
  }

  const on = (name: string) => shown.enabled?.[name] ?? false
  const toggle = (name: string) => {
    if (readOnly) return
    setDraft((d) => ({ ...d, enabled: { ...d.enabled, [name]: !d.enabled?.[name] } }))
  }
  const setAll = (v: boolean) => {
    if (readOnly) return
    setDraft((d) => ({
      ...d,
      enabled: Object.fromEntries(sectionNames.map((n) => [n, v])),
    }))
  }
  const setBasic = (k: keyof NonNullable<ResumeSections['basic']>, v: string) =>
    setDraft((d) => ({ ...d, basic: { ...d.basic, [k]: v } }))
  const setText = (name: string, v: string) =>
    setDraft((d) => ({ ...d, text: { ...d.text, [name]: v } }))

  const onCount = sectionNames.filter(on).length

  const onSave = async () => {
    setMsg(null)
    try {
      // 섹션 구성(켜진 섹션 집합)이 바뀌었으면 major, 순서·내용만 고쳤으면 minor.
      const before = baseline ? (JSON.parse(baseline) as ResumeSections) : null
      const kind = enabledKey(before) !== enabledKey(draft) ? 'major' : 'minor'
      await save.mutateAsync(draft)
      // 저장할 때마다 스냅샷을 남겨 되돌릴 수 있게 한다.
      const v = await addVersion.mutateAsync({ sections: draft, kind })
      setBaseline(JSON.stringify(draft))
      setMsg(`저장했어요. ${resumeVersionLabel(v)} 로 기록했습니다.`)
      setEditing(false)
    } catch (e) {
      setMsg(friendlyError(e))
    }
  }

  /**
   * 마크다운(.md/.txt) 을 읽어 초안을 채운다.
   * 저장은 하지 않는다 — 화면에서 확인하고 "저장"을 눌러야 버전이 된다.
   */
  const onPickFiles = async (files: FileList | null) => {
    if (!files?.length || readOnly) return
    setMsg(null)
    try {
      const filled: string[] = []
      let next = draft
      for (const f of [...files]) {
        const r = parseResumeMarkdown(await f.text())
        next = mergeResumeImport(next, r.sections)
        for (const n of r.filled) if (!filled.includes(n)) filled.push(n)
      }
      if (filled.length === 0) {
        setMsg('이력서 섹션을 찾지 못했어요 — 문서에 `## 경력사항` 같은 제목이 있어야 합니다.')
        return
      }
      setDraft(next)
      // 가져온 내용은 손볼 것이 있기 마련이다 — 읽기 화면이 아니라 **편집창**으로 연다.
      setEditing(true)
      setMsg(`${filled.join(' · ')} 를 채웠어요. 편집창에서 다듬고 저장하세요.`)
    } catch (e) {
      setMsg(friendlyError(e))
    }
  }

  const basic = shown.basic ?? {}

  const runExport = (label: string) => {
    // 내보내기도 화면과 같은 순서로 나가야 한다 — 원본: toMarkdown(shown, sectionNames)
    const md = toMarkdown(shown, order)
    const name = `${basic.name || '이력서'}_이력서`
    if (label.startsWith('PDF')) exportPdf(md, name)
    // docx 는 zip 조립이라 비동기다 — 실패를 삼키면 "눌러도 아무 일이 없다"가 된다.
    else if (label.startsWith('Word')) void exportDocx(md, name).catch((e) => alert(friendlyError(e)))
    else exportText(md, name)
  }
  const contact: [string, keyof NonNullable<ResumeSections['basic']>, string][] = [
    ['mail', 'email', '이메일'],
    ['phone', 'phone', '연락처'],
    ['pinSm', 'address', '주소'],
    ['link', 'link', '링크'],
    ['cal', 'birth', '생년월일'],
  ]

  /** 기본정보 — 아래 순서 렌더가 쓰는 블록. 내용은 원본 그대로다. */
  const basicBlock = on('기본정보') && (
    <div className="flex items-start gap-5 pb-5 border-b border-[#f0eee6]">
      <div className="w-[96px] h-[124px] flex-none">
        <ImageSlot shape="rect" placeholder="증명사진" />
      </div>
      <div className="min-w-0 flex-1">
        {editing ? (
          <div className="flex flex-col gap-2">
            <input
              value={basic.name ?? ''}
              onChange={(e) => setBasic('name', e.target.value)}
              placeholder="이름"
              className={inputCls}
            />
            <input
              value={basic.title ?? ''}
              onChange={(e) => setBasic('title', e.target.value)}
              placeholder="직함 (예: 개발자 | 백엔드 중심)"
              className={inputCls}
            />
            <div className="grid grid-cols-2 gap-2">
              {contact.map(([, key, ph]) => (
                <input
                  key={key}
                  value={basic[key] ?? ''}
                  onChange={(e) => setBasic(key, e.target.value)}
                  placeholder={ph}
                  className={inputCls}
                />
              ))}
            </div>
          </div>
        ) : (
          <>
            <div className="text-[24px] font-extrabold text-heading tracking-[-.5px]">
              {basic.name || '이름을 입력하세요'}
            </div>
            <div className="mt-1 text-[13.5px] text-[#5a7a5f] font-semibold">
              {basic.title}
            </div>
            <div className="mt-3 grid grid-cols-2 gap-x-5 gap-y-[6px] text-[12px] text-[#5a5647]">
              {contact.map(([icon, key]) =>
                basic[key] ? (
                  <div key={key} className="flex items-center gap-[6px] min-w-0">
                    <span className="text-[#a8a599] flex flex-none">
                      <Icon name={icon as 'mail'} />
                    </span>
                    <span className="truncate">{basic[key]}</span>
                  </div>
                ) : null,
              )}
            </div>
          </>
        )}
      </div>
    </div>
  )

  /** 소개문 — 섹션이 아니라 기본정보에 딸린 문단이다. */
  const introBlock = editing ? (
    <textarea
      value={shown.intro ?? ''}
      onChange={(e) => setDraft((d) => ({ ...d, intro: e.target.value }))}
      placeholder="자기소개 한 문단"
      className="mt-5 w-full min-h-[76px] p-3 border border-[#e0dccf] rounded-[9px] text-[13px] leading-[1.85] outline-none focus:border-brand resize-y"
    />
  ) : (
    shown.intro && (
      <p className="mt-5 mb-0 text-[13px] text-[#4a483f] leading-[1.85]">
        {shown.intro}
      </p>
    )
  )

  /** 핵심역량 — 칩 목록. */
  const coreBlock = on('핵심역량') && (
    <div className="mt-6">
      <h3 className="m-0 mb-[14px] text-[16px] font-extrabold text-brand">핵심역량</h3>
      {editing ? (
        <input
          value={(shown.core ?? []).join(', ')}
          onChange={(e) =>
            setDraft((d) => ({
              ...d,
              core: e.target.value
                .split(',')
                .map((x) => x.trim())
                .filter(Boolean),
            }))
          }
          placeholder="쉼표로 구분 (예: 문제 해결력, 백엔드 개발)"
          className={inputCls}
        />
      ) : (
        <div className="flex flex-wrap gap-[7px]">
          {(shown.core ?? []).map((c) => (
            <span key={c} className={chipCls}>
              {c}
            </span>
          ))}
        </div>
      )}
    </div>
  )

  /** 자유 서술 섹션 하나. */
  const textBlock = (name: string) => (
    <div key={name} className="mt-7">
      <h3 className="m-0 mb-[14px] text-[16px] font-extrabold text-brand">{name}</h3>
      {editing ? (
        <textarea
          value={shown.text?.[name] ?? ''}
          onChange={(e) => setText(name, e.target.value)}
          placeholder={`${name} 내용을 입력하세요`}
          className="w-full min-h-[120px] p-3 border border-[#e0dccf] rounded-[9px] text-[12.5px] leading-[1.8] outline-none focus:border-brand resize-y"
        />
      ) : name === '기술스택' && shown.text?.[name]?.trim() ? (
        // 기술스택은 핵심역량과 같은 칩으로 그린다(2026-08-02 지시).
        // 편집은 그대로 textarea — 구분 라벨·순서를 자유롭게 고칠 수 있어야 한다.
        <div className="flex flex-col gap-[10px]">
          {skillGroups(shown.text[name]).map((g, gi) => (
            <div key={gi} className="flex items-start gap-[10px]">
              {g.label && (
                <span className="w-[74px] flex-none pt-[5px] text-[11.5px] font-bold text-[#8a877d]">
                  {g.label}
                </span>
              )}
              <div className="flex flex-wrap gap-[7px] min-w-0">
                {g.items.map((t, ti) => (
                  <span key={`${t}-${ti}`} className={chipCls}>
                    {t}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : shown.text?.[name]?.trim() ? (
        <p className="m-0 text-[12.5px] text-[#4a483f] leading-[1.8] whitespace-pre-wrap">
          {shown.text[name]}
        </p>
      ) : (
        <p className="m-0 text-[12px] text-[#c4c1b5]">
          아직 내용이 없습니다 — 편집을 눌러 작성하세요.
        </p>
      )}
    </div>
  )

  return (
    <div className="px-[30px] pt-[6px] pb-[34px]">
      {/* hero */}
      <div className="flex items-start justify-between gap-6 px-1 pt-[22px] pb-[18px]">
        <div>
          <div className="flex items-center gap-[10px]">
            <h1 className="m-0 text-[32px] font-extrabold tracking-[-1px] text-heading">
              이력서 작성
            </h1>
            {/* 버전 선택 — 섹션 구성을 켜고 끄면 major(v3.0), 순서·내용을 고치면 minor(v2.1) */}
            {verList?.length ? (
              <select
                value={verId ?? latest!.id}
                onChange={(e) => setVerId(e.target.value === latest!.id ? null : e.target.value)}
                className="h-[32px] px-[10px] border border-[#e0dccf] rounded-[9px] bg-white text-[13px] font-semibold text-[#4a483f] cursor-pointer hover:bg-[#f3f1ea]"
              >
                {verList.map((v, i) => (
                  <option key={v.id} value={v.id}>
                    {resumeVersionLabel(v)}
                    {i === 0 ? ' (현재)' : ''} ·{' '}
                    {new Date(v.created_at).toLocaleDateString('ko-KR', {
                      month: '2-digit',
                      day: '2-digit',
                    })}
                  </option>
                ))}
              </select>
            ) : (
              <span className="text-[11px] font-bold text-brand bg-[#eef2e8] px-[9px] py-[3px] rounded-[6px]">
                저장 전
              </span>
            )}
          </div>
          <p className="mt-[11px] text-[15px] text-[#7c7a70]">
            {readOnly
              ? `${resumeVersionLabel(viewing)} 시점의 이력서를 보고 있습니다 — 편집은 잠겨 있어요.`
              : '나의 강점을 가장 잘 보여주는 이력서를 완성해보세요.'}
          </p>
        </div>
        <div className="flex items-center gap-[10px]">
          {msg && <span className="text-[12px] text-[#5a7a5f]">{msg}</span>}
          {readOnly ? (
            <>
              <button
                onClick={() => setVerId(null)}
                className="flex items-center gap-[7px] h-[42px] px-4 border border-[#e0dccf] rounded-[10px] bg-white text-[13px] font-semibold text-[#4a483f] cursor-pointer hover:bg-[#f3f1ea]"
              >
                <Icon name="refresh" />
                현재 버전으로
              </button>
              <button
                onClick={() => {
                  setDraft(viewing.sections)
                  setVerId(null)
                  setEditing(false)
                  setMsg(
                    `${resumeVersionLabel(viewing)} 내용을 불러왔어요. 저장하면 새 버전이 됩니다.`,
                  )
                }}
                className="flex items-center gap-[7px] h-[42px] px-5 border-none rounded-[10px] bg-brand text-white text-[13.5px] font-bold cursor-pointer shadow-[0_2px_5px_rgba(58,90,64,.22)] hover:bg-brand-dark"
              >
                <Icon name="history" />
                이 버전으로 되돌리기
              </button>
            </>
          ) : (
            <>
              {/* 2026-08-02: 동작이 없던 버튼에 **md 가져오기**를 배선했다.
                  input 은 화면에서 숨기고 버튼이 대신 누른다(버튼 모양 유지). */}
              <input
                ref={fileRef}
                type="file"
                accept=".md,.txt,.markdown,text/markdown,text/plain"
                multiple
                className="hidden"
                onChange={(e) => {
                  void onPickFiles(e.target.files)
                  e.target.value = '' // 같은 파일을 다시 골라도 change 가 뜨게 비운다
                }}
              />
              <button
                onClick={() => fileRef.current?.click()}
                title="이력서 항목이 정리된 마크다운(.md)을 골라 섹션을 채웁니다"
                className="flex items-center gap-[7px] h-[42px] px-4 border border-[#e0dccf] rounded-[10px] bg-white text-[13px] font-semibold text-[#4a483f] cursor-pointer hover:bg-[#f3f1ea]"
              >
                <Icon name="upload" />
                파일 추가
              </button>
              {/* "버전 이력" 버튼은 제목 옆 드롭다운이 대신한다(2026-07-29) — 동작이 없던 버튼이다.
              <button className="...">
                <Icon name="history" />
                버전 이력
              </button>
              */}
              {/* 내보내기 — 우측 열의 "내보내기 옵션"을 없애면서 이 버튼에 옮겨 붙였다. */}
              <div className="relative">
                <button
                  onClick={() => setExportOpen((o) => !o)}
                  className="flex items-center gap-[7px] h-[42px] px-4 border border-[#e0dccf] rounded-[10px] bg-white text-[13px] font-semibold text-[#4a483f] cursor-pointer hover:bg-[#f3f1ea]"
                >
                  <Icon name="download" />
                  내보내기
                </button>
                {exportOpen && (
                  <div className="absolute right-0 top-[46px] z-10 w-[186px] p-[6px] rounded-[10px] border border-card bg-white shadow-[0_6px_18px_rgba(0,0,0,.08)] flex flex-col gap-[2px]">
                    {exportOpts.map((e) => (
                      <button
                        key={e.label}
                        onClick={() => {
                          runExport(e.label)
                          setExportOpen(false)
                        }}
                        className="flex items-center gap-[9px] h-9 px-[10px] border-none rounded-[8px] bg-white text-[12.5px] font-semibold text-[#5a5647] text-left cursor-pointer hover:bg-[#f3f1ea]"
                      >
                        <span className="flex flex-none" style={{ color: e.color }}>
                          <Icon name="fileSm" />
                        </span>
                        {e.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              {dirty || editing ? (
                <button
                  onClick={onSave}
                  disabled={save.isPending}
                  className="flex items-center gap-[7px] h-[42px] px-5 border-none rounded-[10px] bg-brand text-white text-[13.5px] font-bold cursor-pointer shadow-[0_2px_5px_rgba(58,90,64,.22)] hover:bg-brand-dark disabled:opacity-50"
                >
                  <Icon name="check" />
                  {save.isPending ? '저장 중...' : '저장'}
                </button>
              ) : (
                <button
                  onClick={() => setEditing(true)}
                  className="flex items-center gap-[7px] h-[42px] px-5 border-none rounded-[10px] bg-brand text-white text-[13.5px] font-bold cursor-pointer shadow-[0_2px_5px_rgba(58,90,64,.22)] hover:bg-brand-dark"
                >
                  <Icon name="pen" />
                  편집
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {isLoading ? (
        <Section className="p-8 text-center text-[13px] text-[#8a877d]">불러오는 중...</Section>
      ) : (
        // 우측 열(문서 정보·버전 히스토리·내보내기·템플릿)을 없앴다 — 그 자리는 승인 경험카드 패널이 쓴다.
        <div className="grid grid-cols-[268px_minmax(0,1fr)] gap-4 items-start">
          {/* ── col1: 섹션 구성 ── */}
          <Section className="p-[18px]">
            <div className="flex items-baseline justify-between">
              <h2 className="m-0 text-[16px] font-bold text-heading">섹션 구성</h2>
              <span className="text-[11.5px] text-[#8a877d]">
                {onCount}/{sectionNames.length}
              </span>
            </div>
            <p className="mt-[6px] mb-[14px] text-[11.5px] text-[#a8a599]">드래그하여 순서 변경</p>

            <div className="flex flex-col gap-[7px]">
              {/* 원본 — 드래그가 없던 목록: {sectionNames.map((name, i) => (<div className="…border-card…">
                  <span className="…cursor-grab"><Icon name="grip" /></span> … */}
              {order.map((name, i) => (
                <div
                  key={name}
                  draggable={!readOnly}
                  onDragStart={(e) => {
                    setDragIdx(i)
                    e.dataTransfer.effectAllowed = 'move'
                    // 데이터를 싣지 않으면 파이어폭스가 드래그를 시작하지 않는다.
                    e.dataTransfer.setData('text/plain', name)
                  }}
                  onDragOver={(e) => {
                    if (dragIdx === null) return
                    e.preventDefault() // 이걸 빼면 drop 이 아예 오지 않는다
                    e.dataTransfer.dropEffect = 'move'
                    setOverIdx(i)
                  }}
                  onDragLeave={() => setOverIdx((v) => (v === i ? null : v))}
                  onDrop={(e) => {
                    e.preventDefault()
                    if (dragIdx !== null) moveSection(dragIdx, i)
                    setDragIdx(null)
                    setOverIdx(null)
                  }}
                  onDragEnd={() => {
                    setDragIdx(null)
                    setOverIdx(null)
                  }}
                  className={cn(
                    'flex items-center gap-[9px] px-[10px] py-[9px] rounded-[9px] border bg-white',
                    dragIdx === i
                      ? 'border-brand opacity-40'
                      : overIdx === i && dragIdx !== null
                        ? 'border-brand'
                        : 'border-card',
                    readOnly ? '' : 'cursor-grab active:cursor-grabbing',
                  )}
                >
                  <span className="text-[#c4c1b5] flex flex-none">
                    <Icon name="grip" />
                  </span>
                  <span className="w-[18px] h-[18px] flex-none rounded-full bg-[#f3f1ea] text-[#8a877d] grid place-items-center text-[10px] font-bold">
                    {i + 1}
                  </span>
                  <span className="flex-1 text-[12.5px] font-semibold text-[#3a3830]">{name}</span>
                  <Toggle on={on(name)} onClick={() => toggle(name)} />
                </div>
              ))}
            </div>

            <button
              disabled={readOnly}
              className="mt-[14px] w-full h-10 border border-dashed border-[#d6d2c4] rounded-[9px] bg-[#faf9f4] text-[12.5px] font-semibold text-[#5a5647] cursor-pointer flex items-center justify-center gap-[6px] hover:border-brand hover:text-brand disabled:opacity-50"
            >
              <Icon name="plus" />
              섹션 추가
            </button>
            <p className="mt-3 mb-[10px] text-[11px] text-[#a8a599] leading-[1.6]">
              적용 항목만 이력서에 표시됩니다. 켜고 끄면 <b>버전의 정수부</b>가 오릅니다.
            </p>
            <div className="flex gap-2">
              <button
                onClick={() => setAll(true)}
                disabled={readOnly}
                className="flex-1 h-9 border border-[#e6e2d6] rounded-[9px] bg-white text-[12px] font-semibold text-[#5a5647] cursor-pointer hover:bg-[#f3f1ea] disabled:opacity-50"
              >
                전체 적용
              </button>
              <button
                onClick={() => setAll(false)}
                disabled={readOnly}
                className="flex-1 h-9 border border-[#e6e2d6] rounded-[9px] bg-white text-[12px] font-semibold text-[#5a5647] cursor-pointer hover:bg-[#f3f1ea] disabled:opacity-50"
              >
                전체 해제
              </button>
            </div>
          </Section>

          {/* ── col2: 이력서 본문 (편집 가능) ── */}
          <div className="flex flex-col gap-4 min-w-0">
            <Section className="p-[26px]">
              {/* 섹션 본문 — 왼쪽 "섹션 구성"에서 끌어 놓은 **순서(`order`)대로** 그린다(2026-08-02).
                  전에는 기본정보 → 소개문 → 핵심역량 → 자유서술 순서가 JSX 에 박혀 있어, 목록에서
                  순서를 바꿔도 본문은 그대로였다. 블록은 그대로 두고 **순서만 데이터로** 뺐다.
                  소개문은 기본정보에 딸린 문단이라 함께 움직인다 — 기본정보를 끄면 예전처럼 맨 위. */}
              {!on('기본정보') && introBlock}
              {order.filter(on).map((name) =>
                name === '기본정보' ? (
                  <div key={name}>
                    {basicBlock}
                    {introBlock}
                  </div>
                ) : name === '핵심역량' ? (
                  <div key={name}>{coreBlock}</div>
                ) : TEXT_SECTIONS.includes(name) ? (
                  textBlock(name)
                ) : null,
              )}
            </Section>

            {/* 본문 아래 근거 경험카드는 제거했다(2026-07-29 지시) — 같은 카드를 우측 패널
                (App.tsx `aside.resume` → MatchAside byProject)에서 프로젝트별로 보여 준다.
                되살릴 경우 `useCards` import 와 `approved` · `cn` 을 함께 푼다.

            <Section className="p-5">
              <div className="flex items-center gap-[7px] mb-1">
                <span className="text-[#5a7a5f] flex">
                  <Icon name="target" />
                </span>
                <h2 className="m-0 text-[14.5px] font-bold text-heading">근거 경험카드</h2>
                <span className="text-xs text-[#8a877d]">({approved.length})</span>
              </div>
              <p className="mt-0 mb-3 text-[11.5px] text-[#8a877d]">
                편집 중에 카드를 누르면 <b>경력사항</b>에 그 경험이 항목으로 추가됩니다.
              </p>
              {approved.length === 0 ? (
                <p className="m-0 text-xs text-[#8a877d]">
                  승인된 카드가 없습니다. <b>경험카드 관리</b>에서 승인해 주세요.
                </p>
              ) : (
                <div className="grid grid-cols-2 gap-[9px]">
                  {approved.map((c) => (
                    <div
                      key={c.id}
                      onClick={() => {
                        if (!editing) return
                        const line = `• ${c.title}${
                          c.result_metric || c.result_narrative
                            ? ` — ${c.result_metric || c.result_narrative}`
                            : ''
                        }`
                        setText('경력사항', `${draft.text?.['경력사항'] ?? ''}\n${line}`.trim())
                      }}
                      className={cn(
                        'rounded-[10px] border border-card bg-white p-3',
                        editing ? 'cursor-pointer hover:border-brand' : '',
                      )}
                    >
                      <div className="text-[12.5px] font-bold text-heading leading-[1.35]">
                        {c.title}
                      </div>
                      {c.period && (
                        <div className="mt-[3px] text-[10.5px] text-[#a8a599]">{c.period}</div>
                      )}
                      {(c.result_metric || c.result_narrative) && (
                        <div className="mt-[6px] text-[11px] text-[#5a7a5f] font-semibold line-clamp-2">
                          {c.result_metric || c.result_narrative}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </Section>
            */}
          </div>

          {/* ── col3 제거(2026-07-29 지시) ──
              문서 정보 · 버전 히스토리 · 내보내기 옵션 · 템플릿 변경이 있던 열이다.
              버전 히스토리는 제목 옆 드롭다운이, 내보내기는 히어로의 "내보내기" 메뉴가 대신한다.
              문서 정보·템플릿 변경은 갈 곳이 없어 화면에서 빠졌다 — 되살릴 때 `TEMPLATES`·`tpl` 도 함께 푼다.

          <div className="flex flex-col gap-4 min-w-0">
            <Section className="p-5">
              <h2 className="m-0 mb-3 text-[15px] font-bold text-heading">문서 정보</h2>
              <div className="flex flex-col gap-[9px] text-[12px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#8a877d]">문서명</span>
                  <span className="text-[#3a3830] font-semibold truncate">
                    {basic.name ? `${basic.name}_이력서` : '이력서'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#8a877d]">최종 저장</span>
                  <span className="text-[#3a3830] font-semibold">
                    {profile?.resume_updated_at
                      ? new Date(profile.resume_updated_at).toLocaleString('ko-KR')
                      : '저장 전'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#8a877d]">적용 섹션</span>
                  <span className="text-[#3a3830] font-semibold">
                    {onCount}/{sectionNames.length}
                  </span>
                </div>
              </div>
              {dirty && (
                <p className="mt-3 mb-0 text-[11.5px] text-[#a07d2c]">
                  저장하지 않은 변경이 있습니다.
                </p>
              )}
            </Section>

            <Section className="p-5">
              <div className="flex items-center justify-between mb-3">
                <h2 className="m-0 text-[15px] font-bold text-heading">버전 히스토리</h2>
                <span className="text-[11.5px] text-[#a8a599]">{verList?.length ?? 0}개</span>
              </div>
              {!verList?.length ? (
                <p className="m-0 text-[11.5px] text-[#8a877d] leading-[1.7]">
                  아직 버전이 없습니다. 저장하면 그 시점의 이력서가 한 벌씩 쌓입니다.
                </p>
              ) : (
                <div className="flex flex-col gap-[2px]">
                  {verList.map((v, i) => (
                    <div
                      key={v.id}
                      className="flex items-center gap-[9px] px-[10px] py-[9px] rounded-[9px] hover:bg-[#faf9f4]"
                    >
                      <span
                        className={cn(
                          'w-[9px] h-[9px] rounded-full flex-none',
                          i === 0 ? 'bg-brand' : 'bg-[#d3cfc2]',
                        )}
                      />
                      <span className="flex-1 text-[12.5px] font-semibold text-[#3a3830]">
                        v{v.version}
                        {i === 0 && <span className="text-[10.5px] text-brand"> (현재)</span>}
                      </span>
                      <span className="text-[10.5px] text-[#a8a599] whitespace-nowrap">
                        {new Date(v.created_at).toLocaleString('ko-KR', {
                          month: '2-digit',
                          day: '2-digit',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                      {i !== 0 && (
                        <button
                          onClick={() => {
                            setDraft(v.sections)
                            setEditing(false)
                            setMsg(`v${v.version} 내용을 불러왔어요. 저장하면 새 버전이 됩니다.`)
                          }}
                          className="h-[22px] px-[7px] border border-[#e0dccf] rounded-[6px] bg-white text-[10.5px] font-semibold text-[#5a5647] cursor-pointer hover:bg-[#f3f1ea]"
                        >
                          되돌리기
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </Section>

            <Section className="p-5">
              <h2 className="m-0 mb-3 text-[15px] font-bold text-heading">내보내기 옵션</h2>
              <div className="flex flex-col gap-[7px]">
                {exportOpts.map((e) => (
                  <button
                    key={e.label}
                    onClick={() => {
                      const md = toMarkdown(draft, sectionNames)
                      const name = `${basic.name || '이력서'}_이력서`
                      if (e.label.startsWith('PDF')) exportPdf(md, name)
                      else if (e.label.startsWith('Word')) exportWord(md, name)
                      else exportText(md, name)
                    }}
                    className="flex items-center gap-[9px] h-10 px-3 border border-[#e6e2d6] rounded-[9px] bg-white text-[12.5px] font-semibold text-[#5a5647] cursor-pointer hover:bg-[#f3f1ea]"
                  >
                    <span className="flex flex-none" style={{ color: e.color }}>
                      <Icon name="fileSm" />
                    </span>
                    {e.label}
                  </button>
                ))}
              </div>
            </Section>

            <Section className="p-5">
              <h2 className="m-0 mb-3 text-[15px] font-bold text-heading">템플릿 변경</h2>
              <div className="grid grid-cols-2 gap-3">
                {TEMPLATES.map((t) => {
                  const sel = tpl === t
                  return (
                    <div
                      key={t}
                      onClick={() => setTpl(t)}
                      className={cn(
                        'relative rounded-[10px] border-[1.5px] p-2 cursor-pointer bg-white',
                        sel ? 'border-brand' : 'border-card hover:border-[#d7e0cd]',
                      )}
                    >
                      <div className="flex flex-col gap-[3px]">
                        <div className="h-[6px] w-[60%] rounded-sm bg-[#d7e0cd]" />
                        {[...Array(4)].map((_, i) => (
                          <div key={i} className="h-[4px] rounded-sm bg-[#eeece4]" />
                        ))}
                      </div>
                      <div className="mt-2 text-[11px] font-semibold text-[#5a5647] text-center">
                        {t}
                      </div>
                      {sel && (
                        <span className="absolute top-[6px] right-[6px] w-[16px] h-[16px] rounded-full bg-brand text-white grid place-items-center text-[10px]">
                          ✓
                        </span>
                      )}
                    </div>
                  )
                })}
              </div>
              <button className="mt-3 w-full h-9 border border-[#e6e2d6] rounded-[9px] bg-white text-[12px] font-semibold text-[#5a5647] cursor-pointer hover:bg-[#f3f1ea]">
                더 많은 템플릿 보기
              </button>
            </Section>
          </div>
          */}
        </div>
      )}
    </div>
  )
}
