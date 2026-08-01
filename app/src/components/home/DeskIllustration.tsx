// 홈 히어로 일러스트 — 서랍장·문서·펜.
// 외부 이미지를 쓰지 않고 인라인 SVG 로 그린다(네트워크 요청 0, 테마 색과 함께 간다).
// `이력서랍`이라는 이름 그대로 "서랍에서 기록을 꺼낸다"를 그림으로 옮겼다.
export function DeskIllustration() {
  return (
    <svg
      viewBox="0 0 340 150"
      className="w-full h-full"
      role="img"
      aria-label="서랍에서 기록을 꺼내는 일러스트"
    >
      {/* 배경 */}
      <rect x="0" y="0" width="340" height="150" rx="14" fill="#f4f6f0" />
      <circle cx="292" cy="34" r="26" fill="#e6efe1" />
      <circle cx="46" cy="122" r="34" fill="#eceee5" />

      {/* 책상 상판 */}
      <rect x="24" y="118" width="292" height="7" rx="3.5" fill="#d8d4c6" />

      {/* 서랍장 */}
      <rect x="46" y="52" width="104" height="66" rx="7" fill="#ffffff" stroke="#d8d4c6" />
      <rect x="46" y="52" width="104" height="21" rx="7" fill="#eef1e9" />
      <rect x="88" y="61" width="20" height="4" rx="2" fill="#8ba07f" />
      <rect x="88" y="83" width="20" height="4" rx="2" fill="#c4c1b5" />
      <rect x="88" y="103" width="20" height="4" rx="2" fill="#c4c1b5" />
      <line x1="46" y1="94" x2="150" y2="94" stroke="#e6e2d6" />

      {/* 서랍에서 빠져나온 문서 묶음 */}
      <g transform="rotate(-8 176 62)">
        <rect x="150" y="40" width="60" height="76" rx="6" fill="#ffffff" stroke="#d8d4c6" />
        <rect x="160" y="54" width="40" height="4" rx="2" fill="#3a5a40" />
        <rect x="160" y="66" width="34" height="3" rx="1.5" fill="#c4c1b5" />
        <rect x="160" y="75" width="40" height="3" rx="1.5" fill="#c4c1b5" />
        <rect x="160" y="84" width="28" height="3" rx="1.5" fill="#c4c1b5" />
        <rect x="160" y="97" width="22" height="8" rx="4" fill="#e6efe1" />
      </g>

      {/* 카드 (STAR 경험카드) */}
      <g transform="rotate(6 250 70)">
        <rect x="222" y="46" width="66" height="58" rx="7" fill="#ffffff" stroke="#d7e0cd" />
        <rect x="232" y="58" width="30" height="4" rx="2" fill="#3a5a40" />
        <circle cx="236" cy="74" r="5" fill="#eef1e9" />
        <rect x="246" y="72" width="32" height="3" rx="1.5" fill="#c4c1b5" />
        <circle cx="236" cy="88" r="5" fill="#eef1e9" />
        <rect x="246" y="86" width="24" height="3" rx="1.5" fill="#c4c1b5" />
      </g>

      {/* 펜 */}
      <g transform="rotate(38 196 128)">
        <rect x="186" y="120" width="52" height="7" rx="3.5" fill="#8ba07f" />
        <path d="M238 120 L248 123.5 L238 127 Z" fill="#5a7a5f" />
        <rect x="186" y="120" width="8" height="7" rx="2" fill="#3a5a40" />
      </g>

      {/* 반짝임 */}
      <path
        d="M300 78 l3 7 7 3 -7 3 -3 7 -3 -7 -7 -3 7 -3 z"
        fill="#8ba07f"
        opacity=".7"
      />
      <path d="M64 36 l2 5 5 2 -5 2 -2 5 -2 -5 -5 -2 5 -2 z" fill="#b8c4ae" opacity=".8" />
    </svg>
  )
}
