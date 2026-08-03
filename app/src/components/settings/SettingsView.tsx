import { useEffect, useRef, useState } from 'react'
import { Icon } from '@/lib/icons'
import { Section } from '@/components/ui/Section'
import { TabsUnderline } from '@/components/ui/TabsUnderline'
// Toggle 은 생성 옵션 6종(목업)에서만 쓰였다 — 파일 끝 보관 주석 참고.
// import { Toggle } from '@/components/ui/Toggle'
import { Slider } from '@/components/ui/Slider'
import { useSaveSettings, useSettings } from '@/hooks/useSettings'
import { JobApiSettings } from '@/components/settings/JobApiSettings'
import { friendlyError } from '@/lib/friendlyError'
import { defaultJobApiParams, type JobApiParams } from '@/data/alioCodes'
import {
  settingsTabLabels,
  paramDefs,
  // 아래 넷은 화면에서 내린 목업 블록에서만 쓰였다(파일 끝 보관 주석 참고).
  // genOptDefs,
  // promptLines,
  // testChips,
  // helpLinks,
  guideItems,
  defaultSettings,
  defaultGenOpts,
  type Settings,
} from '@/data/settingsData'

/** 값 포맷: thr→소수 2자리, temp/rep→소수 1자리, 그 외 정수 문자열. */
function fmt(k: keyof Settings, v: number): string {
  if (k === 'thr') return v.toFixed(2)
  if (k === 'temp' || k === 'rep') return v.toFixed(1)
  return String(v)
}

/**
 * 설정. 원본 1046–1185. 채팅 패널 없음.
 *
 * 2026-08-03 정합성 점검 결과 — 이 화면에서 **실제로 무언가를 바꾸는 값**은
 *   · 연동 서비스(rd_settings.job_api_params) → 자동수집 EF3 요청
 *   · 생성 파라미터 중 temperature / top_k / threshold → EF6 / EF5
 * 뿐이다. 모델 선택·프롬프트 관리·테스트 실행·도움말·설정 초기화는 전부 onClick 없는 목업이었고,
 * max_tokens·rep_penalty·생성 옵션 6종은 저장만 되고 읽는 곳이 없어 화면에서 내렸다.
 */
