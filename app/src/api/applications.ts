import { supabase } from '@/lib/supabase'
import type { Application, ApplicationArtifact, Job, MatchReport } from '@/types/domain'

/** 지원 + 조인된 공고. 매칭/자소서 화면은 이 조합으로만 움직인다. */
export interface ApplicationWithJob extends Application {
  job: Job | null
}

/**
 * 문항 1개 = 산출물 1행. `question_no`·`question_text`·`max_chars` 는
 * 마이그레이션 `match_engine` 에서 추가한 컬럼이다.
 */
/**
 * EF6 생성 결과 중 **본문이 아닌 것**. 화면 state 로만 갖고 있으면 화면을 옮기는 순간
 * 근거 인용·보완 필요·노트가 사라진다(2026-08-03). `gen_meta` 컬럼에 그대로 담는다.
 */
export interface GenMeta {
  citations?: { marker: string; card_id: string; title: string }[]
  needs_supplement?: string[]
  note?: string | null
}

export interface QuestionArtifact extends ApplicationArtifact {
  question_no: number | null
  question_text: string | null
  max_chars: number | null
  gen_meta: GenMeta | null
}

export async function listApplications(): Promise<ApplicationWithJob[]> {
  const { data, error } = await supabase
    .from('rd_applications')
    .select('*, job:rd_jobs(*)')
    .order('updated_at', { ascending: false })
  if (error) throw error
  return (data ?? []) as ApplicationWithJob[]
}

/**
 * 공고 → 지원 생성. `unique(user_id, job_id)` 로 같은 공고를 다시 눌러도 행이 늘지 않는다.
 * (마이그레이션 match_engine 의 `rd_applications_user_job` 인덱스)
 */
export async function createApplication(
  userId: string,
  jobId: string,
): Promise<ApplicationWithJob> {
  const { data, error } = await supabase
    .from('rd_applications')
    .upsert(
      { user_id: userId, job_id: jobId, status: 'drafting' },
      { onConflict: 'user_id,job_id' },
    )
    .select('*, job:rd_jobs(*)')
    .single()
  if (error) throw error
  return data as ApplicationWithJob
}

/** EF5 매칭 결과를 지원 행에 붙여 둔다(화면 재진입 시 다시 계산하지 않게). */
export async function saveMatchReport(
  id: string,
  report: MatchReport,
): Promise<void> {
  const { error } = await supabase
    .from('rd_applications')
    .update({ match_report: report, updated_at: new Date().toISOString() })
    .eq('id', id)
  if (error) throw error
}

export async function deleteApplication(id: string): Promise<void> {
  const { error } = await supabase.from('rd_applications').delete().eq('id', id)
  if (error) throw error
}

// ── 문항(산출물) ────────────────────────────────────────────

export async function listQuestions(applicationId: string): Promise<QuestionArtifact[]> {
  const { data, error } = await supabase
    .from('rd_application_artifacts')
    .select('*')
    .eq('application_id', applicationId)
    .eq('type', 'coverletter')
    .not('question_no', 'is', null)
    .order('question_no', { ascending: true })
  if (error) throw error
  return (data ?? []) as QuestionArtifact[]
}

export type QuestionInput = {
  application_id: string
  question_no: number
  question_text: string
  max_chars: number
  content_md?: string | null
  cited_card_ids?: string[]
  ai_generated?: boolean
  version?: number
  /** 근거 인용·보완 필요·노트. 넘기지 않으면 기존 값을 덮어쓰지 않도록 호출부에서 채운다. */
  gen_meta?: GenMeta
}

/**
 * 문항 행 upsert. 키는 `(application_id, type, question_no)` 부분 유니크 인덱스.
 * 초안을 다시 생성하면 같은 행을 갱신하고 `version` 을 올린다.
 */
export async function upsertQuestion(input: QuestionInput): Promise<QuestionArtifact> {
  const { data, error } = await supabase
    .from('rd_application_artifacts')
    .upsert({ ...input, type: 'coverletter' }, { onConflict: 'application_id,type,question_no' })
    .select('*')
    .single()
  if (error) throw error
  return data as QuestionArtifact
}

export async function deleteQuestion(id: string): Promise<void> {
  const { error } = await supabase.from('rd_application_artifacts').delete().eq('id', id)
  if (error) throw error
}

/** 홈 "작성 중 문서" 용 — 지원과 무관하게 내 자소서 문항 전체. */
export interface DraftDoc extends QuestionArtifact {
  application: { id: string; job: { title: string | null; company: string | null } | null } | null
}

export async function listDraftDocs(): Promise<DraftDoc[]> {
  const { data, error } = await supabase
    .from('rd_application_artifacts')
    .select('*, application:rd_applications(id, job:rd_jobs(title, company))')
    .eq('type', 'coverletter')
    .not('question_no', 'is', null)
    .order('created_at', { ascending: false })
    .limit(20)
  if (error) throw error
  return (data ?? []) as DraftDoc[]
}
