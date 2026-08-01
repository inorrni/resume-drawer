// 화면별 경로를 URL 에 남긴다 — 새로고침·뒤로가기·링크 공유에서 현재 화면이 유지된다.
//
// 왜 해시(`#/cards`)인가:
//  - 라우터 의존성이 필요 없다(뷰가 7개인 단일 화면 전환이라 라이브러리가 과하다).
//  - 정적 호스팅(GitHub Pages)에서 **서버 rewrite 설정 없이** 동작한다.
//    history 방식(`/cards`)은 새로고침 시 404 를 피하려면 서버·호스팅 설정이 필요하다.
import { useEffect, useState } from 'react'
import type { NavKey } from '@/types'

const KEYS: NavKey[] = ['home', 'cards', 'jobs', 'resume', 'trait', 'match', 'settings']

function readHash(): NavKey {
  const raw = window.location.hash.replace(/^#\/?/, '').split('?')[0]
  return (KEYS as string[]).includes(raw) ? (raw as NavKey) : 'home'
}

/** 현재 화면과 이동 함수. 상태의 단일 소스는 URL 해시다. */
export function useHashNav(): [NavKey, (key: NavKey) => void] {
  const [nav, setNav] = useState<NavKey>(readHash)

  useEffect(() => {
    const onHash = () => setNav(readHash())
    window.addEventListener('hashchange', onHash)
    // 최초 진입에 해시가 없으면 채워 넣는다(뒤로가기 히스토리를 더럽히지 않게 replace).
    if (!window.location.hash) window.history.replaceState(null, '', `#/${readHash()}`)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  // 해시만 바꾸면 hashchange → setNav 로 흐른다(상태를 두 곳에서 만지지 않는다).
  //
  // 이미 켜져 있는 메뉴를 다시 누르면 **그 메뉴의 루트로 돌아간다**(2026-07-29 요청).
  // 예: `#/jobs?job=<id>`(공고 상세)에서 '공고 탐색'을 누르면 `#/jobs`(목록).
  // 이전에는 `if (key === nav) return` 이라 아무 일도 없었다 — nav 키는 같고 쿼리만 다른데
  // 그 쿼리(상세 화면)를 떨굴 방법이 메뉴에 없었다. 비교 대상을 해시 전체로 바꿨다.
  const go = (key: NavKey) => {
    const target = `#/${key}`
    if (window.location.hash === target) return
    window.location.hash = target
  }

  return [nav, go]
}

/**
 * 해시의 쿼리 한 칸을 상태처럼 쓴다 — `#/jobs?job=<uuid>` 형태.
 *
 * `readHash()` 가 `?` 앞만 보므로 화면 키(NavKey)는 그대로 두고 상세 화면을 얹을 수 있다.
 * 목록↔상세가 **뒤로가기로 오간다**(모달/내부 state 로 만들면 브라우저 뒤로가기가 앱을 나가버린다).
 */
export function useHashParam(
  key: string,
): [string | null, (v: string | null) => void] {
  const read = () =>
    new URLSearchParams(window.location.hash.split('?')[1] ?? '').get(key)

  const [val, setVal] = useState<string | null>(read)

  useEffect(() => {
    const onHash = () => setVal(read())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  const set = (v: string | null) => {
    const path = window.location.hash.split('?')[0] || '#/home'
    window.location.hash = v ? `${path}?${key}=${encodeURIComponent(v)}` : path
  }

  return [val, set]
}
