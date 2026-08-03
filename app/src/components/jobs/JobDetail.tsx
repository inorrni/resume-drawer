import { useEffect, useState } from 'react'
import { Icon } from '@/lib/icons'
import { Section } from '@/components/ui/Section'
import {
  attachmentObjectUrl,
  downloadAttachment,
  downloadAttachmentsAsZip,
} from '@/api/attachment'
import { JobMemos } from './JobMemos'
import type { Job } from '@/types/domain'

// 공고 상세 — ALIO `detail.do` 원본(rd_jobs.detail)을 사람이 읽는 형태로 편다.
//
// 목록조회(list.do)에는 files·steps 가 빈 배열로만 오고, 지원자격·전형절차·결격사유도 없다.
// 그래서 수집(EF3) 때 상세를 함께 저장해 두고 여기서 꺼내 쓴다.
// 필드 이름·설명은 정본 명세를 따랐다: docs/resources/api명세/재정경제부 공공기관 채용정보 조회 서비스 api.md

/** 명세 예시가 빈 값을 `{}` 로 표기한다 — 문자열·숫자만 값으로 인정한다. */
function txt(v: unknown): string | null {
  if (typeof v === 'string') return v.trim() || null
  if (typeof v === 'number') return String(v)
  return null
}

/** "20260815" → "2026.08.15" */
function ymd(v: unknown): string | null {
  const s = txt(v)
  if (!s) return null
  return /^\d{8}$/.test(s) ? `${s.slice(0, 4)}.${s.slice(4, 6)}.${s.slice(6, 8)}` : s
}

/** rd_jobs.collected_at(ISO) → "2026.07.29 01:13". 수동 추가 공고에선 사실상 등록일이다. */
function collectedAt(v: string | null): string | null {
  if (!v) return null
  const d = new Date(v)
  if (Number.isNaN(d.getTime())) return null
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}.${p(d.getMonth() + 1)}.${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}

interface FileRow {
  atchFileNm?: unknown
  url?: unknown
  atchFileType?: unknown
  recrutAtchFileNo?: unknown
}

/** 첨부파일 유형 코드(명세) — 무엇이 중요한 파일인지 보이게 한다. */
const FILE_TYPE: Record<string, string> = {
  A: '공고문',
  B: '입사지원서',
  C: '직무기술서',
  Z: '기타',
}

const isPdf = (f: FileRow) => /\.pdf$/i.test(String(f.atchFileNm ?? ''))

/** 화면에 띄울 공고문 PDF 를 고른다. `atchFileType 'A'`(공고문) 우선, PDF 만 대상. */
function pickNoticePdf(files: FileRow[]): FileRow | null {
  return files.find((f) => f.atchFileType === 'A' && isPdf(f)) ?? files.find(isPdf) ?? null
}

/** 첨부 목록 정렬 — 공고문(A)을 맨 위로, 그 외는 원래 순서(sortNo)를 지킨다. */
function orderFiles(files: FileRow[]): FileRow[] {
  const rank = (f: FileRow) => (f.atchFileType === 'A' ? 0 : 1)
  return files
    .map((f, i) => ({ f, i }))
    .sort((a, b) => rank(a.f) - rank(b.f) || a.i - b.i)
    .map(({ f }) => f)
}

/**
 * 직링크로 받아지는가.
 * `opendata.alio.go.kr` 는 **Referer 검사**로 외부에서 온 다운로드를 302(홈)로 튕긴다(실측 2026-07-28).
 * 브라우저는 Referer 를 위조할 수 없으니 EF 프록시(fetch-attachment)로 받아야 한다.
 * `www.alio.go.kr`(공고문 PDF)은 검사가 없어 직링크로도 받아진다.
 */
function needsProxy(url: string | null): boolean {
  return !url || !/^https:\/\/www\.alio\.go\.kr\//.test(url)
}

function Field({ label, value }: { label: string; value: string | null }) {
  if (!value) return null
  return (
    <div className="min-w-0">
      <div className="text-[11px] font-bold text-[#a8a599] mb-[3px]">{label}</div>
      <div className="text-[12.5px] text-[#3a3830] leading-[1.55] break-words">{value}</div>
    </div>
  )
}

