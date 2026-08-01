import { useMemo, useState } from 'react'
import { Icon } from '@/lib/icons'
import { Section } from '@/components/ui/Section'
import { friendlyError } from '@/lib/friendlyError'
import {
  MULTI_PARAMS,
  SINGLE_PARAMS,
  JOB_FIELD_LABELS,
  MAPPED_FIELDS,
  ATCH_FILE_TYPE,
  AUTO_COLLECT_OPTS,
  ALIO_REQUEST_KEYS,
  defaultJobApiParams,
  type JobApiParams,
} from '@/data/alioCodes'
import {
  collectJobs,
  previewJobApi,
  type CollectPreview,
  type CollectResult,
} from '@/api/collect'

/** 설정값 → ALIO list.do 쿼리스트링(명세 키만, 빈 값 제외). EF3 어댑터와 같은 규칙. */
function toQueryString(p: JobApiParams): string {
  const q = new URLSearchParams({ resultType: 'json' })
  for (const k of ALIO_REQUEST_KEYS) {
    const v = p[k]
    const s = Array.isArray(v) ? v.filter(Boolean).join(',') : String(v ?? '').trim()
    if (s) q.set(k, s)
  }
  q.set('serviceKey', '***')
  return q.toString()
}

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

/** 원본 응답 값 → 화면 문자열. 빈 값은 표시용 기호로. */
function fmtValue(v: unknown): string {
  if (v === null || v === undefined) return '—'
  if (typeof v === 'string') return v.trim() === '' ? '(빈 문자열)' : v
  if (Array.isArray(v)) return v.length === 0 ? '(빈 배열)' : `${v.length}건`
  if (isObj(v)) return Object.keys(v).length === 0 ? '(빈 객체)' : JSON.stringify(v)
  return String(v)
}

