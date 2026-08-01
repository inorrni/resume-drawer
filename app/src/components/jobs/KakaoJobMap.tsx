import { useEffect, useRef, useState } from 'react'
import { geocode, haversineKm, loadKakao, type LatLng } from '@/lib/kakao'
import { useHashParam } from '@/lib/useHashNav'
import type { Job } from '@/types/domain'

// 데모 기준 집 좌표(부산 서면). 실제 profiles.home_point 배선은 이후 라운드.
const HOME: LatLng = { lat: 35.1577, lng: 129.0594 }
// 통근시간(분) → 반경(km) 근사: 약 0.5km/분(≈30km/h). 데모용 단순 환산.
const kmPerMin = 0.5

type Status = 'loading' | 'ready' | 'nokey' | 'error'

/** 라벨·말풍선은 HTML 문자열로 넣으므로 기업명·공고명을 그대로 쓰면 안 된다. */
const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

interface Props {
  jobs: Job[]
  /** 통근 허용 시간(분). profiles.commute_limit_min. */
  commuteMin: number
  /**
   * 상세 화면에서 보고 있는 공고 id — 그 마커로 지도를 옮긴다.
   * 주소가 없거나 지오코딩이 실패한 공고면 무시하고 기존(전체 보기) 동작을 유지한다.
   * **이 값이 있으면 마커 클릭도 막는다** — 이미 그 공고를 보는 중이라 갈 곳이 없다(2026-07-29 요청).
   */
  focusJobId?: string | null
}

