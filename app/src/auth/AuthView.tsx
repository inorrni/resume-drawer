import { useState, type FormEvent } from 'react'
import { Icon } from '@/lib/icons'
import { useAuth } from './AuthProvider'

/** 로그인/회원가입 화면 (세션 없을 때 App 대신 노출). 이력서랍 브랜드 톤. */
export function AuthView() {
  const { signIn, signUp } = useAuth()
  const [mode, setMode] = useState<'signin' | 'signup'>('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setInfo(null)
    setBusy(true)
    if (mode === 'signin') {
      const { error } = await signIn(email, password)
      if (error) setError(error)
    } else {
      const { error, needsConfirm } = await signUp(email, password)
      if (error) setError(error)
      else if (needsConfirm)
        setInfo('확인 메일을 보냈어요. 메일의 링크로 인증한 뒤 로그인하세요.')
    }
    setBusy(false)
  }

  return (
    <div className="min-h-screen w-full grid place-items-center bg-canvas px-4">
      <div className="w-full max-w-[380px]">
        {/* 로고 */}
        <div className="flex flex-col items-center mb-8">
          <div
            className="w-14 h-14 rounded-[14px] grid place-items-center text-[#eef0ea] mb-3"
            style={{
              background:
                'linear-gradient(180deg,#8f8f88 0%,#7c7c75 45%,#6f6f68 100%)',
              boxShadow:
                'inset 0 1px 0 rgba(255,255,255,.28),inset 0 -1px 2px rgba(0,0,0,.3)',
            }}
          >
            <Icon name="logo" size={28} />
          </div>
          <div className="text-[22px] font-extrabold tracking-[-.5px] text-heading">
            이력서랍
          </div>
          <div className="text-[10px] font-semibold tracking-[2px] text-faint mt-1">
            RESUME DRAWER
          </div>
        </div>

        {/* 카드 */}
        <div className="bg-white border border-card rounded-card shadow-card p-7">
          <div className="text-[17px] font-bold text-heading mb-1">
            {mode === 'signin' ? '로그인' : '회원가입'}
          </div>
          <p className="text-[13px] text-muted mb-5">
            {mode === 'signin'
              ? '내 서랍을 열려면 로그인하세요.'
              : '나만의 취업 서랍을 시작하세요.'}
          </p>

          <form onSubmit={submit} className="flex flex-col gap-3">
            <label className="flex flex-col gap-1">
              <span className="text-[12px] font-semibold text-[#5a5647]">
                이메일
              </span>
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="h-11 border border-[#e0dccf] rounded-[10px] bg-white px-3 text-sm text-ink outline-none focus:border-brand"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[12px] font-semibold text-[#5a5647]">
                비밀번호
              </span>
              <input
                type="password"
                required
                minLength={6}
                autoComplete={
                  mode === 'signin' ? 'current-password' : 'new-password'
                }
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="6자 이상"
                className="h-11 border border-[#e0dccf] rounded-[10px] bg-white px-3 text-sm text-ink outline-none focus:border-brand"
              />
            </label>

            {error && (
              <div className="text-[12.5px] text-[#c4472f] bg-[#f6e2dd] border border-[#e8c9c0] rounded-lg px-3 py-2">
                {error}
              </div>
            )}
            {info && (
              <div className="text-[12.5px] text-brand bg-[#e6efe1] border border-[#cdd7c4] rounded-lg px-3 py-2">
                {info}
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="mt-1 h-11 rounded-[10px] bg-brand text-white text-sm font-bold cursor-pointer hover:bg-brand-dark disabled:opacity-60"
            >
              {busy
                ? '처리 중...'
                : mode === 'signin'
                  ? '로그인'
                  : '회원가입'}
            </button>
          </form>

          <div className="text-center text-[12.5px] text-muted mt-5">
            {mode === 'signin' ? '아직 계정이 없나요? ' : '이미 계정이 있나요? '}
            <button
              onClick={() => {
                setMode(mode === 'signin' ? 'signup' : 'signin')
                setError(null)
                setInfo(null)
              }}
              className="font-semibold text-brand hover:text-brand-dark cursor-pointer"
            >
              {mode === 'signin' ? '회원가입' : '로그인'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
