// 데모 보장용 rd_jobs 시드 픽스처 (Phase 0 / 결정: 클라이언트 시드).
// 좌표는 담지 않고 location_text(실주소)만 둔다 → 지도가 카카오 지오코더로
// 주소→좌표 변환해 마커를 찍는다(지오코딩 시연). source='seed'로 표시하고
// EF3(collect-jobs) 실어댑터가 붙으면 같은 스키마로 교체된다.
// origin_url은 환각 차단을 위해 실제 채용 검색 페이지를 가리킨다.

export interface SeedJob {
  source: string
  external_id: string
  title: string
  company: string
  location_text: string
  requirements: { skills: string[] }
  origin_url: string
  deadline: string | null
}

const WORK24 = 'https://www.work24.go.kr/wk/a/b/1200/retriveDtlEmpSrchList.do'

// 부산 중심 + 서울/판교/대전을 섞어 통근 필터(집=부산 기준) 시연이 되게 배치.
export const seedJobs: SeedJob[] = [
  {
    source: 'seed',
    external_id: 'seed-001',
    title: '백엔드 개발자 (Java/Spring)',
    company: '부산디지털',
    location_text: '부산 해운대구 센텀중앙로 79',
    requirements: { skills: ['Java', 'Spring', 'MySQL', 'AWS'] },
    origin_url: WORK24,
    deadline: '2026-08-14',
  },
  {
    source: 'seed',
    external_id: 'seed-002',
    title: '프론트엔드 개발자 (React)',
    company: '핀테크랩',
    location_text: '부산 남구 문현금융로 40',
    requirements: { skills: ['React', 'TypeScript', 'Vite'] },
    origin_url: WORK24,
    deadline: '2026-08-07',
  },
  {
    source: 'seed',
    external_id: 'seed-003',
    title: '데이터 분석가',
    company: '명지데이터',
    location_text: '부산 강서구 명지국제7로 33',
    requirements: { skills: ['Python', 'SQL', 'Pandas'] },
    origin_url: WORK24,
    deadline: '2026-08-21',
  },
  {
    source: 'seed',
    external_id: 'seed-004',
    title: '클라우드 엔지니어',
    company: '서면클라우드',
    location_text: '부산 부산진구 중앙대로 668',
    requirements: { skills: ['AWS', 'Terraform', 'Kubernetes'] },
    origin_url: WORK24,
    deadline: null,
  },
  {
    source: 'seed',
    external_id: 'seed-005',
    title: '백엔드 개발자 (Node.js)',
    company: '테헤란소프트',
    location_text: '서울 강남구 테헤란로 152',
    requirements: { skills: ['Node.js', 'PostgreSQL', 'Redis'] },
    origin_url: WORK24,
    deadline: '2026-08-10',
  },
  {
    source: 'seed',
    external_id: 'seed-006',
    title: 'AI/ML 엔지니어',
    company: '서초AI',
    location_text: '서울 서초구 서초대로 398',
    requirements: { skills: ['Python', 'PyTorch', 'LLM'] },
    origin_url: WORK24,
    deadline: '2026-08-18',
  },
  {
    source: 'seed',
    external_id: 'seed-007',
    title: '풀스택 개발자',
    company: '판교스튜디오',
    location_text: '경기 성남시 분당구 판교역로 235',
    requirements: { skills: ['TypeScript', 'React', 'NestJS'] },
    origin_url: WORK24,
    deadline: '2026-08-28',
  },
  {
    source: 'seed',
    external_id: 'seed-008',
    title: '플랫폼 엔지니어',
    company: '대덕플랫폼',
    location_text: '대전 유성구 대학로 291',
    requirements: { skills: ['Go', 'gRPC', 'Docker'] },
    origin_url: WORK24,
    deadline: '2026-08-05',
  },
]
