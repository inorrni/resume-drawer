import { supabase } from '@/lib/supabase'

// EF parse-job-capture 클라이언트 — 공고 화면 캡처 → 텍스트 → 공고 필드.
//
// 왜 캡처인가: 사람인 공고의 「모집 분야 및 자격요건」은 iframe 안의 **이미지**라
// 웹클리퍼 md 에도, 텍스트 추출에도 잡히지 않는다(실측 2026-07-28~29).
// 요구용어(Java Spring Boot·RDBMS·React …)를 얻을 수 있는 유일한 경로다.
//
// 캡처 원본은 저장하지 않는다(2026-07-29 결정) — 파싱된 텍스트만 rd_jobs.detail 에 남긴다.

/** 직무(모집분야) 1개. 표 하나가 직무 하나다. */
export interface CaptureRole {
  name: string
  duties: string
  /** 매칭에 쓰는 용어(기술·도구·자격증). 문장은 여기 넣지 않는다. */
  skills: string[]
  /** 원문 문장(화면 표시용). Document Parse 가 줄 조각 순서를 섞을 수 있어 매칭에는 쓰지 않는다. */
  qualifications: string[]
  preferred: string[]
}

export interface CaptureFields {
  title: string
  company: string
  location_text: string
  deadline: string | null
  employment_type: string
  education: string
  career: string
  salary: string
  roles: CaptureRole[]
  /** 특정 직무가 아니라 공통으로 적힌 자격·우대. */
  common: { skills: string[]; qualifications: string[]; preferred: string[] }
  process: string[]
}

export interface ParseCaptureResult {
  html: string
  text: string
  chars: number
  /** Document Parse 응답에서 content 를 뺀 나머지(과금·페이지 필드 확인용). */
  meta: Record<string, unknown>
}

export interface ExtractFieldsResult {
  fields: CaptureFields
  model: string
  chars: number
  finish_reason: string | null
  usage: { prompt?: number; completion?: number }
}

/**
 * 비-2xx 면 supabase-js 가 FunctionsHttpError 를 주고 `data` 가 null 이 되어
 * 봉투의 message·hint 가 통째로 사라진다. 본문을 직접 읽어 되살린다.
 * — api/match.ts · api/extract.ts 와 같은 처방.
 */
async function readEnvelopeError(error: unknown, fallback: string): Promise<string> {
  const ctx = (error as { context?: unknown }).context
  if (ctx instanceof Response) {
    try {
      const body = await ctx.clone().json()
      const e = body?.error
      if (e?.message) return [e.message, e.hint].filter(Boolean).join(' — ')
    } catch {
      // JSON 이 아니면 아래 기본 메시지로
    }
  }
  return error instanceof Error ? error.message : fallback
}

async function invoke<T>(body: Record<string, unknown>, fallback: string): Promise<T> {
  const { data, error } = await supabase.functions.invoke('parse-job-capture', { body })
  if (error) throw new Error(await readEnvelopeError(error, fallback))
  if (!data?.ok) {
    const e = data?.error
    throw new Error([e?.message, e?.hint].filter(Boolean).join(' — ') || fallback)
  }
  return data.data as T
}

/** 캡처 1장 → 텍스트. 장 단위 호출이라 한 장이 실패해도 나머지로 진행할 수 있다. */
export function parseCapture(image: string, name: string): Promise<ParseCaptureResult> {
  return invoke<ParseCaptureResult>(
    { action: 'parse', image, name },
    '캡처를 읽지 못했어요.',
  )
}

/** 캡처 텍스트 합본 → 공고 필드. LLM 은 여기서 한 번만 부른다. */
export function extractJobFields(text: string, originUrl: string): Promise<ExtractFieldsResult> {
  return invoke<ExtractFieldsResult>(
    { action: 'extract', text, origin_url: originUrl },
    '공고 정보를 뽑지 못했어요.',
  )
}

/** 캡처 1장의 상한(긴 변, px). 이보다 크면 줄여 보낸다 — 표 글자는 이 해상도로 충분히 읽힌다. */
const MAX_EDGE = 2000
const JPEG_QUALITY = 0.85

/**
 * 이미지 파일/붙여넣은 blob → dataURL. 긴 변 2000px·JPEG 0.85 로 줄인다.
 *
 * 왜 줄이나: 전체 화면 캡처는 한 장에 수 MB 가 되고 EF 요청 본문(base64 는 +33%)에 그대로 실린다.
 * 원본은 보관하지 않으므로(2026-07-29 결정) 화질을 남겨둘 이유도 없다.
 */
export function resizeToDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      try {
        const scale = Math.min(1, MAX_EDGE / Math.max(img.width, img.height))
        const w = Math.max(1, Math.round(img.width * scale))
        const h = Math.max(1, Math.round(img.height * scale))
        const canvas = document.createElement('canvas')
        canvas.width = w
        canvas.height = h
        const ctx = canvas.getContext('2d')
        if (!ctx) throw new Error('canvas 를 만들 수 없습니다.')
        // 캡처는 흰 배경이 정상이다. PNG 투명 영역이 JPEG 에서 검게 되는 것을 막는다.
        ctx.fillStyle = '#ffffff'
        ctx.fillRect(0, 0, w, h)
        ctx.drawImage(img, 0, 0, w, h)
        resolve(canvas.toDataURL('image/jpeg', JPEG_QUALITY))
      } catch (e) {
        reject(e instanceof Error ? e : new Error('이미지를 처리하지 못했습니다.'))
      } finally {
        URL.revokeObjectURL(url)
      }
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('이미지를 읽지 못했습니다.'))
    }
    img.src = url
  })
}

/**
 * 원문 URL → external_id. `unique(user_id, source, external_id)` 로 재업로드 멱등을 만든다.
 *
 * null 을 넣으면 안 된다 — Postgres unique 는 null 중복을 허용해서 같은 공고를 올릴 때마다
 * 행이 쌓인다. 사람인은 `rec_idx`, 그 밖은 URL 전체를 키로 쓴다.
 */
export function externalIdFromUrl(url: string): string {
  const u = url.trim()
  const m = /[?&]rec_idx=(\d+)/.exec(u)
  return m ? m[1] : u.slice(0, 300)
}
