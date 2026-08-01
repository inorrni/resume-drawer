// 볼트 로우자료 가공용 사전. 실볼트(4_Archives 265개 md) 실측 기반으로 최소 규모만 유지.
// 여기에 없는 말은 그냥 원형 토큰으로 남는다 — 사전을 키우는 대신 점수 임계로 조절한다.

/** 주제 토큰 동의어. 값(대표 토큰)으로 정규화한다. */
export const TOPIC_SYNONYMS: Record<string, string> = {
  // DB·이관 계열
  테이블: '테이블',
  테이블정의: '테이블',
  테이블목록: '테이블',
  테이블입력: '테이블',
  테이블관련: '테이블',
  이관: '테이블',
  db: '테이블',
  // 지도·소통정보 계열
  소통정보: '소통정보',
  실시간소통정보: '소통정보',
  소통: '소통정보',
  // 퍼블리싱
  퍼블: '퍼블리싱',
  퍼블적용: '퍼블리싱',
  퍼블리싱: '퍼블리싱',
  // 에러 표기
  오류: '에러',
  에러: '에러',
  // 프레임워크 세팅
  egov: 'eGov세팅',
  전자정부프레임: 'eGov세팅',
  전자정부프레임워크: 'eGov세팅',
  세팅: '세팅',
}

/** 본문에서 기술 스택을 찾는 사전. 키=표기 패턴, 값=태그 이름. */
export const TECH_TERMS: Record<string, string> = {
  'ORA-': 'Oracle',
  ORACLE: 'Oracle',
  Oracle: 'Oracle',
  TABLESPACE: 'Oracle',
  'PL/SQL': 'PL/SQL',
  SQL: 'SQL',
  eGov: 'eGovFrame',
  전자정부프레임: 'eGovFrame',
  Spring: 'Spring',
  MyBatis: 'MyBatis',
  React: 'React',
  jsx: 'React',
  useState: 'React',
  Vue: 'Vue',
  Node: 'Node.js',
  npm: 'Node.js',
  proj4: '좌표계 변환',
  'EPSG:': '좌표계 변환',
  SPARQL: 'SPARQL',
  Jena: 'Apache Jena',
  RDF: 'RDF',
  Jenkins: 'Jenkins',
  Docker: 'Docker',
  Linux: 'Linux',
  JDBC: 'JDBC',
  logback: 'logback',
  카카오: '카카오맵',
  Highcharts: 'Highcharts',
}

/** 역량축 판정용 협업 동사. */
export const COLLAB_VERBS = [
  '요청',
  '협의',
  '전달',
  '인계',
  '보고',
  '공유',
  '문의',
  '확인 요청',
  '회의',
]

/**
 * LLM 입력에서 배제할 잡음 라인 패턴.
 * 문서를 지우지는 않는다 — 비율만 기록하고 프롬프트 입력에서만 뺀다.
 */
export const NOISE_PATTERNS: RegExp[] = [
  /^Citations:/i,
  /^\s*\[\d+\]\s*https?:\/\//,
  /^\s*https?:\/\/\S+\s*$/,
  /^\s*!\[.*?\]\(.*?\)\s*$/, // 이미지 임베드
  /^\s*\[!note\]\+/,
  /^\s*~~.*~~\s*$/, // 취소선만 있는 줄(폐기 목록)
]

/**
 * 클러스터 라벨 후보에서 제외할 토큰.
 * `에러`는 주제가 아니라 **종류 표시**다 — 라벨로 쓰면 프로젝트의 모든 에러 파일이
 * 한 덩어리로 뭉쳐버린다. 트러블슈팅은 주제축이 아니라 문제해결축이 따로 잡는다.
 */
export const STOP_TOKENS = new Set([
  // 문서 유형/상태를 가리키는 일반어 — 주제가 아니다. (`회의`를 라벨로 쓰면
  // 서로 무관한 회의록이 한 카드로 뭉친다. 협업 신호는 역량축이 따로 본다.)
  //
  // 지역·현장명(부천·세종·청주…)도 여기 둔다. 주제가 아니라 **어디서 했는지**라서
  // 라벨로 쓰면 서로 무관한 문서가 현장 단위로 뭉친다.
  // ⚠️ 이 목록은 **볼트마다 다르다.** 다른 볼트에 쓸 때는 자기 현장명으로 갈아 넣는다.
  '에러',
  '회의',
  '공부',
  '스터디',
  '부천',
  '세종',
  '청주',
  '세종청주',
  'amx',
  '오전',
  '오후',
  '끄적',
  '정리',
  '작업',
  '수정',
  '확인',
  '진행',
  '기타',
  'md',
  '및',
  '등',
  'ㅣ',
])