/** rd_jobs 를 카카오 실지도에 지오코딩해 마커로 표시 + 통근 반경 필터. */
export function KakaoJobMap({ jobs, commuteMin, focusJobId = null }: Props) {
  const boxRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<any>(null)
  const overlaysRef = useRef<any[]>([])
  // 말풍선(InfoWindow)을 없애면서 '열린 것 1개' 추적도 함께 제거했다(2026-07-29 요청).
  // 되살릴 때: const openIwRef = useRef<any>(null) + 아래 마커 클릭 리스너 주석 참조.
  const [status, setStatus] = useState<Status>('loading')
  // 통근 반경 토글 **버튼을 화면에서 뺐다**(2026-07-29 요청). 필터 로직·반경 원은 그대로 두고
  // 값만 false 로 고정한다 — 되살릴 때는 아래 useState 로 돌리고 return 문의 주석 버튼을 살린다.
  // const [onlyCommutable, setOnlyCommutable] = useState(false)
  const onlyCommutable = false
  // location_text → 좌표 캐시(공고 목록이 바뀌어도 재지오코딩 최소화).
  const geoRef = useRef<Map<string, LatLng | null>>(new Map())
  // 마커 클릭 → 공고 상세(`#/jobs?job=<id>`). 달력(JobDeadlineCalendar)과 같은 방식이다.
  // ref 에 담는 이유: setter 는 매 렌더 새로 만들어지므로 effect 의존성에 넣으면
  // 렌더마다 오버레이를 전부 다시 그린다.
  const [, setDetailId] = useHashParam('job')
  const navRef = useRef(setDetailId)
  navRef.current = setDetailId
  const [pins, setPins] = useState<{ job: Job; pos: LatLng; km: number }[]>([])

  const radiusKm = commuteMin * kmPerMin

  // 1) SDK 로드 + 맵 1회 생성.
  useEffect(() => {
    let alive = true
    loadKakao()
      .then((kakao) => {
        if (!alive || !boxRef.current) return
        mapRef.current = new kakao.maps.Map(boxRef.current, {
          center: new kakao.maps.LatLng(HOME.lat, HOME.lng),
          level: 8,
        })
        setStatus('ready')
      })
      .catch((e) => {
        if (!alive) return
        setStatus(e?.message === 'NO_KAKAO_KEY' ? 'nokey' : 'error')
      })
    return () => {
      alive = false
    }
  }, [])

  // 2) 공고 주소 지오코딩(캐시 사용).
  useEffect(() => {
    if (status !== 'ready') return
    let alive = true
    const kakao = window.kakao
    ;(async () => {
      const cache = geoRef.current
      const out: { job: Job; pos: LatLng; km: number }[] = []
      for (const job of jobs) {
        const addr = job.location_text?.trim()
        if (!addr) continue
        if (!cache.has(addr)) cache.set(addr, await geocode(kakao, addr))
        const pos = cache.get(addr)
        if (pos) out.push({ job, pos, km: haversineKm(HOME, pos) })
      }
      if (alive) setPins(out)
    })()
    return () => {
      alive = false
    }
  }, [status, jobs])

  // 3) 마커/집/반경 원 다시 그리기(필터·반경 반영).
  useEffect(() => {
    if (status !== 'ready' || !mapRef.current) return
    const kakao = window.kakao
    const map = mapRef.current
    overlaysRef.current.forEach((o) => o.setMap(null))
    overlaysRef.current = []

    const shown = onlyCommutable ? pins.filter((p) => p.km <= radiusKm) : pins
    const bounds = new kakao.maps.LatLngBounds()

    // 집 마커 + 통근 반경 원
    const homeLL = new kakao.maps.LatLng(HOME.lat, HOME.lng)
    const homeMarker = new kakao.maps.Marker({
      position: homeLL,
      title: '집(기준)',
      image: new kakao.maps.MarkerImage(
        'data:image/svg+xml;base64,' +
          btoa(
            '<svg xmlns="http://www.w3.org/2000/svg" width="30" height="30"><circle cx="15" cy="15" r="9" fill="#c4472f" stroke="#fff" stroke-width="3"/></svg>',
          ),
        new kakao.maps.Size(30, 30),
      ),
    })
    homeMarker.setMap(map)
    overlaysRef.current.push(homeMarker)
    bounds.extend(homeLL)

    if (onlyCommutable) {
      const circle = new kakao.maps.Circle({
        center: homeLL,
        radius: radiusKm * 1000,
        strokeWeight: 1.5,
        strokeColor: '#3a5a40',
        strokeOpacity: 0.7,
        fillColor: '#3a5a40',
        fillOpacity: 0.06,
      })
      circle.setMap(map)
      overlaysRef.current.push(circle)
    }

    // 상세 화면에서 보고 있는 공고의 좌표 — 지도를 그 위치로 옮긴다(2026-07-29 요청).
    let focus: { ll: unknown } | null = null

    for (const { job, pos } of shown) {
      const ll = new kakao.maps.LatLng(pos.lat, pos.lng)
      const isFocus = !!focusJobId && job.id === focusJobId
      const company = job.company ?? '기관미상'
      // 마커 아이콘(핀) 대신 **기업명 + 아래를 가리키는 화살표** 하나로 바꿨다(2026-07-29 요청).
      // 핀 + 라벨 두 겹이던 것을 CustomOverlay 하나로 합친다 — yAnchor 1 = 좌표가 내용의 아래끝,
      // 즉 화살표 꼭지가 실제 위치를 찍는다.
      // 되살릴 때: new kakao.maps.Marker({ position: ll, title: company, zIndex }) 를 다시 만들고
      //            라벨 오버레이는 yAnchor 0(핀 아래) 으로 두면 된다.
      const bg = isFocus ? '#3a5a40' : '#ffffff'
      // 문자열이 아니라 DOM 으로 만든다 — 클릭 리스너를 붙이려면 요소가 필요하다.
      // 상세 화면(focusJobId 있음)에서는 클릭을 걸지 않는다(2026-07-29 요청).
      const clickable = !focusJobId
      const el = document.createElement('div')
      el.style.position = 'relative'
      el.style.paddingBottom = '6px'
      if (clickable) {
        el.style.cursor = 'pointer'
        el.title = `${company} 공고 상세 보기`
        el.addEventListener('click', () => navRef.current(job.id))
      }
      el.innerHTML =
        `<div style="padding:2px 7px;border-radius:6px;font-size:10.5px;font-weight:700;` +
        `white-space:nowrap;color:${isFocus ? '#fff' : '#3a3830'};background:${bg};` +
        `border:1px solid ${isFocus ? '#3a5a40' : 'rgba(0,0,0,.18)'};` +
        `box-shadow:0 1px 3px rgba(0,0,0,.22)">${esc(company)}</div>` +
        `<div style="position:absolute;bottom:0;left:50%;margin-left:-5px;width:0;height:0;` +
        `border-left:5px solid transparent;border-right:5px solid transparent;` +
        `border-top:6px solid ${bg};filter:drop-shadow(0 1px 1px rgba(0,0,0,.25))"></div>`
      const label = new kakao.maps.CustomOverlay({
        position: ll,
        yAnchor: 1,
        zIndex: isFocus ? 11 : 2,
        // clickable 이 false 면 클릭이 지도로 흘러가 라벨이 눌리지 않는다.
        clickable,
        content: el,
      })
      /* 말풍선(InfoWindow)과 마커 클릭 이벤트는 제거했다(2026-07-29 요청) —
         마커 아래 기업명 라벨로 충분하다. 되살릴 때:
         const iw = new kakao.maps.InfoWindow({
           content:
             `<div style="padding:6px 9px;font-size:12px;font-weight:600;white-space:nowrap">` +
             `${esc(company)}</div>`,
         })
         kakao.maps.event.addListener(marker, 'click', () => {
           if (openIwRef.current && openIwRef.current !== iw) openIwRef.current.close()
           iw.open(map, marker)
           openIwRef.current = iw
         })
         + overlaysRef 에 iw 를 함께 push, openIwRef(useRef) 복구 */
      label.setMap(map)
      overlaysRef.current.push(label)
      bounds.extend(ll)
      if (isFocus) focus = { ll }
    }

    if (focus) {
      // 전체를 담는 setBounds 대신 그 공고를 가운데 두고 확대한다.
      // (말풍선을 열던 코드는 마커 클릭 이벤트와 함께 제거했다 — 라벨이 기업명을 보여준다.)
      map.setCenter(focus.ll)
      map.setLevel(6)
    } else if (shown.length > 0) {
      map.setBounds(bounds)
    }
  }, [status, pins, onlyCommutable, radiusKm, focusJobId])

  if (status === 'nokey' || status === 'error') {
    return (
      <div className="w-full h-full grid place-items-center text-center text-[12.5px] text-faint px-6">
        {status === 'nokey'
          ? 'app/.env.local 에 VITE_KAKAO_JS_KEY 를 설정하면 실지도가 표시됩니다.'
          : '지도를 불러오지 못했습니다.'}
      </div>
    )
  }

  // 통근 토글 버튼 제거(2026-07-29 요청) — 버튼과 그 표시용 건수 계산을 함께 주석 처리한다.
  // const shownCount = onlyCommutable
  //   ? pins.filter((p) => p.km <= radiusKm).length
  //   : pins.length
  //
  // <button
  //   onClick={() => setOnlyCommutable((v) => !v)}
  //   className="absolute top-3 left-3 z-10 h-8 px-3 rounded-lg border text-[12px] font-semibold cursor-pointer shadow-[0_1px_4px_rgba(0,0,0,.12)]"
  //   style={
  //     onlyCommutable
  //       ? { background: '#3a5a40', color: '#fff', borderColor: '#3a5a40' }
  //       : { background: '#fff', color: '#5a5647', borderColor: '#e0dccf' }
  //   }
  // >
  //   통근 {commuteMin}분 이내 {onlyCommutable ? `· ${shownCount}건` : ''}
  // </button>
  return <div ref={boxRef} className="w-full h-full" />
}
