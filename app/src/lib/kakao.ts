// 카카오맵 JS SDK 동적 로더 + 지오코딩·거리 유틸.
// 키는 도메인 제한 JS 키(VITE_KAKAO_JS_KEY) — 브라우저 노출 OK(anon 키와 동급).
// services 라이브러리는 주소→좌표(Geocoder)에 필요.

// SDK 타입 정의가 없으므로 최소 any 로 접근한다.
declare global {
  interface Window {
    kakao: any
  }
}

const KEY = import.meta.env.VITE_KAKAO_JS_KEY as string | undefined

let loading: Promise<any> | null = null

/** 카카오 SDK를 한 번만 로드하고 kakao.maps 네임스페이스를 resolve. 키 없으면 reject. */
export function loadKakao(): Promise<any> {
  if (!KEY) return Promise.reject(new Error('NO_KAKAO_KEY'))
  if (window.kakao?.maps) return Promise.resolve(window.kakao)
  if (loading) return loading

  loading = new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src =
      `https://dapi.kakao.com/v2/maps/sdk.js?appkey=${KEY}` +
      '&libraries=services&autoload=false'
    script.async = true
    script.onload = () => window.kakao.maps.load(() => resolve(window.kakao))
    script.onerror = () => reject(new Error('KAKAO_SDK_LOAD_FAILED'))
    document.head.appendChild(script)
  })
  return loading
}

export interface LatLng {
  lat: number
  lng: number
}

/** 주소 문자열 → 좌표. 실패 시 null(부분 성공 허용). */
export function geocode(kakao: any, address: string): Promise<LatLng | null> {
  return new Promise((resolve) => {
    const geocoder = new kakao.maps.services.Geocoder()
    geocoder.addressSearch(address, (result: any[], status: string) => {
      if (status === kakao.maps.services.Status.OK && result[0]) {
        resolve({ lat: Number(result[0].y), lng: Number(result[0].x) })
      } else {
        resolve(null)
      }
    })
  })
}

/** 두 좌표 간 직선 거리(km). Haversine. */
export function haversineKm(a: LatLng, b: LatLng): number {
  const R = 6371
  const dLat = ((b.lat - a.lat) * Math.PI) / 180
  const dLng = ((b.lng - a.lng) * Math.PI) / 180
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a.lat * Math.PI) / 180) *
      Math.cos((b.lat * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(s))
}
