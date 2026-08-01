// Supabase/PostgREST 에러를 사용자에게 보여줄 한국어 메시지로 변환.
// (웹프로젝트 백엔드연동 playbook §1) — 콘솔에만 두지 말고 UI 상태로 노출한다.

type MaybeError = {
  code?: string
  message?: string
  details?: string
} | null | undefined

export function friendlyError(error: unknown): string {
  if (!error) return ''
  const e = error as MaybeError
  switch (e?.code) {
    case '23505':
      return '이미 등록된 항목입니다.' // unique_violation
    case '23503':
      return '참조하는 데이터가 없어 처리할 수 없습니다.' // foreign_key_violation
    case '23514':
      return '입력값이 허용 범위를 벗어났습니다.' // check_violation
    case '42501':
      return '권한이 없습니다.' // insufficient_privilege
    case 'PGRST116':
      return '항목을 찾을 수 없습니다.' // single() 결과 없음
    case 'PGRST301':
      return '로그인이 만료되었습니다. 다시 로그인해 주세요.' // JWT expired
    case '42P10':
      // upsert(onConflict) 대상 유니크 제약이 원격에 없음 = 해당 마이그레이션 미적용.
      // 원문이 영어 SQL 문구라 그대로 보여주면 사용자가 할 일을 알 수 없다.
      return 'DB에 아직 없는 제약조건입니다 — 마이그레이션을 적용해 주세요(./scripts/deploy.sh db).'
    case 'PGRST204':
      // 스키마 캐시에 컬럼 없음 = 마이그레이션 미적용. 원문에 컬럼명이 들어 있어 함께 보여준다.
      return `DB에 아직 없는 컬럼입니다 — 마이그레이션을 적용해 주세요(npx supabase db push). ${e?.message ?? ''}`
  }
  const msg = e?.message ?? ''
  if (/row-level security|RLS/i.test(msg)) return '접근 권한이 없습니다.'
  if (/Failed to fetch|NetworkError/i.test(msg))
    return '네트워크 연결을 확인해 주세요.'
  return msg || '알 수 없는 오류가 발생했습니다.'
}
