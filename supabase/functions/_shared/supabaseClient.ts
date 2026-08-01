import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

// 요청자의 JWT로 supabase 클라이언트 생성 → RLS가 그대로 적용된다(기획 §0).
// SUPABASE_URL / SUPABASE_ANON_KEY 는 Edge 런타임이 자동 주입.
export function userClient(req: Request) {
  const authHeader = req.headers.get('Authorization') ?? ''
  return createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_ANON_KEY')!,
    { global: { headers: { Authorization: authHeader } } },
  )
}