/** 긴 서술 필드(지원자격·전형절차·결격사유). 원문 줄바꿈을 살린다. */
function Para({ label, value }: { label: string; value: string | null }) {
  if (!value) return null
  return (
    <div className="mb-4 last:mb-0">
      <div className="text-[12.5px] font-bold text-heading mb-[6px]">{label}</div>
      <div className="text-[12.5px] text-[#4a483f] leading-[1.75] whitespace-pre-wrap break-words">
        {value}
      </div>
    </div>
  )
}

export function JobDetail({ job, onBack }: { job: Job; onBack: () => void }) {
  const d = (job.detail ?? {}) as Record<string, unknown>
  const hasDetail = Object.keys(d).length > 0
  const files: FileRow[] = Array.isArray(d.files) ? (d.files as FileRow[]) : []
  const req = job.requirements ?? {}
  const list = (k: string): string[] => {
    const v = (req as Record<string, unknown>)[k]
    return Array.isArray(v) ? (v.filter((x) => typeof x === 'string') as string[]) : []
  }

  const dday = txt(d.decimalDay)
  const period = [ymd(d.pbancBgngYmd), ymd(d.pbancEndYmd)].filter(Boolean).join(' ~ ')

  const notice = pickNoticePdf(files)

  // 공고문 PDF 뷰어 — 직링크는 Content-Disposition: attachment 라 iframe 에서 다운로드가 되어버린다.
  // 프록시로 받아 blob: URL 로 띄운다(브라우저 내장 뷰어 사용).
  //
  // PDF 첨부가 여러 개인 공고가 있다(공고문 + 별표 + 직무기술서 등) → 골라서 볼 수 있게 한다.
  // 기본 선택은 공고문(A). 선택이 바뀌면 이전 blob 은 해제하고 새로 받는다.
  const pdfFiles = orderFiles(files).filter(isPdf)
  const defaultNo = notice ? String(notice.recrutAtchFileNo ?? '') : ''
  const [pickedNo, setPickedNo] = useState(defaultNo)
  // 다른 공고로 이동하면 선택을 그 공고의 기본값으로 되돌린다.
  useEffect(() => setPickedNo(defaultNo), [defaultNo])
  const noticeNo = pdfFiles.some((f) => String(f.recrutAtchFileNo ?? '') === pickedNo)
    ? pickedNo
    : defaultNo
  const pickedFile = pdfFiles.find((f) => String(f.recrutAtchFileNo ?? '') === noticeNo) ?? notice

  const [pdf, setPdf] = useState<{ url: string | null; loading: boolean; error: string | null }>({
    url: null,
    loading: false,
    error: null,
  })
  useEffect(() => {
    if (!noticeNo) return
    let url: string | null = null
    let alive = true
    setPdf({ url: null, loading: true, error: null })
    attachmentObjectUrl(job.id, noticeNo)
      .then((u) => {
        url = u
        if (alive) setPdf({ url: u, loading: false, error: null })
        else URL.revokeObjectURL(u) // 이미 떠난 화면이면 즉시 해제
      })
      .catch((e) => {
        if (alive)
          setPdf({
            url: null,
            loading: false,
            error: e instanceof Error ? e.message : '공고문을 불러오지 못했어요.',
          })
      })
    // 970KB 짜리가 메모리에 남지 않게 화면을 떠날 때 해제한다.
    return () => {
      alive = false
      if (url) URL.revokeObjectURL(url)
    }
  }, [job.id, noticeNo])

  // 프록시 다운로드 진행/실패 상태(파일 단위).
  const [dl, setDl] = useState<{ no: string | null; error: string | null }>({
    no: null,
    error: null,
  })
  const onProxyDownload = async (f: FileRow) => {
    const no = String(f.recrutAtchFileNo ?? '')
    setDl({ no, error: null })
    try {
      await downloadAttachment(job.id, no, String(f.atchFileNm ?? 'attachment'))
      setDl({ no: null, error: null })
    } catch (e) {
      setDl({ no: null, error: e instanceof Error ? e.message : '첨부파일을 받지 못했어요.' })
    }
  }

  // 전체 다운로드 — 파일을 하나씩 저장시키면 브라우저가 뒤쪽을 차단하기도 하고 정리도 번거롭다.
  // **zip 하나(`<기관명>첨부파일.zip`)로 묶어** 내려준다. 받기는 순차(프록시 EF 부담).
  const [all, setAll] = useState<{
    busy: boolean
    done: number
    total: number
    failed: string[]
    error: string | null
  }>({ busy: false, done: 0, total: 0, failed: [], error: null })
  const onDownloadAll = async () => {
    const targets = orderFiles(files)
      .filter((f) => f.recrutAtchFileNo != null)
      .map((f) => ({
        fileNo: String(f.recrutAtchFileNo),
        name: String(f.atchFileNm ?? 'attachment'),
      }))
    setAll({ busy: true, done: 0, total: targets.length, failed: [], error: null })
    try {
      const r = await downloadAttachmentsAsZip(
        job.id,
        targets,
        // 기관명이 없으면(직접 추가·데모 공고) 파일명이 "첨부파일.zip" 이 된다.
        txt(d.instNm) ?? job.company ?? '공고',
        (done, total) => setAll((s) => ({ ...s, done, total })),
      )
      setAll({ busy: false, done: r.zipped, total: targets.length, failed: r.failed, error: null })
    } catch (e) {
      setAll({
        busy: false,
        done: 0,
        total: targets.length,
        failed: [],
        error: e instanceof Error ? e.message : '전체 다운로드에 실패했어요.',
      })
    }
  }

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
              {job.company ?? '기관 미상'}
              {txt(d.recrutSeNm) && ` · ${txt(d.recrutSeNm)}`}
              {job.location_text && ` · ${job.location_text}`}
            </p>
          </div>
          <div className="flex items-center gap-[10px] flex-none">
            {dday && (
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

      {!hasDetail && (
        <div className="mb-4 px-4 py-3 rounded-[10px] bg-[#faf6ea] border border-[#ece2c8] text-[12.5px] text-[#8a6d2c] leading-[1.6]">
          이 공고에는 저장된 상세 응답이 없습니다. 상세조회가 붙기 전에 수집됐거나(직접 추가·데모
          공고), 수집 당시 상세 API 호출이 실패한 경우입니다. “지금 수집”으로 다시 받아오면 채워집니다.
        </div>
      )}

      <div className="flex flex-col gap-4 min-w-0">
          {/* 메모 — 날짜를 넣으면 홈 캘린더에 함께 뜬다(2026-08-03 요청) */}
          <JobMemos job={job} />

          {/* 요약 */}
          <Section className="p-5">
            <h2 className="m-0 mb-4 text-[16px] font-bold text-heading">채용 개요</h2>
            <div className="grid grid-cols-3 gap-x-4 gap-y-[14px]">
              <Field label="채용구분" value={txt(d.recrutSeNm)} />
              <Field label="채용인원" value={txt(d.recrutNope)} />
              <Field
                label="고용형태"
                value={txt(d.hireTypeNmLst) ?? (list('hire_types').join(', ') || null)}
              />
              <Field label="학력조건" value={txt(d.acbgCondNmLst)} />
              <Field label="근무지역" value={txt(d.workRgnNmLst) ?? job.location_text} />
              {/* 수동으로 추가한 공고는 detail 이 {} 라 ALIO 필드가 전부 빈다 → rd_jobs 컬럼으로 대체한다
                  (2026-07-29 요청). 아래 출처·수집일도 같은 이유로 추가. */}
              <Field
                label="NCS 직무분류"
                value={txt(d.ncsCdNmLst) ?? (list('keywords').join(', ') || null)}
              />
              <Field label="출처" value={job.source} />
              <Field label="수집·등록일" value={collectedAt(job.collected_at)} />
              <Field label="접수기간" value={period || null} />
              <Field label="마감일" value={job.deadline} />
              <Field
                label="진행여부"
                value={txt(d.ongoingYn) === 'Y' ? '진행 중' : txt(d.ongoingYn) === 'N' ? '종료' : null}
              />
              <Field
                label="대체인력"
                value={txt(d.replmprYn) === 'Y' ? '대체인력 채용' : null}
              />
              <Field label="기관명" value={txt(d.instNm) ?? job.company} />
              <Field label="공시일련번호" value={txt(d.recrutPblntSn) ?? job.external_id} />
            </div>
          </Section>

          {/* 요구스킬 — '공고 추가' 폼과 캡처에서 넣은 값(requirements.skills). ALIO 는 주지 않는다.
              수동 추가 공고가 상세에서 텅 비어 보이던 원인 중 하나라 항목으로 추가했다(2026-07-29 요청). */}
          {list('skills').length > 0 && (
            <Section className="p-5">
              <div className="flex items-baseline gap-2 mb-3">
                <h2 className="m-0 text-[16px] font-bold text-heading">요구스킬</h2>
                <span className="text-[11.5px] text-[#8a877d]">{list('skills').length}개</span>
              </div>
              <div className="flex flex-wrap gap-[6px]">
                {list('skills').map((s) => (
                  <span
                    key={s}
                    className="text-[11.5px] font-semibold text-brand bg-[#eef2e8] border border-[#d7e0cd] px-[10px] py-[4px] rounded-[12px]"
                  >
                    {s}
                  </span>
                ))}
              </div>
            </Section>
          )}

          {/* 전형단계 제목 — 세부 직무가 적히는 자리(우측 컬럼에서 여기로 옮겼다). */}
          {job.job_titles?.length ? (
            <Section className="p-5">
              <div className="flex items-baseline gap-2 mb-3">
                <h2 className="m-0 text-[16px] font-bold text-heading">전형단계 제목</h2>
                <span className="text-[11.5px] text-[#8a877d]">
                  단계 제목에 세부 직무가 적힙니다 (예: 보훈특별(ICT-전산))
                </span>
              </div>
              <div className="flex flex-wrap gap-[6px]">
                {job.job_titles.map((t) => (
                  <span
                    key={t}
                    className="text-[11.5px] font-semibold text-[#5a5647] bg-[#f3f1ea] px-[10px] py-[4px] rounded-[12px]"
                  >
                    {t}
                  </span>
                ))}
              </div>
            </Section>
          ) : null}

        <div className="grid grid-cols-2 gap-4 items-start">
          {/* 좌: 공고가 요구하는 조건(읽는 순서대로 세로) */}
          <div className="flex flex-col gap-4 min-w-0">
          {/* 서술 필드 — 항목마다 레이아웃을 나눠 **세로로** 쌓는다(좌측 컬럼).
              전형절차 방법·결격사유 레이아웃은 제거했다(2026-07-29 요청) — 원문 아래에 주석으로 남긴다.
              둘 다 원문 그대로의 장문이라 화면을 길게 밀어내고, 첨부 공고문에도 같은 내용이 있다. */}
          {(txt(d.aplyQlfcCn) || txt(d.prefCn) || txt(d.prefCondCn)) && (
            <div className="flex flex-col gap-4 min-w-0">
              {txt(d.aplyQlfcCn) && (
                <Section className="p-5">
                  <Para label="지원자격" value={txt(d.aplyQlfcCn)} />
                </Section>
              )}
              {(txt(d.prefCn) || txt(d.prefCondCn)) && (
                <Section className="p-5">
                  <Para label="우대내용" value={txt(d.prefCn)} />
                  <Para label="우대조건" value={txt(d.prefCondCn)} />
                </Section>
              )}
              {/* 되살릴 때: 위 조건식에 || txt(d.scrnprcdrMthdExpln) || txt(d.disqlfcRsn) 를 되돌리고
                  {txt(d.scrnprcdrMthdExpln) && (
                    <Section className="p-5">
                      <Para label="전형절차 방법" value={txt(d.scrnprcdrMthdExpln)} />
                    </Section>
                  )}
                  {txt(d.disqlfcRsn) && (
                    <Section className="p-5">
                      <Para label="결격사유" value={txt(d.disqlfcRsn)} />
                    </Section>
                  )} */}
            </div>
          )}

          </div>

          {/* 우: 원문 자료(첨부 → 공고문 뷰어) */}
          <div className="flex flex-col gap-4 min-w-0">
          {/* 첨부파일 — 직무기술서가 여기에 붙는 공고가 많다 */}
          <Section className="p-5">
            <div className="flex items-center justify-between gap-3 mb-3">
              <h2 className="m-0 text-[16px] font-bold text-heading">첨부파일</h2>
              {files.length > 1 && (
                <button
                  onClick={onDownloadAll}
                  disabled={all.busy}
                  title="첨부파일 전체 다운로드"
                  className="flex items-center gap-[6px] h-8 px-3 rounded-[9px] border border-[#e0dccf] bg-white text-[12px] font-semibold text-[#5a5647] cursor-pointer hover:bg-[#f3f1ea] disabled:opacity-60 disabled:cursor-default"
                >
                  <Icon name="download" />
                  {all.busy ? `압축 중… ${all.done}/${all.total}` : 'ZIP으로 전체 다운로드'}
                </button>
              )}
            </div>
            {files.length ? (
              <div className="flex flex-col gap-[6px]">
                {/* 공고문(A)이 가장 중요한 파일이라 맨 위로 올린다. */}
                {orderFiles(files).map((f, i) => {
                  const name = txt(f.atchFileNm) ?? `첨부파일 ${i + 1}`
                  const url = txt(f.url)
                  const no = txt(f.recrutAtchFileNo)
                  const kind = FILE_TYPE[String(f.atchFileType ?? '')] ?? null

                  // Referer 검사로 직링크가 막히는 호스트는 EF 프록시로 받는다.
                  // (아래 직링크 <a> 는 www.alio.go.kr 처럼 그냥 열리는 첨부용으로 남겨둔다.)
                  if (needsProxy(url) && no)
                    return (
                      <button
                        key={i}
                        onClick={() => onProxyDownload(f)}
                        disabled={dl.no === no}
                        className="flex items-center gap-[8px] px-3 py-[10px] rounded-[9px] border border-[#e6e2d6] bg-white text-[12.5px] text-[#3a3830] text-left cursor-pointer hover:bg-[#f3f1ea] disabled:opacity-60 disabled:cursor-default"
                      >
                        <span className="text-[#7c9b7f] flex flex-none">
                          <Icon name="download" />
                        </span>
                        <span className="min-w-0 break-words">{name}</span>
                        {kind && (
                          <span className="flex-none text-[10.5px] text-[#8a877d]">{kind}</span>
                        )}
                        {/* 프록시 경유는 구현 사정이라 사용자에게 알릴 필요가 없다 — 진행 표시만 남긴다. */}
                        {dl.no === no && (
                          <span className="ml-auto flex-none text-[11px] text-[#a8a599]">
                            받는 중…
                          </span>
                        )}
                      </button>
                    )

                  return url ? (
                    <a
                      key={i}
                      href={url}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center gap-[8px] px-3 py-[10px] rounded-[9px] border border-[#e6e2d6] bg-white text-[12.5px] text-[#3a3830] no-underline hover:bg-[#f3f1ea]"
                    >
                      <span className="text-[#7c9b7f] flex flex-none">
                        <Icon name="download" />
                      </span>
                      <span className="min-w-0 break-words">{name}</span>
                      {kind && (
                        <span className="flex-none text-[10.5px] text-[#8a877d]">{kind}</span>
                      )}
                    </a>
                  ) : (
                    <div
                      key={i}
                      className="px-3 py-[10px] rounded-[9px] border border-[#e6e2d6] text-[12.5px] text-[#8a877d]"
                    >
                      {name} (다운로드 URL 없음)
                    </div>
                  )
                })}
              </div>
            ) : (
              <p className="m-0 text-xs text-[#8a877d]">
                {txt(d.nonatchRsn) ?? '첨부파일이 없습니다.'}
              </p>
            )}
            {dl.error && (
              <p className="mt-3 mb-0 text-[12px] text-[#b4483c] leading-[1.6] break-words">
                {dl.error}
              </p>
            )}
            {/* 전체 다운로드 결과 — 실패를 조용히 넘기지 않는다(어느 파일이 빠졌는지 알려준다). */}
            {!all.busy && (all.error || all.failed.length > 0) && (
              <p className="mt-3 mb-0 text-[12px] text-[#b4483c] leading-[1.6] break-words">
                {all.error ??
                  `zip 에 담지 못한 첨부 ${all.failed.length}건: ${all.failed.join(', ')}`}
              </p>
            )}
          </Section>
          {/* 공고문 원문 PDF — 표(채용분야·전형배점)는 AI 로 옮기지 않고 여기서 직접 보게 한다.
              병합셀 표는 텍스트만으로 행 소속을 복원할 수 없어(2026-07-28 실측) 원문이 정답이다. */}
          {notice && (
            <Section className="p-5">
              <div className="flex items-center justify-between gap-3 mb-3">
                <div className="min-w-0">
                  <h2 className="m-0 text-[16px] font-bold text-heading">공고문 원문</h2>
                  <p className="mt-[6px] mb-0 text-[11.5px] text-[#8a877d] leading-[1.55] break-words">
                    채용분야·인원·연봉, 전형별 배점처럼 <b>표로 된 내용</b>은 여기서 직접 확인하세요.
                  </p>
                </div>
                {pdf.url && (
                  <a
                    href={pdf.url}
                    target="_blank"
                    rel="noreferrer"
                    className="flex-none flex items-center gap-[6px] h-9 px-4 rounded-[9px] border border-[#e0dccf] bg-white text-[12.5px] font-semibold text-[#5a5647] no-underline hover:bg-[#f3f1ea]"
                  >
                    <Icon name="expand" />
                    새 탭에서 크게 보기
                  </a>
                )}
              </div>

              {/* PDF 첨부가 2개 이상이면 골라서 본다. 1개면 굳이 보여주지 않는다. */}
              {pdfFiles.length > 1 && (
                <div className="flex flex-wrap gap-[6px] mb-3">
                  {pdfFiles.map((f, i) => {
                    const no = String(f.recrutAtchFileNo ?? '')
                    const on = no === noticeNo
                    return (
                      <button
                        key={no || i}
                        onClick={() => setPickedNo(no)}
                        className={
                          'flex items-center gap-[6px] h-8 px-3 rounded-[9px] border text-[12px] cursor-pointer max-w-full ' +
                          (on
                            ? 'border-brand bg-[#eef2e8] text-brand font-bold'
                            : 'border-[#e0dccf] bg-white text-[#5a5647] hover:bg-[#f3f1ea]')
                        }
                        title={String(f.atchFileNm ?? '')}
                      >
                        <span className="truncate">{String(f.atchFileNm ?? `PDF ${i + 1}`)}</span>
                        {FILE_TYPE[String(f.atchFileType ?? '')] && (
                          <span className="flex-none text-[10.5px] font-normal text-[#8a877d]">
                            {FILE_TYPE[String(f.atchFileType ?? '')]}
                          </span>
                        )}
                      </button>
                    )
                  })}
                </div>
              )}

              {pdf.loading && (
                <p className="m-0 text-[12px] text-[#8a877d]">
                  {String(pickedFile?.atchFileNm ?? '공고문')} 불러오는 중…
                </p>
              )}
              {pdf.error && (
                <p className="m-0 text-[12px] text-[#b4483c] leading-[1.6] break-words">
                  {pdf.error}
                </p>
              )}
              {pdf.url && (
                <iframe
                  // key: 선택이 바뀌면 iframe 을 새로 만든다(뷰어가 이전 문서를 붙들고 있지 않게).
                  key={noticeNo}
                  src={pdf.url}
                  title="공고문 원문"
                  className="w-full h-[860px] border border-[#e6e2d6] rounded-[9px] bg-[#faf9f4]"
                />
              )}
            </Section>
          )}

          </div>
        </div>

      </div>
    </div>
  )
}
