# 우마미 커스텀 분석 대시보드

도메인 요약, 방문자 흐름, 사이트별 허용 도메인을 한국 서비스 운영에 맞게 강화한 우마미(Umami) 대시보드입니다. 간단한 설정만으로 여러 서비스의 트래픽을 안전하게 수집하고, 중복 집계 없이 깔끔한 리포트를 제공합니다.

---

## 설치 절차

1. **레포지토리 복제 및 의존성 설치**
   ```bash
   git clone https://github.com/DokGae/umami-custom.git
   cd umami-custom
   npm install
   ```
2. **환경 변수 파일 생성**
   ```bash
   cp .env.example .env.local
   ```
   `.env.local` 안에 아래 값을 반드시 입력합니다.
   ```bash
   DATABASE_URL=postgresql://<user>:<password>@<neon-host>/<db>?sslmode=require
   APP_SECRET=<32자 이상 임의 문자열>
   ```
   ※ `DATABASE_URL`에는 Neon에서 발급받은 연결 문자열을 그대로 사용해야 Vercel 배포 시 오류가 없습니다.
3. **데이터베이스 초기화**
   ```bash
   npx prisma db push
   npx prisma generate
   ```
4. **로컬 서버 실행**
   ```bash
   npm run dev
   ```
   브라우저에서 `http://localhost:3000`으로 접속합니다.

---

## Vercel 배포

1. GitHub에 코드를 푸시한 뒤 Vercel 대시보드에서 레포지토리를 가져옵니다.
2. "Environment Variables" 항목에 `DATABASE_URL`만 등록합니다. (APP_SECRET은 기본값으로 충분하며 별도 입력이 필요 없습니다.)
3. 배포를 시작하면 Vercel이 `npm install` → `npm run build` 순서로 자동 처리합니다.
4. 배포가 완료되면 `https://<vercel-domain>/script.js`가 추적 스크립트 주소가 됩니다.

---

## 추적 스크립트 설치

운영 중인 웹사이트의 `<head>` 영역에 다음 스크립트를 추가합니다.
```html
<script
  defer
  src="https://<vercel-domain>/script.js"
  data-website-id="<대시보드에서 발급된 website id>"
></script>
```
같은 스크립트를 여러 사이트에 삽입하더라도, 대시보드에서 사이트별 허용 도메인을 지정하면 출처별로 안전하게 구분됩니다.

---

## 주요 명령어

| 명령 | 설명 |
|------|------|
| `npm run dev` | 개발 서버 실행 |
| `npm run build` | 프로덕션 번들 생성 |
| `npm run start` | 빌드 결과 실행 |
| `npm run lint` | 코드 품질 검사 |

---

## 커스텀 분석 기능

- **허용 도메인 관리 강화**: `Settings → Websites → Edit → Allowed Domains`에서 사이트별 화이트리스트를 설정합니다. 입력한 도메인은 기본값과 그 하위 도메인을 자동으로 허용하며, `shop.example.com`을 입력하면 `shop.example.com`과 `media.shop.example.com`처럼 하위 호스트까지 승인됩니다. `*.beta.example.com`과 같은 와일드카드 패턴도 지원합니다.
- **도메인 요약 트리**: 직접 유입, 루트 도메인, 세부 호스트를 폴더 구조로 정리하고, 합계가 All/Referrer/Domain 뷰에서 중복 표시되던 현상을 제거해 정확한 방문자 수를 제공합니다.
- **방문자 흐름 경로 정규화**: 한 사용자가 같은 호스트에 머물렀다가 이어서 이동할 경우 중복 표기를 제거해 “어느 호스트에서 얼마나 머물렀는지”를 한눈에 파악할 수 있습니다.

---

## 참고 자료

- 기반 프로젝트: [umami-software/umami](https://github.com/umami-software/umami)
- 라이선스: MIT
