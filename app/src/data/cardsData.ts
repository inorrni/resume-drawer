import type { IconName } from '@/lib/icons'

// 원본 dc-script의 AI 경험카드 관리(cards) 목업 데이터를 추출.
// 스타일 문자열은 컴포넌트에서 계산하고 여기선 원시값만 보관.

/** 상단 파이프라인 단계 (원본 pipeDef). */
// 2026-08-03: 실제 파이프라인(P0~P8)에 맞춰 다시 짰다.
//
// 원본은 목업 문구 그대로였고 한 칸이 **사실과 반대**였다 — 'RAG 정형화: LLM이 경험 추출'.
// 실제로는 RAG 검색(P6)이 브라우저에서 LLM 없이 끝나고(retrieve.ts), Solar 는 골라 낸 발췌를
// STAR 네 칸으로 **재배열**만 한다. 또 P1 파싱·P3 신호·P4 클러스터·P5 적재 네 단계가 통째로
// 빠져 있었는데, 하필 "원문을 보내지 않는다"의 근거가 그 단계들이다.
// 칸 수(5)는 그대로 두고 아래처럼 묶었다:
//   ① P0+P1  ② P2  ③ P3+P4  ④ P5+P6+P7  ⑤ P8
//
// 원본:
//   { title: '자료 임포트', sub: 'md 파일/폴더 드래그', icon: 'upload', active: false },
//   { title: '익명화 마스킹', sub: '개인정보 보호 처리', icon: 'shield', active: false },
//   { title: 'RAG 정형화', sub: 'LLM이 경험 추출', icon: 'rag', active: false },
//   { title: 'STAR 카드 생성', sub: '상황·임무·행동·결과', icon: 'cardGen', active: false },
//   { title: '검토 & 승인', sub: '수정·삭제·보관', icon: 'stamp', active: true },
// (`active` 는 아무 데서도 읽지 않는다 — 현재 위치는 CardsView 가 실제 상태로 계산한다.)
export const pipelineSteps: {
  title: string
  sub: string
  icon: IconName
  /** 이 단계가 도는 곳. "무엇이 밖으로 나가는가"가 이 화면의 핵심이라 함께 보여 준다. */
  where: string
}[] = [
  { title: '임포트 · 파싱', sub: '폴더 드롭 → 본문·메타', icon: 'upload', where: '브라우저' },
  { title: '익명화 마스킹', sub: '이름·조직·연락처 치환', icon: 'shield', where: '브라우저' },
  { title: '신호 · 클러스터', sub: '에러·수치 신호 → TF-IDF', icon: 'rag', where: '브라우저' },
  { title: '발췌 검색 · STAR', sub: '요약 적재 → 발췌로 1콜', icon: 'cardGen', where: '검색 로컬 · 생성 1콜' },
  { title: '검토 & 승인', sub: '승인한 카드만 다음으로', icon: 'stamp', where: '내 결정' },
]

/** 최근 임포트 내역 (원본 importHistory). */
export const importHistory: {
  icon: IconName
  name: string
  date: string
  count: string
}[] = [
  { icon: 'folder', name: '프로젝트_회고_모음', date: '2024.07.10', count: '12개' },
  { icon: 'fileSm', name: '스터디_노트', date: '2024.07.08', count: '8개' },
  { icon: 'fileSm', name: '업무일지_2024상반기.md', date: '2024.07.06', count: '19개' },
]

/** AI가 생성한 경험카드 캐러셀 (원본 genDef). */
export const genCards: {
  id: string
  title: string
  desc: string
  date: string
}[] = [
  { id: 'C-1023', title: 'AWS 마이크로서비스 아키텍처 설계', desc: '대량 트래픽을 처리하는 마이크로서비스 아키텍처 구축', date: '2024.07.10' },
  { id: 'C-1024', title: 'CI/CD 파이프라인 구축 및 자동화', desc: '배포 자동화로 배포 시간 86% 단축', date: '2024.07.10' },
  { id: 'C-1025', title: '모니터링 시스템 구축', desc: '실시간 모니터링 대시보드 구축 및 알림 체계 개선', date: '2024.07.09' },
  { id: 'C-1026', title: '데이터 마이그레이션 자동화', desc: '기존 데이터 안전한 이관 자동화 스크립트 개발', date: '2024.07.09' },
]

