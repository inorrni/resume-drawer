-- Supabase 어드바이저 Critical 해소: "RLS Disabled in Public — public.spatial_ref_sys"
--
-- 원인: init 에서 `create extension postgis` 를 기본 스키마(public)에 설치했다. 그러면 PostGIS 가
--   만드는 spatial_ref_sys 테이블이 PostgREST 노출 스키마에 들어가고, Supabase 기본 권한 때문에
--   anon 롤에 SELECT 뿐 아니라 INSERT/UPDATE/DELETE/TRUNCATE 까지 붙는다.
--   (실측: 원격에 anon key 로 INSERT 하면 권한 거부가 아니라 CHECK 제약 위반 23514 가 떴다 =
--    권한 검사는 통과. 즉 유효한 srid 면 익명 사용자가 쓰거나 지울 수 있었다.)
--
-- 왜 이 방법인가: 이 테이블 소유자는 supabase_admin 이고 postgres 롤은 그 멤버가 아니라서,
--   아래 세 가지가 모두 막힌다(로컬에서 직접 확인).
--     alter table public.spatial_ref_sys enable row level security;  → must be owner of table
--     revoke all on public.spatial_ref_sys from anon, authenticated; → no privileges could be revoked
--     alter extension postgis set schema extensions;                 → does not support SET SCHEMA
--   그래서 노출되지 않는 extensions 스키마(pgcrypto·uuid-ossp 가 있는 표준 위치)로 재설치한다.
--   PostgREST 는 extensions 스키마를 노출하지 않으므로 경고도, anon 쓰기 경로도 함께 사라진다.
--   authenticator 롤의 search_path 에 extensions 가 이미 포함돼 있어 기존 쿼리는 영향 없다.
--
-- 배경·적용 절차: docs/운영/이력서랍_셋업_배포_런북.md §3-5

-- 1) geography 값 백업. 지금은 두 컬럼 모두 쓰는 코드가 없어 NULL 이지만, 손으로 넣은 값이
--    있더라도 잃지 않도록 텍스트(EWKB hex)로 옮겨둔다.
alter table rd_profiles add column if not exists _home_point_bak text;
alter table rd_jobs     add column if not exists _location_point_bak text;
update rd_profiles set _home_point_bak     = home_point::text     where home_point is not null;
update rd_jobs     set _location_point_bak = location_point::text where location_point is not null;

-- 2) geography 타입에 의존하는 컬럼을 걷어낸 뒤 확장을 옮긴다.
--    (rd_jobs_point_gist 인덱스는 컬럼과 함께 사라진다. cascade 는 일부러 쓰지 않는다 —
--     예상 못 한 의존 객체가 있으면 조용히 지우지 말고 실패해야 한다.)
alter table rd_profiles drop column if exists home_point;
alter table rd_jobs     drop column if exists location_point;

drop extension if exists postgis;
create extension postgis with schema extensions;

-- 3) 컬럼·인덱스·값 복원.
alter table rd_profiles add column home_point     extensions.geography(Point, 4326);
alter table rd_jobs     add column location_point extensions.geography(Point, 4326);

update rd_profiles set home_point     = _home_point_bak::extensions.geography     where _home_point_bak is not null;
update rd_jobs     set location_point = _location_point_bak::extensions.geography where _location_point_bak is not null;

alter table rd_profiles drop column _home_point_bak;
alter table rd_jobs     drop column _location_point_bak;

create index if not exists rd_jobs_point_gist on rd_jobs using gist (location_point);
