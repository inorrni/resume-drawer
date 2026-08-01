// 백엔드 도메인 타입 — 정본 ERD(docs/기획/이력서랍_4_데이터모델_ERD.md)의 8테이블 매핑.
// 명명은 ERD 정본을 따른다(초안의 `profile`이 아니라 `profiles` 등).
// 스키마 생성 전이라 아직 어떤 뷰도 이 타입으로 쿼리하지 않는다(계약만 고정).

// ── enums ────────────────────────────────────────────────
export type CardStatus = 'pending' | 'approved'
export type AppStatus = 'saved' | 'drafting' | 'confirmed' | 'applied'
export type ArtifactType = 'resume' | 'coverletter' | 'career' | 'portfolio'

// jsonb 형태 (느슨하게)
export type TraitScores = Record<string, number> // 100분위 성향 지표
export interface JobRequirements {
  skills?: string[]
  keywords?: string[]
  preferred?: string[]
  /** 고용형태(정규직·무기계약직…). 요구역량이 아니므로 매칭 용어에서 제외한다. */
  hire_types?: string[]
  [k: string]: unknown
}
export type MatchReport = Record<string, unknown> // score + 근거카드 매핑

/** 이력서 섹션 저장 형태 (rd_profiles.resume_sections). */
export interface ResumeBasic {
  name?: string
  title?: string
  email?: string
  phone?: string
  address?: string
  link?: string
  birth?: string
}
export interface ResumeSections {
  enabled?: Record<string, boolean>
  order?: string[]
  basic?: ResumeBasic
  intro?: string
  core?: string[]
  /** 나머지 섹션의 본문(경력사항·프로젝트·학력 …) */
  text?: Record<string, string>
}

// ── tables ───────────────────────────────────────────────

/** 1:1 with auth.users. 민감: home_point는 RLS+앱 전용, LLM 미전송. */
export interface Profile {
  user_id: string
  trait_scores: TraitScores
  writing_style: string | null
  home_point: string | null // geography(Point,4326) — WKT/GeoJSON 문자열
  commute_limit_min: number
  updated_at: string
  /** 내 기본 이력서 본문(마크다운). 지원 건에 묶이지 않는 한 장. */
  resume_md: string | null
  resume_updated_at: string | null
  /** 이력서 섹션별 내용·표시 여부·순서. 사용자가 직접 편집한다. */
  resume_sections: ResumeSections
  /**
   * 성향 분석의 근거·산출 시각·**버전 이력**.
   * 최신 스냅샷이 최상위에 펼쳐져 있고 `history` 에 최근 10개가 최신순으로 쌓인다.
   * 상세 형태는 `@/api/traits` 의 `TraitMeta` / `TraitSnapshot` — 여기서는 느슨하게 둔다
   * (EF 가 필드를 늘릴 때마다 도메인 타입을 따라 고치게 되는 것을 피한다).
   */
  trait_meta: Record<string, unknown>
}

/**
 * 카드 근거 인용. `ref` 는 볼트 경로의 **비가역 해시**다 —
 * 경로·파일명은 DB에 두지 않는다(기획 §3-2a).
 */
export interface Evidence {
  ref: string | null
  quote: string
}

/** STAR 경험 카드. */
export interface Card {
  id: string
  user_id: string
  /** 문서 테이블을 쓰지 않으므로 항상 null (호환 컬럼) */
  source_document_id: string | null
  title: string
  period: string | null
  star_s: string | null
  star_t: string | null
  star_a: string | null
  result_metric: string | null // 정량 결과(R1)
  result_narrative: string | null // 서술 결과(R2)
  skill_tags: string[]
  competency_tags: string[]
  source_quote: string | null // 환각 방어용 원문 인용
  status: CardStatus
  created_at: string
  approved_at: string | null
  /** 자료에 수치가 없어 규모로 R을 쓴 카드 — 사용자 인터뷰로 채운다. */
  needs_metric: boolean
  /** 근거 문서의 비가역 해시 */
  source_refs: string[]
  cluster_key: string | null
  evidence: Evidence[]
  interview_question: string | null
}

/** 카드 임베딩(1:1 with cards). 차원은 임베딩 모델 확정 시 조정. */
export interface CardEmbedding {
  card_id: string
  embedding: number[] // vector(1536)
  embedding_model: string
  created_at: string
}

/** 공식 API로 수집한 공고. */
export interface Job {
  id: string
  user_id: string
  source: string // 어댑터 키: 'data_go_kr' | 'work24' | 'saramin' ...
  external_id: string | null
  title: string | null
  company: string | null
  location_text: string | null
  location_point: string | null // geography(Point,4326)
  requirements: JobRequirements
  origin_url: string // 원문 링크(환각 차단/검증)
  deadline: string | null
  collected_at: string
  /**
   * ALIO `detail.do` 원본(수집 시 저장). 목록조회에는 없는
   * 지원자격·전형절차·결격사유·첨부파일·채용전형단계가 들어 있다. 없으면 `{}`.
   */
  detail: Record<string, unknown>
  /** `steps[].recrutPbancTtl`(채용전형단계제목) 원본 목록 — 세부 직무가 적히는 자리. */
  job_titles: string[]
}

// 공고문 PDF 를 AI 로 요약한 `Job.detail_ai` 와 `JobDetailAi` 는 제거했다(2026-07-28) —
// 병합셀 표를 텍스트로 복원할 수 없어 화면에서 **원문 PDF 를 직접 띄우는 방식**으로 갈아탔다.
// DB 컬럼 `rd_jobs.detail_ai` 와 EF `enrich-job-detail` 은 남아 있다(삭제는 비가역이라 보류).

/** 지원. */
export interface Application {
  id: string
  user_id: string
  job_id: string
  status: AppStatus
  match_report: MatchReport | null
  is_public: boolean
  created_at: string
  updated_at: string
}

/** 지원 산출물(이력서/자소서/경력기술서/포트폴리오, 버전 관리). */
export interface ApplicationArtifact {
  id: string
  application_id: string
  type: ArtifactType
  content_md: string | null
  cited_card_ids: string[] // 문단별 [C1] 역추적
  external_links: string[]
  ai_generated: boolean
  version: number
  created_at: string
}

/** 프롬프트 버전 관리/롤백. (user_id,key) where is_active 부분 유니크로 활성 1개. */
export interface Prompt {
  id: string
  user_id: string
  key: string // 'extract_card' | 'generate_resume' | 'generate_coverletter' | 'extract_job'
  content: string
  version: number
  is_active: boolean
  updated_at: string
}

// 참고: 뷰별 목업 인터페이스(JobRow/RefCard/Question/TraitRow/Settings 등)는
// 아직 src/data·컴포넌트에 co-located. 스키마 배선 라운드에서 위 도메인 타입으로 수렴시킨다.