/** 캐러셀 하단 도트 (원본 carouselDots). 값 = 도트 인덱스, 0번이 활성. */
export const carouselDots: number[] = [0, 1, 2, 3]

/** 재료가 적어 보류된 내용 그룹 (원본 salvDef). */
export const salvageGroups: {
  icon: IconName
  title: string
  memo: string
  files: string[]
}[] = [
  { icon: 'box', title: '배포 자동화 경험', memo: '관련 메모 3개', files: ['배포스크립트 개선.md', 'Jenkins 배포 방식.md', '배포 이슈 정리.md'] },
  { icon: 'users', title: '협업 도구 활용', memo: '관련 메모 2개', files: ['Git 브랜치 전략.md', '협업 도구 정리.md'] },
  { icon: 'msg', title: '고객 커뮤니케이션', memo: '관련 메모 2개', files: ['고객 문의 대응 사례.md', '요구사항 정리 방법.md'] },
]

/** 카드 상세 - 기술 태그 (원본 techTags). */
export const techTags: string[] = ['CI/CD', 'Jenkins', 'GitHub Actions', 'Docker']

/** 카드 상세 - 역량 태그 (원본 skillTags). */
export const skillTags: string[] = ['자동화', 'DevOps', '배포관리', '문제해결']

/** 카드 상세 - STAR 섹션 (원본 starDef). color = 키 배지 배경색. */
export const starSections: {
  k: string
  label: string
  color: string
  text: string
  count: string
}[] = [
  { k: 'S', label: '상황 (Situation)', color: '#6f8f66', text: '서비스 배포 과정이 수동으로 이루어져 배포 시간이 길고 버그 발생 시 빠른 롤백이 어려움', count: '87자' },
  { k: 'T', label: '임무 (Task)', color: '#8b9bd4', text: '배포 프로세스를 자동화하여 배포 시간을 단축하고 안정적인 배포 환경을 구축', count: '64자' },
  { k: 'A', label: '행동 (Action)', color: '#cdae7d', text: 'Jenkins와 GitHub Actions를 연동하여 CI/CD 파이프라인 구축, 테스트 자동화, 코드 품질 검사, 자동 배포 및 알림 체계 구현', count: '112자' },
  { k: 'R', label: '결과 (Result)', color: '#4f6f48', text: '배포 시간 86% 단축 (평균 45분 → 6분), 배포 실패율 72% 감소, 롤백 시간 90% 단축', count: '71자' },
]

/** 챗 패널 경험카드 (근거/유사 공통). ok=true 이면 승인완료 배지. */
export interface RefCard {
  id: string
  status: string
  ok: boolean
  title: string
  desc: string
  match: number
}

/** 근거 경험카드 (원본 evidenceCards). */
export const evidenceCards: RefCard[] = [
  { id: 'C-0789', status: '승인완료', ok: true, title: 'Jenkins 기반 배포 자동화 구축', desc: 'Jenkins 파이프라인으로 빌드, 테스트, 배포 자동화 환경 구축', match: 95 },
]

/** 유사 경험카드 (원본 similarCards). */
export const similarCards: RefCard[] = [
  { id: 'C-0642', status: '승인완료', ok: true, title: 'Docker 컨테이너 배포 환경 구축', desc: 'Docker 기반 배포 환경을 구성하여 이식성 및 배포 효율 향상', match: 87 },
  { id: 'C-0533', status: '승인완료', ok: true, title: 'Git 브랜치 전략 수립 및 적용', desc: '효율적인 Git Flow 전략으로 협업 생산성 향상', match: 81 },
  { id: 'C-0411', status: '검토 대기', ok: false, title: '테스트 자동화 스크립트 개발', desc: 'JUnit 기반 단위 테스트 자동화로 테스트 커버리지 향상', match: 76 },
]
