# Umami Analytics - 도메인 제한 버전

<p align="center">
  <img src="https://content.umami.is/website/images/umami-logo.png" alt="Umami Logo" width="100">
  <br><br>
  <strong>🔒 특정 도메인에서만 트래픽을 수집하는 보안 강화된 Umami Analytics</strong>
</p>

---

## 📋 목차
- [✨ 주요 기능](#-주요-기능)
- [🛠 구현 내용](#-구현-내용)
- [⚙️ 환경변수 설정](#️-환경변수-설정)
- [🚀 Vercel 배포 가이드](#-vercel-배포-가이드)
- [📊 사용 방법](#-사용-방법)
- [🔍 디버깅](#-디버깅)
- [💡 실제 사용 예시](#-실제-사용-예시)
- [🔧 기술 스택](#-기술-스택)

## ✨ 주요 기능

### 1. 🛡️ 도메인 기반 접근 제어
- ✅ **허용된 도메인에서만 트래픽 수집** - 무단 트래킹 완벽 차단
- ✅ **서브도메인 자동 지원** - `mt82.my` 설정 시 `mail.mt82.my`, `shop.mt82.my` 등 모두 자동 허용
- ✅ **와일드카드 패턴 지원** - `*.example.com` 형식으로 유연한 설정
- ✅ **Origin/Referer 헤더 검증** - 보안 강화

### 2. 📈 Referrer 추적 개선
- ✅ **명확한 트래픽 소스 표시**
  - Direct: `(direct) → example.com/page`
  - 외부 유입: `google.com → example.com/product`
- ✅ **서브도메인 간 이동 추적** - 내부 트래픽 흐름 파악
- ✅ **페이지별 상세 분석** - 정확한 랜딩 페이지 확인

### 3. 🐛 디버깅 및 모니터링
- ✅ **상세한 디버깅 로그** - 도메인 검증 과정 추적
- ✅ **프로덕션 로그 지원** - `DEBUG_DOMAIN_CHECK=true`로 활성화
- ✅ **Vercel Functions 통합** - 실시간 로그 모니터링

## 🛠 구현 내용

### 📁 프로젝트 구조
```
src/
├── lib/
│   └── middleware/
│       └── verify.ts          # 도메인 검증 미들웨어 (신규)
└── app/
    └── api/
        └── send/
            └── route.ts       # 트래픽 수집 API (수정됨)
```

### 🔑 핵심 구현 사항

#### 1. **도메인 검증 미들웨어** (`verify.ts`)
```typescript
// 주요 함수
isAllowedHost(hostname)     // 호스트 허용 여부 확인
verifyRequest(request)       // 요청 검증
logVerification(result)      // 디버깅 로그
```

**특징:**
- 메인 도메인 입력 → 모든 서브도메인 자동 허용
- 와일드카드 패턴 지원
- Origin과 Referer 헤더 모두 체크

#### 2. **트래픽 수집 API 개선** (`route.ts`)
- Referrer 표시 형식 개선
- Direct 트래픽 명시적 표시
- 디버깅 로그 추가

## ⚙️ 환경변수 설정

### 필수 환경변수

| 변수명 | 설명 | 예시 |
|--------|------|------|
| `DATABASE_URL` | PostgreSQL 연결 문자열 | `postgresql://...` |
| `ALLOWED_HOST_PATTERNS` | 허용할 도메인 목록 (쉼표 구분) | `via119.love,hera119.com,mt82.my` |
| `APP_SECRET` | JWT 시크릿 키 | 랜덤 문자열 |
| `CLIENT_IP_HEADER` | 클라이언트 IP 헤더 | `x-forwarded-for` (Vercel용) |

### 선택적 환경변수

| 변수명 | 설명 | 기본값 |
|--------|------|--------|
| `DEBUG_DOMAIN_CHECK` | 디버깅 로그 활성화 | `false` |
| `STRICT_DOMAIN_CHECK` | 엄격 모드 (헤더 없으면 차단) | `false` |
| `DISABLE_BOT_CHECK` | 봇 체크 비활성화 | `false` |
| `REMOVE_TRAILING_SLASH` | URL 후행 슬래시 제거 | `false` |

### 📝 도메인 패턴 형식

| 패턴 | 허용되는 도메인 | 설명 |
|------|----------------|------|
| `example.com` | `example.com`, `*.example.com` | 메인 + 모든 서브도메인 |
| `*.example.com` | `sub.example.com`, `api.example.com` | 서브도메인만 (메인 제외) |
| `api.example.com` | `api.example.com` | 정확히 일치하는 도메인만 |

## 🚀 Vercel 배포 가이드

### 1️⃣ GitHub 저장소 준비
```bash
git clone https://github.com/your-username/umami-wildcard.git
cd umami-wildcard
git remote add origin https://github.com/your-username/umami-wildcard.git
git push -u origin main
```

### 2️⃣ Vercel Import
1. [Vercel Dashboard](https://vercel.com/dashboard) 접속
2. **"Import Project"** 클릭
3. GitHub 저장소 선택

### 3️⃣ 데이터베이스 설정

#### Supabase 사용 (권장)
1. [Supabase](https://supabase.com) 프로젝트 생성
2. Settings → Database → Connection String 복사
3. `DATABASE_URL`에 설정

#### Vercel Postgres 사용
1. Storage 탭 → Create Database → Postgres
2. 자동 생성된 URL 사용

### 4️⃣ 환경변수 설정
Settings → Environment Variables에서:
```bash
DATABASE_URL=postgresql://...
ALLOWED_HOST_PATTERNS=via119.love,hera119.com,mt82.my,herahera.my
APP_SECRET=your-random-secret-here
CLIENT_IP_HEADER=x-forwarded-for
DEBUG_DOMAIN_CHECK=true  # 초기 테스트용
```

### 5️⃣ Deploy
환경변수 저장 → Deploy 클릭

## 📊 사용 방법

### 1. 트래킹 코드 설치

**✅ 권장 방식 (Vercel 기본 도메인):**
```html
<script defer src="https://umami-wildcard.vercel.app/script.js" 
        data-website-id="f6206cf2-9f1e-4186-9525-2709b1f900e0"></script>
```

**커스텀 도메인 사용 시:**
```html
<script defer src="https://yt2424.com/script.js" 
        data-website-id="f6206cf2-9f1e-4186-9525-2709b1f900e0"></script>
```

> ⚠️ **중요**: Vercel 기본 도메인이 더 안정적입니다 (도메인 변경 영향 없음)

### 2. 대시보드 접속
- Vercel 도메인: `https://umami-wildcard.vercel.app`
- 커스텀 도메인: `https://yt2424.com`

### 3. 웹사이트 추가
1. Settings → Websites → Add Website
2. 도메인 입력 및 저장
3. Website ID 복사

## 🔍 디버깅

### 1. 디버깅 모드 활성화
```bash
DEBUG_DOMAIN_CHECK=true
```

### 2. 로그 확인 방법

#### Vercel Dashboard
1. Functions 탭 → Logs
2. `/api/send` 함수 선택
3. 실시간 로그 확인

#### Vercel CLI
```bash
vercel logs --follow
```

### 3. 주요 로그 메시지

**✅ 서브도메인 허용 성공:**
```
[isAllowedHost] Subdomain match found: {
  hostname: 'mail2.mt82.my',
  pattern: 'mt82.my',
  subdomainCheck: '.mt82.my',
  endsWith: true
}
```

**✅ Direct 트래픽:**
```
[DEBUG] Direct traffic detected: {
  targetHost: 'herahera.my',
  targetPath: '/page',
  referrerDomain: '(direct) → herahera.my/page'
}
```

**❌ 차단된 도메인:**
```
[verifyRequest] Referer allowed? false
Request blocked: Referer hostname 'blocked.com' is not in allowed patterns
```

### 4. 문제 해결

| 문제 | 해결 방법 |
|------|----------|
| 트래픽이 집계 안 됨 | 1. 환경변수 오타 확인<br>2. 재배포 완료 확인<br>3. Network 탭에서 `/api/send` 요청 확인 |
| 서브도메인 차단됨 | 메인 도메인이 정확히 설정되었는지 확인 |
| 로그가 안 보임 | `DEBUG_DOMAIN_CHECK=true` 설정 후 재배포 |

## 💡 실제 사용 예시

### 현재 설정 (2024.01.03)
```bash
ALLOWED_HOST_PATTERNS=via119.love,hera119.com,mt82.my,herahera.my,commanapplexmdejw.help
```

**결과:**
- ✅ `via119.love` + 모든 서브도메인 허용
- ✅ `hera119.com` + 모든 서브도메인 허용
- ✅ `mt82.my` + `mail2.mt82.my` 등 서브도메인 허용
- ✅ `herahera.my` + 모든 서브도메인 허용
- ❌ 위 목록에 없는 도메인은 모두 차단

### Referrer 표시 예시
```
(direct) → herahera.my
(direct) → mail2.mt82.my/login
google.com → via119.love/product
naver.com → hera119.com/blog
```

## 🔧 기술 스택

- **Framework**: Next.js 14.1.4 (App Router)
- **Language**: TypeScript
- **Database**: PostgreSQL + Prisma ORM
- **Analytics**: Umami Core
- **Deployment**: Vercel
- **Styling**: Tailwind CSS

## 📝 변경 로그

### v1.1.0 (2024.01.03)
- ✅ ESLint 규칙 준수 (console.log 예외 처리)
- ✅ 디버깅 로그 개선
- ✅ 서브도메인 처리 로직 검증

### v1.0.0 (2024.01.02)
- ✅ 도메인 기반 접근 제어 구현
- ✅ 서브도메인 자동 지원
- ✅ Referrer 표시 개선 ("출처 → 목적지")
- ✅ Direct 트래픽 명시적 표시
- ✅ 상세 디버깅 로그 시스템

## 📄 라이선스

MIT License - [Umami Software Inc.](https://github.com/umami-software/umami)

## 🤝 기여

이 프로젝트는 [Umami Analytics](https://github.com/umami-software/umami)를 기반으로 개선되었습니다.

### 기여 방법
1. Fork the Project
2. Create your Feature Branch (`git checkout -b feature/AmazingFeature`)
3. Commit your Changes (`git commit -m 'Add some AmazingFeature'`)
4. Push to the Branch (`git push origin feature/AmazingFeature`)
5. Open a Pull Request

---

<p align="center">
  <strong>문의사항이 있으시면 Issue를 생성해주세요!</strong>
  <br><br>
  Made with ❤️ by DokGae
</p>