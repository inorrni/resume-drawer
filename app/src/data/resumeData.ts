// 원본 dc-script(1949–1989)의 이력서(resume) 목업 데이터를 추출.

/** 섹션 구성 이름 (10개). 기본 on: 마지막 '기타활동'만 off. */
export const sectionNames: string[] = [
  '기본정보',
  '핵심역량',
  '경력사항',
  '프로젝트',
  '기술스택',
  '학력',
  '자격증',
  '수상',
  '교육',
  '기타활동',
]

/** 핵심역량 칩. */
export const coreSkills: string[] = [
  '문제 해결력',
  '백엔드 개발',
  '데이터 기반 의사결정',
  '협업 및 커뮤니케이션',
  '자동화/효율화',
]

/** 버전 히스토리. */
export const versions: { label: string; time: string; key: string }[] = [
  { label: 'v2.1 (현재)', time: '2024.07.14 14:32', key: 'v2.1' },
  { label: 'v2.0', time: '2024.07.10 11:20', key: 'v2.0' },
  { label: 'v1.3', time: '2024.06.30 16:45', key: 'v1.3' },
  { label: 'v1.2', time: '2024.06.29 13:10', key: 'v1.2' },
  { label: 'v1.1', time: '2024.06.28 10:55', key: 'v1.1' },
]

/** 내보내기 옵션 (아이콘 색상 포함). */
export const exportOpts: { label: string; color: string }[] = [
  { label: 'PDF 다운로드', color: '#d14b3d' },
  { label: 'Word (.docx)', color: '#2b6cb0' },
  // 한글(.hwp)은 제거했다 — 브라우저에서 생성할 방법이 없고, 필요하지 않다는 결정(2026-07-27).
  // { label: '한글 (.hwp)', color: '#1a3a6b' },
  { label: '텍스트 (.txt)', color: '#7c7a70' },
]

/** 근거 경험카드. */
export const resumeEvidence: {
  id: string
  title: string
  stack: string
  bullet: string
  date: string
}[] = [
  {
    id: 'C-1024',
    title: '마이크로서비스 주문 시스템 고도화',
    stack: 'Spring Boot / Kafka / Redis / MySQL',
    bullet: '응답 시간 35% 개선, 장애 40% 감소',
    date: '2024.07.10',
  },
  {
    id: 'C-0978',
    title: '결제 서비스 성능 개선',
    stack: 'Spring Boot / AWS / MySQL',
    bullet: 'TPS 2.5배 향상, 비용 20% 절감',
    date: '2024.06.28',
  },
]

/** 유사 경험카드 (매칭도 포함). */
export const resumeSimilar: {
  id: string
  title: string
  stack: string
  m: number
}[] = [
  {
    id: 'C-1122',
    title: '이벤트 기반 알림 시스템 구축',
    stack: 'Kafka / Redis / Spring Boot',
    m: 86,
  },
  {
    id: 'C-1086',
    title: '장애 모니터링 및 자동 복구 시스템',
    stack: 'Prometheus / Grafana / Spring Boot',
    m: 79,
  },
]

/** AI 챗봇 빠른 질문 칩. */
export const resumeChips: string[] = [
  '경력사항을 더 정량적으로 표현해줘',
  '핵심역량에 추가할 키워드를 추천해줘',
  '해당 경험을 더 임팩트 있게 작성해줘',
]
