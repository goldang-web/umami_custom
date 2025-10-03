# Repository Guidelines

## 프로젝트 구조 및 모듈 구성
- Next.js 15 애플리케이션은 `src/`에 집중됩니다.
- `src/app`: 라우트, 레이아웃, 서버 액션.
- `src/components`: 공용 UI 컴포넌트.
- `src/tracker`: 추적 스크립트 번들.
- `src/lib`·`src/queries`: 서비스 함수와 데이터 접근.
- `src/store`: Zustand 상태 컨테이너.
- `src/styles`: 전역 스타일과 토큰.
- `src/lang`: 다국어 메시지.
- `public/`: 정적 자산.
- `cypress/e2e`: 사용자 여정 E2E 스펙.
- `prisma/`: 스키마와 마이그레이션.
- `scripts/`: 빌드·데이터 준비 스크립트.

## 빌드·테스트·개발 명령어
- `npm run dev`: 로컬 대시보드를 3000번 포트에서 실행.
- `npm run dev-turbo`: 터보팩 프로파일링.
- `npm run build`: 앱·트래커·지오 데이터 번들 생성.
- `npm run start`: 빌드 결과를 프로덕션 모드로 기동.
- `npm run build-db`: Prisma 클라이언트를 재생성.
- `npm run build-tracker`: `src/tracker` 롤업 번들.
- `npm run check-env`: 필수 환경 변수 검증.
- `npm run lint`: ESLint·Prettier 규칙 적용.
- `npm test`: Jest 단위 테스트.
- `npm run cypress-run`: CI용 E2E 시나리오.
- `npm run cypress-open`: 브라우저 디버깅 세션.

## 코딩 스타일 및 네이밍 규칙
- TypeScript 함수형 컴포넌트를 우선 사용.
- 내부 경로는 `@/` 별칭으로 임포트.
- Prettier·ESLint가 두 칸 들여쓰기와 작은따옴표를 강제.
- 컴포넌트 파일은 PascalCase, 커스텀 훅은 `useThing` 패턴.
- 공용 유틸리티는 camelCase 순수 함수로 작성.
- CSS Module은 컴포넌트와 같은 폴더에 배치하고 전역 규칙만 `src/styles`에 둡니다.

## 테스트 가이드라인
- Jest는 `*.test.ts(x)`와 `__tests__` 폴더를 자동 탐색.
- Prisma 클라이언트와 외부 API는 모킹하여 결정성을 확보.
- Cypress 스펙은 `cypress/e2e`, 픽스처는 `cypress/fixtures`에 둡니다.
- 반복 플로우는 기존 커스텀 명령을 사용합니다.
- PR 전 `npm test`와 관련 Cypress 스크립트를 실행하고 결과를 기록합니다.

## 커밋 및 PR 가이드라인
- 커밋 메시지는 명령형으로 작성. 예: `tracker: allowlist 적용`.
- 하나의 커밋에는 연관 변경만 포함합니다.
- PR 본문에 문제, 해결, 테스트, 환경 변수 변경을 요약합니다.
- UI·추적 변경 시 스크린샷 또는 로그를 첨부합니다.
- 관련 이슈 링크와 담당 리뷰어를 지정하고 CI 통과 후 병합합니다.

## 보안 및 설정 팁
- 시크릿은 `.env.local` 또는 배포 환경 변수에만 저장합니다.
- 설정 변경 뒤 `npm run check-env`로 필수 키를 검증합니다.
- 도메인 필터 조정 시 `DEBUG_DOMAIN_CHECK=true`로 로그 확인 후 해제합니다.
- DB 변경은 Prisma 마이그레이션으로 관리합니다.

## 문서 작성 규칙
- 문단마다 빈 줄을 둬 줄바꿈을 명확히 합니다.
- 목록은 항목별 한 줄로 유지합니다.
- 80자 이상 문장은 둘로 나눠 가독성을 높입니다.