/** 응답 객체의 모든 필드를 라벨과 함께 표로. 배열(files/steps)은 따로 펼친다. */
function FieldTable({
  data,
  title,
  note,
}: {
  data: Record<string, unknown>
  title: string
  note?: string
}) {
  const entries = Object.entries(data)
  const arrays = entries.filter(([, v]) => Array.isArray(v) && v.length > 0)
  return (
    <div className="border border-card rounded-[11px] overflow-hidden">
      <div className="flex items-baseline gap-2 px-[14px] py-[11px] bg-[#faf9f4] border-b border-[#f0eee6]">
        <span className="text-[12.5px] font-bold text-heading">{title}</span>
        <span className="text-[11px] text-[#a8a599]">{entries.length}개 필드</span>
        {note && <span className="text-[11px] text-[#a8a599]">· {note}</span>}
      </div>
      <div className="divide-y divide-[#f4f2ea]">
        {entries.map(([k, v]) => (
          <div
            key={k}
            className="grid grid-cols-[132px_minmax(0,1fr)_92px] gap-3 px-[14px] py-2 items-start"
          >
            <div className="min-w-0">
              <div className="text-[11.5px] font-bold text-[#4a483f] truncate" title={k}>
                {JOB_FIELD_LABELS[k] ?? k}
              </div>
              <div className="text-[10px] font-mono text-[#a8a599] truncate">{k}</div>
            </div>
            <div className="min-w-0 text-[11.5px] text-[#3a3830] break-words whitespace-pre-wrap">
              {fmtValue(v)}
            </div>
            <div className="text-right">
              {MAPPED_FIELDS[k] ? (
                <span
                  className="inline-block text-[9.5px] font-bold text-brand bg-[#eef2e8] px-[6px] py-[2px] rounded-[5px]"
                  title={`rd_jobs.${MAPPED_FIELDS[k]} 로 저장됨`}
                >
                  {MAPPED_FIELDS[k]}
                </span>
              ) : (
                <span className="text-[9.5px] text-[#c4c1b5]">미사용</span>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* 배열 필드(첨부파일·전형단계)는 원소별로 다시 펼친다 */}
      {arrays.map(([k, v]) => (
        <div key={`arr-${k}`} className="border-t border-[#f0eee6] px-[14px] py-3 bg-[#fcfbf7]">
          <div className="text-[11.5px] font-bold text-[#4a483f] mb-2">
            {JOB_FIELD_LABELS[k] ?? k}{' '}
            <span className="text-[10px] font-normal text-[#a8a599]">
              ({(v as unknown[]).length}건)
            </span>
          </div>
          <div className="flex flex-col gap-2">
            {(v as unknown[]).map((item, i) => (
              <div
                key={i}
                className="border border-[#eae6da] rounded-lg bg-white px-3 py-2"
              >
                {isObj(item) ? (
                  Object.entries(item).map(([ik, iv]) => (
                    <div key={ik} className="flex gap-2 text-[11px] leading-[1.6]">
                      <span className="w-[120px] flex-none text-[#8a877d]">
                        {JOB_FIELD_LABELS[ik] ?? ik}
                      </span>
                      <span className="min-w-0 text-[#3a3830] break-all">
                        {ik === 'atchFileType'
                          ? `${fmtValue(iv)} (${ATCH_FILE_TYPE[String(iv)] ?? '알 수 없음'})`
                          : fmtValue(iv)}
                      </span>
                    </div>
                  ))
                ) : (
                  <span className="text-[11px]">{fmtValue(item)}</span>
                )}
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

interface Props {
  value: JobApiParams
  onChange: (next: JobApiParams) => void
  /** 설정 저장 실패 메시지 (없으면 저장 정상). */
  saveError?: string | null
  saving?: boolean
}

/** AI 설정 > 연동 서비스 — ALIO 채용 API 조회 파라미터 선택 + 응답 미리보기. */
export function JobApiSettings({ value, onChange, saveError, saving }: Props) {
  const [preview, setPreview] = useState<CollectPreview | null>(null)
  const [collected, setCollected] = useState<CollectResult | null>(null)
  const [busy, setBusy] = useState<'preview' | 'collect' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [showRaw, setShowRaw] = useState(false)

  const qs = useMemo(() => toQueryString(value), [value])
  const set = <K extends keyof JobApiParams>(k: K, v: JobApiParams[K]) =>
    onChange({ ...value, [k]: v })

  const toggleMulti = (k: (typeof MULTI_PARAMS)[number]['key'], code: string) => {
    const cur = value[k]
    set(k, cur.includes(code) ? cur.filter((c) => c !== code) : [...cur, code])
  }

  const run = async (kind: 'preview' | 'collect') => {
    setBusy(kind)
    setError(null)
    try {
      if (kind === 'preview') {
        setPreview(await previewJobApi(value))
        setCollected(null)
      } else {
        setCollected(await collectJobs(value))
      }
    } catch (e) {
      setError(friendlyError(e) || String(e))
    } finally {
      setBusy(null)
    }
  }

  const inputCls =
    'h-9 border border-[#e0dccf] rounded-lg bg-white px-3 text-[12.5px] text-ink outline-none focus:border-brand'

  return (
    <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] gap-[18px] items-start">
      {/* LEFT: 파라미터 선택 */}
      <div className="flex flex-col gap-[18px] min-w-0">
        <Section className="p-5">
          <div className="flex items-baseline gap-2 mb-1">
            <h2 className="m-0 text-base font-bold text-heading">공고 수집 API</h2>
            <span className="text-[11px] text-[#a8a599]">ALIO · 공공기관 채용정보</span>
          </div>
          <p className="mt-1 mb-0 text-[11.5px] text-muted leading-[1.6]">
            재정경제부 공공기관 채용정보 조회서비스(<code className="font-mono">list.do</code>)의
            조회 조건입니다. 선택한 값은 저장되어 공고 수집(EF3) 호출에 그대로 실립니다.
            코드값은 코드정의서 v1.2 기준입니다.
          </p>
          {/* 저장 실패를 조용히 넘기지 않는다 — 컬럼 미생성(PGRST204) 등 */}
          {saveError && (
            <div className="mt-3 px-3 py-2 rounded-lg border border-[#e6c4bc] bg-[#fbf0ec] text-[11.5px] text-[#b0553f] break-words">
              설정을 저장하지 못했어요 — {saveError}
            </div>
          )}
          {!saveError && saving && (
            <div className="mt-3 text-[11px] text-[#8a877d]">저장 중...</div>
          )}
        </Section>

        {/* 자동수집 주기 */}
        <Section className="p-5">
          <h3 className="m-0 mb-1 text-[14px] font-bold text-heading">
            자동수집 주기
          </h3>
          <div className="text-[10.5px] text-[#9a978d] mb-3 leading-[1.5]">
            앱이 열려 있는 동안, 마지막 수집으로부터 이 주기가 지나면 위 조건으로
            자동 수집합니다. 상태는 공고 탐색 상단에 표시됩니다.
          </div>
          <div className="flex flex-wrap gap-[6px]">
            {AUTO_COLLECT_OPTS.map((o) => {
              const on = value.autoCollectHours === o.hours
              return (
                <button
                  key={o.hours}
                  onClick={() => set('autoCollectHours', o.hours)}
                  className="px-[12px] py-[6px] rounded-[8px] text-[12px] font-semibold cursor-pointer border"
                  style={{
                    borderColor: on ? '#3a5a40' : '#e6e2d6',
                    background: on ? '#3a5a40' : '#fff',
                    color: on ? '#fff' : '#5a5647',
                  }}
                >
                  {o.label}
                </button>
              )
            })}
          </div>
        </Section>

        {/* 다중선택 */}
        {MULTI_PARAMS.map((p) => (
          <Section key={p.key} className="p-5">
            <div className="flex items-baseline justify-between mb-1">
              <h3 className="m-0 text-[14px] font-bold text-heading">{p.label}</h3>
              <span className="text-[11px] text-[#a8a599]">
                {value[p.key].length > 0 ? `${value[p.key].length}개 선택` : '전체'}
              </span>
            </div>
            <div className="text-[10.5px] text-[#9a978d] mb-3">{p.hint}</div>
            <div className="flex flex-wrap gap-[6px]">
              {p.options.map((o) => {
                const on = value[p.key].includes(o.code)
                return (
                  <button
                    key={o.code}
                    onClick={() => toggleMulti(p.key, o.code)}
                    title={o.code}
                    className="px-[10px] py-[5px] rounded-[8px] text-[11.5px] font-semibold cursor-pointer border"
                    style={{
                      borderColor: on ? '#3a5a40' : '#e6e2d6',
                      background: on ? '#3a5a40' : '#fff',
                      color: on ? '#fff' : '#5a5647',
                    }}
                  >
                    {o.label}
                  </button>
                )
              })}
            </div>
            {value[p.key].length > 0 && (
              <button
                onClick={() => set(p.key, [])}
                className="mt-3 text-[11px] text-[#8a877d] underline cursor-pointer bg-transparent border-none p-0"
              >
                선택 해제
              </button>
            )}
          </Section>
        ))}

        {/* 단일선택 + 자유입력 */}
        <Section className="p-5">
          <h3 className="m-0 mb-4 text-[14px] font-bold text-heading">기타 조건</h3>
          <div className="grid grid-cols-2 gap-x-4 gap-y-[14px]">
            {SINGLE_PARAMS.map((p) => (
              <label key={p.key} className="flex flex-col gap-[6px] min-w-0">
                <span className="text-[11.5px] font-semibold text-[#5a5647]">
                  {p.label}
                </span>
                <select
                  value={value[p.key]}
                  onChange={(e) => set(p.key, e.target.value)}
                  className={`${inputCls} cursor-pointer`}
                >
                  <option value="">{p.allLabel}</option>
                  {p.options.map((o) => (
                    <option key={o.code} value={o.code}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </label>
            ))}
            <label className="flex flex-col gap-[6px] min-w-0">
              <span className="text-[11.5px] font-semibold text-[#5a5647]">
                채용제목 검색
              </span>
              <input
                value={value.recrutPbancTtl}
                onChange={(e) => set('recrutPbancTtl', e.target.value)}
                placeholder="예: 개발"
                className={inputCls}
              />
            </label>
            <label className="flex flex-col gap-[6px] min-w-0">
              <span className="text-[11.5px] font-semibold text-[#5a5647]">
                기관코드
              </span>
              <input
                value={value.pblntInstCd}
                onChange={(e) => set('pblntInstCd', e.target.value)}
                placeholder="행정표준기관코드"
                className={inputCls}
              />
            </label>
            <label className="flex flex-col gap-[6px] min-w-0">
              <span className="text-[11.5px] font-semibold text-[#5a5647]">
                공고 시작일(부터)
              </span>
              <input
                type="date"
                value={value.pbancBgngYmd}
                onChange={(e) => set('pbancBgngYmd', e.target.value)}
                className={inputCls}
              />
            </label>
            <label className="flex flex-col gap-[6px] min-w-0">
              <span className="text-[11.5px] font-semibold text-[#5a5647]">
                공고 시작일(까지)
              </span>
              <input
                type="date"
                value={value.pbancEndYmd}
                onChange={(e) => set('pbancEndYmd', e.target.value)}
                className={inputCls}
              />
            </label>
            <label className="flex flex-col gap-[6px] min-w-0">
              <span className="text-[11.5px] font-semibold text-[#5a5647]">
                한 번에 수집할 건수
              </span>
              <input
                type="number"
                min={1}
                max={100}
                value={value.numOfRows}
                onChange={(e) => set('numOfRows', Number(e.target.value) || 1)}
                className={inputCls}
              />
            </label>
            <label className="flex flex-col gap-[6px] min-w-0">
              <span className="text-[11.5px] font-semibold text-[#5a5647]">
                페이지 번호
              </span>
              <input
                type="number"
                min={1}
                value={value.pageNo}
                onChange={(e) => set('pageNo', Number(e.target.value) || 1)}
                className={inputCls}
              />
            </label>
          </div>
          <button
            onClick={() => onChange(defaultJobApiParams)}
            className="mt-4 flex items-center gap-[6px] h-9 px-3 border border-[#e0dccf] rounded-lg bg-white text-[12px] font-semibold text-[#5a5647] cursor-pointer hover:bg-[#f3f1ea]"
          >
            <Icon name="reset" size={14} />
            조회 조건 초기화
          </button>
        </Section>
      </div>

      {/* RIGHT: 요청/응답 확인 */}
      <div className="flex flex-col gap-[18px] min-w-0">
        <Section className="p-5">
          <h3 className="m-0 mb-3 text-[14px] font-bold text-heading">보낼 요청</h3>
          <div className="text-[10.5px] font-mono text-[#4a483f] bg-[#faf9f4] border border-[#eae6da] rounded-lg px-3 py-[10px] break-all leading-[1.7]">
            POST https://opendata.alio.go.kr/new/v1/recruit/list.do
            <br />?{qs}
          </div>
          <div className="flex gap-2 mt-4">
            <button
              onClick={() => run('preview')}
              disabled={busy !== null}
              className="flex items-center gap-[6px] h-10 px-4 rounded-[9px] bg-brand text-white text-[12.5px] font-bold cursor-pointer hover:bg-brand-dark disabled:opacity-60"
            >
              <Icon name="eye" size={15} />
              {busy === 'preview' ? '불러오는 중...' : '응답 미리보기'}
            </button>
            <button
              onClick={() => run('collect')}
              disabled={busy !== null}
              className="flex items-center gap-[6px] h-10 px-4 border border-[#e0dccf] rounded-[9px] bg-white text-[12.5px] font-semibold text-[#5a5647] cursor-pointer hover:bg-[#f3f1ea] disabled:opacity-60"
            >
              <Icon name="download" size={15} />
              {busy === 'collect' ? '수집 중...' : '이 조건으로 수집'}
            </button>
          </div>
          <div className="text-[10.5px] text-[#9a978d] mt-2 leading-[1.5]">
            미리보기는 저장하지 않고 <code className="font-mono">list.do</code> 1건과 그 공고의{' '}
            <code className="font-mono">detail.do</code> 원본을 그대로 보여줍니다.
          </div>

          {error && (
            <div className="mt-3 px-3 py-2 rounded-lg border border-[#e6c4bc] bg-[#fbf0ec] text-[11.5px] text-[#b0553f] break-words">
              {error}
            </div>
          )}
          {collected && (
            <div className="mt-3 px-3 py-2 rounded-lg border border-[#cdd7c4] bg-[#eef2e8] text-[11.5px] text-brand">
              수집 {collected.collected}건 (기존 중복 {collected.deduped}건)
              {collected.partial && ' · 일부 실패'}
            </div>
          )}
        </Section>

        {preview && (
          <>
            <Section className="p-5">
              <div className="flex items-baseline justify-between mb-3">
                <h3 className="m-0 text-[14px] font-bold text-heading">
                  목록 응답 (list.do)
                </h3>
                <span className="text-[11px] text-[#a8a599]">
                  전체 {preview.totalCount ?? '-'}건 중 1건
                </span>
              </div>
              {preview.listRow ? (
                <FieldTable
                  data={preview.listRow}
                  title="공고 1건 — 전체 필드"
                  note="files·steps 는 목록에선 빈 배열(명세)"
                />
              ) : (
                <div className="text-[12px] text-faint py-6 text-center">
                  조건에 맞는 공고가 없습니다. 조회 조건을 넓혀보세요.
                </div>
              )}
            </Section>

            {preview.detail && (
              <Section className="p-5">
                <h3 className="m-0 mb-3 text-[14px] font-bold text-heading">
                  상세 응답 (detail.do)
                </h3>
                <FieldTable
                  data={preview.detail}
                  title="같은 공고의 상세 — 전체 필드"
                  note="첨부파일·전형단계 포함"
                />
              </Section>
            )}

            {preview.normalized && (
              <Section className="p-5">
                <h3 className="m-0 mb-3 text-[14px] font-bold text-heading">
                  rd_jobs 로 저장되는 형태
                </h3>
                <pre className="text-[10.5px] font-mono text-[#4a483f] bg-[#faf9f4] border border-[#eae6da] rounded-lg px-3 py-[10px] overflow-x-auto leading-[1.6] m-0">
                  {JSON.stringify(preview.normalized, null, 2)}
                </pre>
              </Section>
            )}

            <Section className="p-5">
              <button
                onClick={() => setShowRaw((v) => !v)}
                className="flex items-center gap-2 text-[13px] font-bold text-heading cursor-pointer bg-transparent border-none p-0"
              >
                <span
                  className="text-[#a8a599] flex transition-transform"
                  style={{ transform: showRaw ? 'rotate(180deg)' : undefined }}
                >
                  <Icon name="chevDown" />
                </span>
                원본 JSON 전체
              </button>
              {showRaw && (
                <pre className="mt-3 text-[10.5px] font-mono text-[#4a483f] bg-[#faf9f4] border border-[#eae6da] rounded-lg px-3 py-[10px] overflow-x-auto leading-[1.6] m-0 max-h-[520px]">
                  {JSON.stringify(preview, null, 2)}
                </pre>
              )}
            </Section>
          </>
        )}
      </div>
    </div>
  )
}
