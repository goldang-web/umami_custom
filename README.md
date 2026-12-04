# 우마미 커스텀 분석 대시보드

한국 서비스 운영에 맞게 수정한 Umami입니다.
Docker는 공식 Umami 이미지 대신 이 저장소의 커스텀 소스를 빌드합니다.

## Ubuntu 서버에 최초 설치

기존 DB 이전 없이 새 PostgreSQL DB를 만드는 절차입니다.
AI에게 이 README를 읽고 서버에 설치하라고 요청하면 됩니다.
기존 서비스와 포트를 먼저 확인하고, 충돌하는 경우 아래 포트 변경을 적용하세요.

### 1. Docker와 Git 설치

다음은 Ubuntu에서 실행하는 명령입니다.
이미 Docker Engine과 Compose 플러그인이 설치되어 있으면 설치 단계는 생략합니다.
호스팅에서 Docker 실행 권한과 외부 다운로드를 허용해야 합니다.
빌드 중 메모리가 부족하면 서버 자원이나 스왑을 확보하세요.

```bash
sudo apt-get update
sudo apt-get install -y ca-certificates curl git
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
sudo chmod a+r /etc/apt/keyrings/docker.asc
sudo tee /etc/apt/sources.list.d/docker.sources > /dev/null <<EOF
Types: deb
URIs: https://download.docker.com/linux/ubuntu
Suites: $(. /etc/os-release && echo "${UBUNTU_CODENAME:-$VERSION_CODENAME}")
Components: stable
Architectures: $(dpkg --print-architecture)
Signed-By: /etc/apt/keyrings/docker.asc
EOF
sudo apt-get update
sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
sudo systemctl enable --now docker
sudo docker compose version
```

기존 Docker나 containerd 패키지와 충돌하면 임의로 삭제하지 마세요.
기존 서비스 영향을 확인하고 공식 설치 문서의 충돌 패키지 안내를 따르세요.

일반 사용자로 `docker` 명령을 쓰려면 다음을 실행하고 SSH에 다시 접속합니다.
Docker 그룹은 관리자 수준의 권한을 가지므로 배포 계정에만 부여하세요.

```bash
sudo usermod -aG docker "$USER"
```

그룹 설정을 하지 않는 경우 이후 Docker 명령 앞에 `sudo`를 붙입니다.

공식 설치 안내: https://docs.docker.com/engine/install/ubuntu/

### 2. 소스 받기

```bash
git clone https://github.com/goldang-web/umami_custom.git
cd umami_custom
```

비공개 저장소라면 GitHub 인증 또는 서버용 SSH 키가 필요합니다.
이미 저장소를 받았다면 해당 디렉터리에서 업데이트합니다.

```bash
git pull --ff-only origin main
```

### 3. 실행

```bash
docker compose up -d --build
```

별도의 Node.js, npm, PostgreSQL 설치나 환경 변수 파일 생성은 필요 없습니다.
Docker가 Node.js 환경에서 커스텀 앱을 빌드하고 PostgreSQL 15를 실행합니다.
DB 준비 후 마이그레이션을 적용하며, 새 DB에 관리자 계정을 생성합니다.
이미지 및 지역 DB 다운로드를 위해 최초 빌드에는 인터넷 연결이 필요합니다.

- 접속 주소: `http://서버IP:9999`
- 초기 Umami 아이디: `admin`
- 초기 Umami 비밀번호: `admin`
- PostgreSQL 사용자 / 비밀번호: `admin` / `admin`
- PostgreSQL DB 이름: `umami`
- 앱의 DB 주소: `db:5432` (Docker 내부 전용, 외부 공개 없음)

로그인 후 Umami 설정의 프로필에서 로그인 비밀번호를 변경하세요.
재시작이나 업데이트 시 변경한 로그인 비밀번호는 초기화되지 않습니다.
Umami 화면의 비밀번호 변경은 PostgreSQL 계정 비밀번호를 바꾸지 않습니다.
앱 보안 키는 최초 실행 시 자동 생성하고 별도 볼륨에 보관합니다.

서버 방화벽과 호스팅 보안 그룹에서 사용할 앱 포트를 허용해야 합니다.
Docker 공개 포트에는 UFW 규칙이 예상대로 적용되지 않을 수 있으므로,
접근 제한은 호스팅 방화벽과 바인딩 주소까지 확인하세요.

### 4. 실행 확인

```bash
docker compose ps
docker compose logs --tail=100 umami
curl --fail http://127.0.0.1:9999/api/heartbeat
```

`db`와 `umami`가 정상 실행되고 heartbeat 요청이 성공해야 합니다.
브라우저에서 로그인하고 사이트를 등록한 후 추적 스크립트를 설치하세요.
실제 사이트를 방문해 대시보드에 방문 기록이 쌓이는지 확인합니다.

## 포트 변경과 도메인 연결