export function SettingsView() {
  const [setTab, setSetTab] = useState<string>('연동 서비스')
  const [settings, setSettings] = useState<Settings>(defaultSettings)
  const [genOpts, setGenOpts] = useState<boolean[]>(defaultGenOpts)
  const [jobParams, setJobParams] = useState<JobApiParams>(defaultJobApiParams)

  // rd_settings 로드/저장 배선.
  const { data: serverSettings, isLoading } = useSettings()
  const saveSettings = useSaveSettings()
  const inited = useRef(false)
  const saveTimer = useRef<ReturnType<typeof setTimeout>>()

  // 서버값으로 1회 초기화(이후 사용자 편집을 덮지 않음).
  useEffect(() => {
    if (inited.current || isLoading) return
    if (serverSettings) {
      setSettings({
        temp: serverSettings.temperature,
        topk: serverSettings.top_k,
        thr: serverSettings.threshold,
        tok: serverSettings.max_tokens,
        rep: serverSettings.rep_penalty,
      })
      if (Array.isArray(serverSettings.gen_opts))
        setGenOpts(serverSettings.gen_opts)
      // 마이그레이션 전 행에는 job_api_params 가 없을 수 있어 기본값과 병합.
      if (serverSettings.job_api_params)
        setJobParams({ ...defaultJobApiParams, ...serverSettings.job_api_params })
    }
    inited.current = true
  }, [isLoading, serverSettings])

  // 변경분을 400ms 디바운스 후 upsert(전체 값 저장).
  const persist = (next: Settings, opts: boolean[], jp: JobApiParams) => {
    clearTimeout(saveTimer.current)
    saveTimer.current = setTimeout(() => {
      saveSettings.mutate({
        temperature: next.temp,
        top_k: next.topk,
        threshold: next.thr,
        max_tokens: next.tok,
        rep_penalty: next.rep,
        gen_opts: opts,
        job_api_params: jp,
      })
    }, 400)
  }

  // 요약에는 **실제로 반영되는 값만** 둔다.
  // 원본에는 '최대 토큰'도 있었지만 EF6 가 읽지 않는 값이라 뺐다.
  const summaryRows: { k: string; v: string }[] = [
    { k: '모델', v: 'Solar Pro 3 (Upstage)' },
    { k: 'Temperature', v: fmt('temp', settings.temp) },
    { k: 'Top-k', v: String(settings.topk) },
    { k: 'Threshold', v: fmt('thr', settings.thr) },
  ]

  return (
    <div className="px-[30px] pt-[6px] pb-[34px]">
      {/* header */}
      <div className="flex items-start justify-between gap-6 px-1 pt-[22px] pb-4">
        <div>
          <h1 className="m-0 text-[32px] font-extrabold tracking-[-1px] text-heading">
            설정
          </h1>
          {/* 원본 부제 — '프롬프트를 관리하세요'는 그런 기능이 없어 사실과 달랐다.
              AI 문서 작성과 추천 결과의 품질을 조정하고, 프롬프트를 관리하세요. */}
          <p className="mt-[11px] text-[15px] text-muted">
            공고 수집 조건과 AI 생성 기준을 조정합니다. 바꾼 값은 자동 저장됩니다.
          </p>
        </div>
        {/* 2026-08-03: onClick 이 없어 눌러도 아무 일이 없던 '설정 가이드' 버튼 제거.
            가이드 내용은 아래 '설정 가이드' 카드에 그대로 있다.
        <button className="flex items-center gap-2 h-[42px] px-[18px] border border-[#e0dccf] rounded-[10px] bg-white text-[13px] font-semibold text-[#4a483f] cursor-pointer hover:bg-[#f3f1ea]">
          <Icon name="guide" />
          설정 가이드
        </button> */}
      </div>

      {/* tabs */}
      <TabsUnderline
        tabs={settingsTabLabels.map((label) => ({ key: label, label }))}
        value={setTab}
        onChange={setSetTab}
        className="border-b border-card mb-5"
      />

      {setTab === '연동 서비스' ? (
        <JobApiSettings
          value={jobParams}
          saveError={friendlyError(saveSettings.error)}
          saving={saveSettings.isPending}
          onChange={(next) => {
            setJobParams(next)
            persist(settings, genOpts, next)
          }}
        />
      ) : setTab !== '생성 파라미터' ? (
        <div className="flex flex-col items-center justify-center gap-4 py-[80px] text-center">
          <div className="w-[72px] h-[72px] rounded-[16px] bg-[#eef1e9] grid place-items-center text-[#5a7a5f]">
            <Icon name="gear" />
          </div>
          <div className="text-2xl font-extrabold text-heading">{setTab}</div>
          <div className="text-sm text-muted max-w-[340px] leading-[1.6]">
            이 탭은 준비 중입니다.
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-[minmax(0,1fr)_292px] gap-[18px] items-start">
          {/* col1 — 실제로 EF 에 전달되는 값만 */}
          <div className="flex flex-col gap-[18px] min-w-0">
            <Section className="p-5">
              <div className="flex items-baseline gap-2 mb-[6px]">
                <h2 className="m-0 text-base font-bold text-heading">생성 파라미터</h2>
                <span className="text-[11.5px] text-[#8a877d]">
                  사용 모델 Solar Pro 3 (Upstage)
                </span>
              </div>
              <p className="mt-0 mb-[18px] text-[11.5px] text-[#8a877d] leading-[1.6]">
                여기서 바꾼 값은 <b>매칭/자소서</b> 화면의 근거 카드 매칭과 AI 초안 생성에 바로
                반영됩니다. 저장은 자동입니다.
              </p>
              <div className="flex flex-col gap-5">
                {/* 2026-08-03: `applies` 가 있는 값만 그린다 — 최대 출력 길이·반복 패널티는
                    저장만 되고 읽는 곳이 없어(EF6 는 문항 분량에서 토큰을 계산한다) 내렸다.
                    원본: {paramDefs.map((p) => ( … ))} */}
                {paramDefs
                  .filter((p) => !!p.applies)
                  .map((p) => (
                    <div key={p.key}>
                      <Slider
                        label={p.label}
                        sub={p.sub}
                        value={settings[p.key]}
                        display={fmt(p.key, settings[p.key])}
                        min={p.min}
                        max={p.max}
                        step={p.step}
                        ticks={p.ticks}
                        hint={p.hint}
                        onChange={(v) => {
                          const next = { ...settings, [p.key]: v }
                          setSettings(next)
                          persist(next, genOpts, jobParams)
                        }}
                      />
                      <div className="mt-[6px] text-[10.5px] text-[#a8a599]">
                        반영되는 곳: {p.applies}
                      </div>
                    </div>
                  ))}
              </div>
              {saveSettings.isPending && (
                <div className="mt-4 text-[11.5px] text-[#8a877d]">저장 중...</div>
              )}
              {saveSettings.error && (
                <div className="mt-4 px-3 py-2 rounded-[9px] bg-[#fdf0ec] border border-[#f0d5cc] text-[12px] text-[#a4442c]">
                  {friendlyError(saveSettings.error)}
                </div>
              )}
            </Section>
          </div>

          {/* col2 */}
          <div className="flex flex-col gap-[18px] min-w-0">
            {/* 설정 가이드 */}
            <Section className="p-[18px]">
              <h2 className="m-0 mb-4 text-[15px] font-bold text-heading">
                설정 가이드
              </h2>
              <div className="flex flex-col gap-4">
                {guideItems.map((g) => (
                  <div key={g.title} className="flex gap-[11px]">
                    <span className="w-[30px] h-[30px] flex-none rounded-[8px] bg-[#f1f4ee] grid place-items-center text-[#5a7a5f]">
                      <Icon name={g.icon} />
                    </span>
                    <div className="min-w-0">
                      <div className="text-[13px] font-bold text-heading mb-1">
                        {g.title}
                      </div>
                      <div className="text-[11px] text-muted leading-[1.5]">{g.l1}</div>
                      <div className="text-[11px] text-[#9a978d] leading-[1.5]">{g.l2}</div>
                    </div>
                  </div>
                ))}
              </div>
            </Section>

            {/* 현재 설정 요약 */}
            <Section className="p-[18px]">
              <h2 className="m-0 mb-[14px] text-[15px] font-bold text-heading">
                현재 설정 요약
              </h2>
              <div className="flex flex-col gap-[11px]">
                {summaryRows.map((s) => (
                  <div key={s.k} className="flex justify-between text-[12.5px]">
                    <span className="text-[#8a877d]">{s.k}</span>
                    <span className="text-[#3a3830] font-bold">{s.v}</span>
                  </div>
                ))}
              </div>
            </Section>
          </div>
        </div>
      )}
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────
// 2026-08-03 이전 '설정' 탭 원본(전부 목업이라 화면에서 내렸다).
// 지운 이유: 모델 선택·모델 비교·프롬프트 관리(v2.3/작성자 등 가짜 값)·테스트 실행·
// 도움말 링크(href='#')·설정 초기화는 모두 onClick 이 없었고, 생성 옵션 6종과
// 최대 토큰·반복 패널티는 rd_settings 에 저장만 되고 읽는 곳이 없었다.
// 되살릴 때 아래 주석을 풀어 쓴다.
//
//       ) : setTab !== '설정' ? (
//         <div className="flex flex-col items-center justify-center gap-4 py-[80px] text-center">
//           <div className="w-[72px] h-[72px] rounded-[16px] bg-[#eef1e9] grid place-items-center text-[#5a7a5f]">
//             <Icon name="gear" />
//           </div>
//           <div className="text-2xl font-extrabold text-heading">{setTab}</div>
//           <div className="text-sm text-muted max-w-[340px] leading-[1.6]">
//             이 탭은 준비 중입니다.
//           </div>
//         </div>
//       ) : (
//         <div className="grid grid-cols-[minmax(0,1.35fr)_minmax(0,1.1fr)_292px] gap-[18px] items-start">
//           {/* col1 */}
//           <div className="flex flex-col gap-[18px] min-w-0">
//             {/* 모델 설정 */}
//             <Section className="p-5">
//               <h2 className="m-0 mb-[14px] text-base font-bold text-heading">
//                 모델 설정
//               </h2>
//               <div className="text-xs font-semibold text-[#8a877d] mb-2">
//                 사용 모델
//               </div>
//               <div className="flex gap-[10px]">
//                 <button className="flex-1 flex items-center justify-between h-[46px] px-[15px] border border-[#e0dccf] rounded-[10px] bg-white cursor-pointer hover:bg-[#faf9f4]">
//                   <span className="flex items-center gap-2 text-[13.5px] font-semibold text-heading">
//                     Solar Pro 3 (Upstage)
//                     <span className="text-[10px] font-bold text-brand bg-[#eef2e8] px-[7px] py-[2px] rounded-[5px]">
//                       추천
//                     </span>
//                   </span>
//                   <span className="text-[#a8a599] flex">
//                     <Icon name="chevDown" />
//                   </span>
//                 </button>
//                 <button className="flex items-center gap-[6px] h-[46px] px-4 border border-[#e0dccf] rounded-[10px] bg-white text-[12.5px] font-semibold text-[#5a5647] cursor-pointer hover:bg-[#f3f1ea]">
//                   <Icon name="compare" />
//                   모델 비교
//                 </button>
//               </div>
//               <div className="text-[11.5px] text-[#8a877d] mt-[10px]">
//                 한국어 이해도와 긴 문서 처리 성능이 우수합니다.
//               </div>
//             </Section>
//
//             {/* 생성 파라미터 */}
//             <Section className="p-5">
//               <h2 className="m-0 mb-[18px] text-base font-bold text-heading">
//                 생성 파라미터
//               </h2>
//               <div className="flex flex-col gap-5">
//                 {paramDefs.map((p) => (
//                   <Slider
//                     key={p.key}
//                     label={p.label}
//                     sub={p.sub}
//                     value={settings[p.key]}
//                     display={fmt(p.key, settings[p.key])}
//                     min={p.min}
//                     max={p.max}
//                     step={p.step}
//                     ticks={p.ticks}
//                     hint={p.hint}
//                     onChange={(v) => {
//                       const next = { ...settings, [p.key]: v }
//                       setSettings(next)
//                       persist(next, genOpts, jobParams)
//                     }}
//                   />
//                 ))}
//               </div>
//             </Section>
//
//             {/* 생성 옵션 */}
//             <Section className="p-5">
//               <h2 className="m-0 mb-4 text-base font-bold text-heading">
//                 생성 옵션
//               </h2>
//               <div className="grid grid-cols-2 gap-y-4 gap-x-6">
//                 {genOptDefs.map((o, i) => (
//                   <div key={o.label} className="flex items-start gap-3">
//                     <div className="flex-1 min-w-0">
//                       <div className="text-[13px] font-bold text-heading">
//                         {o.label}
//                       </div>
//                       <div className="text-[10.5px] text-[#9a978d] mt-[3px] leading-[1.4]">
//                         {o.desc}
//                       </div>
//                     </div>
//                     <Toggle
//                       on={genOpts[i]}
//                       onClick={() => {
//                         const next = genOpts.map((v, j) => (j === i ? !v : v))
//                         setGenOpts(next)
//                         persist(settings, next, jobParams)
//                       }}
//                     />
//                   </div>
//                 ))}
//               </div>
//             </Section>
//           </div>
//
//           {/* col2 */}
//           <div className="flex flex-col gap-[18px] min-w-0">
//             {/* 프롬프트 관리 */}
//             <Section className="p-5">
//               <div className="flex items-center justify-between mb-[14px]">
//                 <h2 className="m-0 text-base font-bold text-heading">
//                   프롬프트 관리
//                 </h2>
//                 <button className="h-8 px-3 border border-[#e0dccf] rounded-[8px] bg-white text-xs font-semibold text-[#5a5647] cursor-pointer hover:bg-[#f3f1ea]">
//                   버전 관리
//                 </button>
//               </div>
//               <div className="text-xs font-semibold text-[#8a877d] mb-2">
//                 사용 중인 프롬프트
//               </div>
//               <button className="flex items-center justify-between w-full h-[46px] px-[15px] border border-[#e0dccf] rounded-[10px] bg-white cursor-pointer mb-2 hover:bg-[#faf9f4]">
//                 <span className="flex items-center gap-2 text-[13px] font-semibold text-heading">
//                   자기소개서 생성 프롬프트 v2.3
//                   <span className="text-[10px] font-bold text-brand bg-[#eef2e8] px-[7px] py-[2px] rounded-[5px]">
//                     활성
//                   </span>
//                 </span>
//                 <span className="text-[#a8a599] flex">
//                   <Icon name="chevDown" />
//                 </span>
//               </button>
//               <div className="text-[11px] text-[#9a978d] mb-[14px]">
//                 최종 수정: 2024.07.10 14:22 · 작성자: 김이력님
//               </div>
//               <div className="flex gap-[9px] mb-[14px]">
//                 <button className="flex items-center gap-[6px] h-10 px-4 rounded-[9px] bg-brand text-white text-[12.5px] font-bold cursor-pointer hover:bg-brand-dark">
//                   <Icon name="pen" />
//                   편집하기
//                 </button>
//                 <button className="flex items-center gap-[6px] h-10 px-4 border border-[#e0dccf] rounded-[9px] bg-white text-[12.5px] font-semibold text-[#5a5647] cursor-pointer hover:bg-[#f3f1ea]">
//                   새 버전 저장
//                 </button>
//               </div>
//               <div className="border border-card rounded-[11px] overflow-hidden">
//                 <div className="flex items-center justify-between px-[14px] py-[11px] bg-[#faf9f4] border-b border-[#f0eee6]">
//                   <span className="text-[12.5px] font-bold text-heading">
//                     프롬프트 미리보기
//                   </span>
//                   <span className="text-[#a8a599] flex">
//                     <Icon name="chevDown" />
//                   </span>
//                 </div>
//                 <div className="px-[14px] py-3 font-mono">
//                   {promptLines.map((text, i) => (
//                     <div
//                       key={i}
//                       className="flex gap-3 text-[11.5px] leading-[1.7]"
//                     >
//                       <span className="text-[#c4c1b5] w-3 text-right flex-none">
//                         {i + 1}
//                       </span>
//                       <span className="text-[#4a483f]">{text}</span>
//                     </div>
//                   ))}
//                 </div>
//               </div>
//             </Section>
//
//             {/* 테스트 실행 */}
//             <Section className="p-5">
//               <h2 className="m-0 mb-[14px] text-base font-bold text-heading">
//                 테스트 실행
//               </h2>
//               <div className="text-xs font-semibold text-[#8a877d] mb-2">
//                 공고 또는 질문 입력
//               </div>
//               <div className="relative mb-4">
//                 <textarea
//                   placeholder="예) 삼성SDS 클라우드 개발자 직무의 지원 동기를 작성해주세요."
//                   className="w-full h-[88px] resize-none border border-[#e0dccf] rounded-[10px] px-[14px] py-3 text-[12.5px] text-[#3a3830] outline-none leading-[1.6] focus:border-brand"
//                 />
//                 <span className="absolute right-3 bottom-[10px] text-[10.5px] text-[#b3b0a5]">
//                   0 / 500
//                 </span>
//               </div>
//               <div className="flex items-center justify-between mb-[10px]">
//                 <span className="text-xs font-semibold text-[#8a877d]">
//                   참고할 경험카드 (선택)
//                 </span>
//                 <button className="h-[30px] px-3 border border-[#e0dccf] rounded-[8px] bg-white text-[11.5px] font-semibold text-[#5a5647] cursor-pointer hover:bg-[#f3f1ea]">
//                   카드 선택
//                 </button>
//               </div>
//               <div className="flex flex-wrap gap-2 mb-4">
//                 {testChips.map((c) => (
//                   <span
//                     key={c}
//                     className="flex items-center gap-[6px] text-[11.5px] font-semibold text-brand bg-[#eef2e8] border border-[#d7e0cd] px-[10px] py-[5px] rounded-[8px]"
//                   >
//                     {c}
//                     <span className="text-[#7c9b7f] cursor-pointer text-[13px]">
//                       ×
//                     </span>
//                   </span>
//                 ))}
//               </div>
//               <button className="flex items-center justify-center gap-[7px] w-full h-[46px] rounded-[10px] bg-brand text-white text-sm font-bold cursor-pointer hover:bg-brand-dark">
//                 <Icon name="wand" />
//                 테스트 실행
//               </button>
//             </Section>
//           </div>
//
//           {/* col3 */}
//           <div className="flex flex-col gap-[18px] min-w-0">
//             {/* 설정 가이드 */}
//             <Section className="p-[18px]">
//               <h2 className="m-0 mb-4 text-[15px] font-bold text-heading">
//                 설정 가이드
//               </h2>
//               <div className="flex flex-col gap-4">
//                 {guideItems.map((g) => (
//                   <div key={g.title} className="flex gap-[11px]">
//                     <span className="w-[30px] h-[30px] flex-none rounded-[8px] bg-[#f1f4ee] grid place-items-center text-[#5a7a5f]">
//                       <Icon name={g.icon} />
//                     </span>
//                     <div className="min-w-0">
//                       <div className="text-[13px] font-bold text-heading mb-1">
//                         {g.title}
//                       </div>
//                       <div className="text-[11px] text-muted leading-[1.5]">
//                         {g.l1}
//                       </div>
//                       <div className="text-[11px] text-[#9a978d] leading-[1.5]">
//                         {g.l2}
//                       </div>
//                     </div>
//                   </div>
//                 ))}
//               </div>
//             </Section>
//
//             {/* 도움말 */}
//             <Section className="p-[18px]">
//               <h2 className="m-0 mb-[14px] text-[15px] font-bold text-heading">
//                 도움말
//               </h2>
//               <div className="flex flex-col gap-[13px]">
//                 {helpLinks.map((h) => (
//                   <a
//                     key={h.label}
//                     href="#"
//                     className="flex items-center gap-[10px] text-[12.5px] font-semibold text-[#4a483f] no-underline"
//                   >
//                     <span className="text-[#7c9b7f] flex">
//                       <Icon name={h.icon} />
//                     </span>
//                     {h.label}
//                   </a>
//                 ))}
//               </div>
//             </Section>
//
//             {/* 현재 설정 요약 */}
//             <Section className="p-[18px]">
//               <h2 className="m-0 mb-[14px] text-[15px] font-bold text-heading">
//                 현재 설정 요약
//               </h2>
//               <div className="flex flex-col gap-[11px] mb-4">
//                 {summaryRows.map((s) => (
//                   <div
//                     key={s.k}
//                     className="flex justify-between text-[12.5px]"
//                   >
//                     <span className="text-[#8a877d]">{s.k}</span>
//                     <span className="text-[#3a3830] font-bold">{s.v}</span>
//                   </div>
//                 ))}
//               </div>
//               <button className="flex items-center justify-center gap-[7px] w-full h-10 border border-[#e0dccf] rounded-[10px] bg-white text-[12.5px] font-semibold text-[#5a5647] cursor-pointer hover:bg-[#f3f1ea]">
//                 <Icon name="reset" />
//                 설정 초기화
//               </button>
//             </Section>
//           </div>
//         </div>
//