기본 외부 포트는 `9999`, 앱 컨테이너 내부 포트도 `3000`입니다.
다른 서비스가 9999번을 사용하면 프로젝트 폴더의 `.env`에 지정합니다.
기존 `.env`가 있다면 파일을 덮어쓰지 말고 해당 항목만 수정하세요.

```dotenv
UMAMI_PORT=3100
```

이후 아래 명령으로 반영하면 `http://서버IP:3100`으로 접속합니다.

```bash
docker compose up -d --build
```

## HTTPS 연결 필수 안내

**HTTPS 사이트에는 HTTP 트래킹 코드를 설치하지 마세요.**
예를 들어 `https://hera119.com`에서 아래 HTTP 주소를 불러오면,
브라우저가 혼합 콘텐츠(Mixed Content)로 스크립트를 차단하여 추적되지 않습니다.

```text
http://서버IP:9999/script.js
```

해결 방법은 Umami 서버에 전용 도메인과 HTTPS 인증서를 연결하는 것입니다.
IP 주소 앞의 http를 https로 바꾸는 것만으로는 해결되지 않습니다.

### 예시: state.hera119.com 연결

1. DNS에 A 레코드 `state`를 추가하고 분석 서버의 공인 IP를 지정합니다.
2. DNS가 올바른 서버를 가리키는지 확인합니다.
3. 서버 방화벽과 호스팅 보안 그룹에서 80번과 443번 포트를 허용합니다.
4. 기존 웹서버와 포트를 확인하고 Nginx에 전용 도메인 설정을 추가합니다.
5. Nginx는 `http://127.0.0.1:9999`의 앱으로 요청을 전달합니다.
6. Let’s Encrypt 등으로 해당 도메인의 인증서와 자동 갱신을 설정합니다.
7. HTTPS 접속과 script.js 응답, 실제 방문 수집을 확인합니다.

서버에 Nginx나 Apache, Caddy 등이 이미 있다면 기존 구성을 활용하세요.
기존 서비스 설정을 덮어쓰거나 같은 포트에 다른 웹서버를 중복 실행하지 마세요.
이 예시는 웹서버가 Docker 컨테이너 밖의 Ubuntu 호스트에서 실행되는 구성입니다.

프로젝트 폴더의 `.env`에 다음 두 항목을 설정합니다.
기존 파일이 있다면 다른 값을 보존하고 해당 항목만 변경합니다.

```dotenv
UMAMI_BIND_ADDRESS=127.0.0.1
UMAMI_PORT=9999
```

반영 명령은 다음과 같습니다.

```bash
docker compose up -d --build
```

Nginx는 원래 Host, X-Forwarded-For, X-Forwarded-Proto를 전달해야 합니다.
외부 접속은 HTTPS의 443번 포트를 사용하고,
9999번은 서버 내부 프록시 연결에만 사용합니다.
이 설정 이후 외부에서 `http://서버IP:9999`로 직접 접속할 수 없는 것은 정상입니다.

### HTTPS 주소로 접속해서 트래킹 코드 복사

브라우저에서 `https://state.hera119.com`으로 Umami에 접속합니다.
설정의 Tracking code 탭에서 코드를 다시 복사하면 기본적으로 다음처럼 생성됩니다.

```html
<script
  defer
  src="https://state.hera119.com/script.js"
  data-website-id="대시보드에서-발급된-사이트-ID"
></script>
```

기본 설정에서는 현재 Umami에 접속한 주소를 기준으로 코드가 생성됩니다.
HTTP IP 주소로 접속하면 HTTP 코드가 나오므로 HTTPS 도메인으로 접속하세요.
별도의 hostUrl이나 전체 URL 형태의 트래커 이름을 지정했다면 그 설정이 우선합니다.
이미 사이트에 설치한 HTTP 코드는 자동으로 바뀌지 않으므로 직접 교체해야 합니다.
Website ID와 기존 DB 데이터는 그대로 유지됩니다.

Domain과 허용 도메인에는 방문을 수집할 사이트인 `hera119.com`을 사용합니다.
분석 서버 주소인 `state.hera119.com`으로 바꿀 필요는 없습니다.
허용 도메인을 비우면 같은 사이트 ID로 여러 도메인에서 수집할 수 있습니다.
입력하면 해당 도메인과 그 하위 도메인으로 수집 출처를 제한합니다.

### 서버 AI에게 요청할 작업

> 이 README의 HTTPS 연결 절차를 진행해줘.
> state.hera119.com의 DNS가 이 서버 IP를 가리키는지 먼저 확인해줘.
> 기존 서비스에 영향 없이 웹서버에서 로컬 9999번의 Umami로 연결하고,
> HTTPS 인증서와 자동 갱신을 설정해줘.
> 호스트의 9999번은 127.0.0.1에만 바인딩해줘.
> 최종적으로 HTTPS 대시보드, script.js, 추적 요청과 방문 기록까지 확인해줘.

## 코드 업데이트

저장소 디렉터리에서 실행합니다.
`git pull`이 실패하면 원인을 해결한 뒤 빌드 명령을 실행하세요.

```bash
git pull --ff-only origin main
docker compose up -d --build
docker compose ps
```

새 코드를 서버에서 빌드하고 앱 컨테이너를 교체합니다.
교체 중 잠깐 접속이 끊길 수 있으며 DB 볼륨과 보안 키는 유지됩니다.
새 DB 마이그레이션이 있으면 앱 시작 시 적용합니다.
DB 스키마가 변경되는 업데이트 전에는 아래 백업을 먼저 실행하세요.

## 중지와 데이터 보관

```bash
docker compose down
docker compose up -d
```

일반 `down`은 컨테이너만 제거하며 DB 데이터 볼륨을 보존합니다.
`docker compose down -v`는 DB와 보안 키 볼륨까지 삭제하므로 실행하지 마세요.
프로젝트 폴더 이름을 바꾸면 다른 볼륨이 연결될 수 있으니 경로를 유지하세요.
서버 재부팅 후에는 Docker가 기존 컨테이너를 자동 실행합니다.

## DB 백업

저장소 밖의 접근 제한된 위치에 백업합니다.
실행 예시는 다음과 같습니다.

```bash
mkdir -p "$HOME/umami-backups"
chmod 700 "$HOME/umami-backups"
(umask 077; docker compose exec -T db pg_dump -U admin -d umami -Fc > "$HOME/umami-backups/umami-$(date +%Y%m%d-%H%M%S).dump")
```

명령이 성공했는지와 백업 파일 크기를 확인하세요.
정기 백업을 설정하고 별도 서버나 저장소에도 사본을 보관하세요.
앱 보안 키가 담긴 `umami-runtime` 볼륨도 별도로 보관하면 좋습니다.
복구는 운영 DB를 덮어쓰므로 대상과 백업 파일을 확인한 뒤 진행합니다.

## AI 작업 지침

- 기존 서비스, Docker 설치 상태, 디스크와 메모리, 포트 충돌을 먼저 확인합니다.
- 이 저장소를 빌드하며 공식 Umami 이미지로 대체하지 않습니다.
- 기존 DB 이전은 하지 않고 새 DB에서 최초 로그인 `admin / admin`을 사용합니다.
- 기존 볼륨이 있으면 계정이나 DB 비밀번호를 임의로 초기화하지 않습니다.
- 기존 `.env`가 있어도 다른 환경의 DB URL을 컨테이너에 전달하지 않습니다.
- 비밀번호와 보안 키, 환경 변수 전체 내용을 Git이나 작업 로그에 남기지 않습니다.
- PostgreSQL 5432번 포트는 외부에 공개하지 않습니다.
- heartbeat, 로그인, 추적 데이터 수집까지 확인한 뒤 설치 완료를 보고합니다.
- 최종 보고에는 접속 주소, 포트, 설치 경로, 사용한 Git 커밋을 기록합니다.

## Vercel 및 로컬 개발

Docker 배포 설정은 Vercel의 Next.js 빌드 방식을 변경하지 않습니다.
Vercel에서는 별도 PostgreSQL의 `DATABASE_URL`과 `DIRECT_DATABASE_URL`,
임의의 긴 `APP_SECRET`을 환경 변수로 설정합니다.
Docker 내부 주소인 `db:5432`는 Vercel에서 사용할 수 없습니다.
Docker 전용 초기화의 `admin / admin` 설정은 Vercel 배포에 적용되지 않습니다.

로컬 개발에서는 PostgreSQL 연결 정보를 `.env`에 넣고 실행합니다.

```bash
npm ci
npm run build-db
npm run check-db
npm run dev
```

## 추적 스크립트 설치

대시보드에서 사이트를 등록하고 발급된 사이트 ID를 사용합니다.

```html
<script
  defer
  src="https://분석도메인/script.js"
  data-website-id="사이트-ID"
></script>
```

## 커스텀 분석 기능

- **허용 도메인 관리 강화**: `Settings → Websites → Edit → Allowed Domains`에서 사이트별 화이트리스트를 설정합니다. 입력한 도메인은 기본값과 그 하위 도메인을 자동으로 허용하며, `shop.example.com`을 입력하면 `shop.example.com`과 `media.shop.example.com`처럼 하위 호스트까지 승인됩니다. `*.beta.example.com`과 같은 와일드카드 패턴도 지원합니다.
- **도메인 요약 트리**: 직접 유입, 루트 도메인, 세부 호스트를 폴더 구조로 정리하고, 합계가 All/Referrer/Domain 뷰에서 중복 표시되던 현상을 제거해 정확한 방문자 수를 제공합니다.
- **방문자 흐름 경로 정규화**: 한 사용자가 같은 호스트에 머물렀다가 이어서 이동할 경우 중복 표기를 제거해 “어느 호스트에서 얼마나 머물렀는지”를 한눈에 파악할 수 있습니다.

---

## 참고 자료

- 기반 프로젝트: [umami-software/umami](https://github.com/umami-software/umami)
- 라이선스: MIT
