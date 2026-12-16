<pre align="center">
 ███         █████████    █████████                        █████
░░░███      ███░░░░░███  ███░░░░░███                      ░░███
  ░░░███   ███     ░░░  ███     ░░░   ██████   ██████   ███████   ██████
    ░░░███░███         ░███          ███░░███ ███░░███ ███░░███  ███░░███
     ███░ ░███         ░███         ░███ ░░░ ░███ ░███░███░███ ░████████
   ███░   ░░███     ███░░███     ███░███  ███░███░███ ░███░███ ░████
 ███░      ░░█████████  ░░█████████ ░░██████ ░░██████ ░░████████░ ██████
░░░         ░░░░░░░░░    ░░░░░░░░░   ░░░░░░   ░░░░░░   ░░░░░░░░  ░░░░░░
</pre>

<h1 align="center">CCcode</h1>

<p align="center"><strong>무료 모델만 사용하는 AI 코딩 에이전트입니다.</strong></p>

<p align="center">
  <a href="https://www.npmjs.com/package/cccode-cli"><img alt="npm 버전" src="https://img.shields.io/npm/v/cccode-cli?style=flat-square"></a>
  <a href="https://github.com/aabo5/CCcode/releases/tag/v2.6.0"><img alt="GitHub 릴리스" src="https://img.shields.io/github/v/release/aabo5/CCcode?style=flat-square&label=release"></a>
  <a href="https://github.com/aabo5/CCcode/actions/workflows/cccode-check.yml"><img alt="CI 상태" src="https://img.shields.io/github/actions/workflow/status/aabo5/CCcode/cccode-check.yml?style=flat-square&branch=final-readiness&label=CI"></a>
  <img alt="라이선스: MIT" src="https://img.shields.io/badge/license-MIT-blue?style=flat-square">
</p>

<p align="center">
  CCcode는 <a href="https://github.com/anomalyco/opencode">OpenCode</a> 2.5.1(MIT)의 포크로,<br>
  무료 모델 강제, 영속 체크포인트, 멀티 에이전트 팀, 증거 기반 검증,<br>
  해시 체인 감사 로그를 추가했습니다. 기본 명령은 <code>cccode</code>이며 레거시 <code>opencode</code>/<code>opencode2</code> 별칭은 호환성용으로 유지됩니다.
</p>

<p align="center">
  <a href="README.md">English</a> |
  <a href="README.zh.md">简体中文</a> |
  <a href="README.zht.md">繁體中文</a> |
  <a href="README.ko.md">한국어</a> |
  <a href="README.de.md">Deutsch</a> |
  <a href="README.es.md">Español</a> |
  <a href="README.fr.md">Français</a> |
  <a href="README.it.md">Italiano</a> |
  <a href="README.da.md">Dansk</a> |
  <a href="README.ja.md">日本語</a> |
  <a href="README.pl.md">Polski</a> |
  <a href="README.ru.md">Русский</a> |
  <a href="README.bs.md">Bosanski</a> |
  <a href="README.ar.md">العربية</a> |
  <a href="README.no.md">Norsk</a> |
  <a href="README.br.md">Português (Brasil)</a> |
  <a href="README.th.md">ไทย</a> |
  <a href="README.tr.md">Türkçe</a> |
  <a href="README.uk.md">Українська</a> |
  <a href="README.bn.md">বাংলা</a> |
  <a href="README.gr.md">Ελληνικά</a> |
  <a href="README.vi.md">Tiếng Việt</a>
</p>

<p align="center">
  <img src=".github/assets/cccode-install.png" alt="CCcode 터미널: cccode-cli 설치 및 CCcode 명령 실행" width="860">
</p>

---

## 설치

CCcode는 npm 패키지 **`cccode-cli`**로 배포됩니다(단독 `cccode` 이름은 npm에서
사용할 수 없습니다). 지원 플랫폼은 AVX2 지원 CPU의 **Windows x64**와
**Linux x64(glibc)**입니다.

### 1. npm으로 설치(권장)

Node.js/npm이 필요합니다. Bun, 저장소 복제, 컴파일러는 필요 없습니다. npm은
설치 프로그램만 실행하며, 설치 프로그램은 플랫폼 바이너리를 교체하기 전에
실행 가능 여부를 검증합니다.

```bash
npm install -g cccode-cli
```

> [!TIP]
> 최신 npm에서 설치 스크립트가 차단되었다는 경고가 나타나면 다음으로 다시
> 실행하세요: `npm install -g --allow-scripts=cccode-cli cccode-cli`.

### 2. 설치 확인

```bash
cccode --version   # 예상 출력: cccode v2.6.0
```

### 3. CCcode 실행

```bash
cd your-project
cccode
```

첫 실행 시 **무료** 모델이 최소 하나 이상 있는 공급자를 구성하세요. 프로덕션
빌드는 무료 모델 선택만 강제합니다. 유료 모델과 비용을 알 수 없는 모델은
대상에서 제외됩니다. 대상 모델 확인:

```bash
cccode models --free
cccode models --why provider/model   # 각 자격 판정 설명
```

### 대체 방법: curl 설치 프로그램(Linux)

```bash
curl -fsSL https://aabo5.github.io/CCcode/v2/install | bash
```

`~/.cccode/bin`에 설치되며 CCcode 서명 업데이트 피드로 업데이트됩니다.
Windows에서는 위의 npm 설치를 사용하세요.

### 업데이트 및 제거

```bash
cccode upgrade                  # 서명된 업데이트 피드(npm 또는 curl 설치 공통)
npm install -g cccode-cli@latest
npm uninstall -g cccode-cli     # 직접 삭제하지 않는 한 CCcode 데이터는 유지됩니다
```

### 릴리스 아티팩트 및 소스에서 빌드

[GitHub v2.5.2 릴리스](https://github.com/aabo5/CCcode/releases/tag/v2.6.0)에서
런처/플랫폼 tarball과 `SHA256SUMS.txt`, `provenance.json`을 다운로드하고
체크섬을 검증한 뒤 npm으로 tarball을 설치하세요. 전체 가이드(검증된
체크섬, 지원 플랫폼 표, 첫 실행 참고 사항, 소스에서 빌드)는
**[INSTALLATION.md](INSTALLATION.md)**를 참조하세요.

> [!NOTE]
> 데스크톱 앱은 초기 CLI 릴리스에 포함되지 않습니다(설치 관리자에게 프로덕션
> 서명/공증이 아직 필요합니다). 위의 CLI를 사용하세요.

---

## 기능

- **처음부터 무료만** — 프로덕션 빌드는 검증된 무비용 모델만 허용하며,
  자격, 프로모션, 거부는 `cccode models --why`로 설명할 수 있습니다.
- **영속 체크포인트** — 부작용 분류가 있는 작업 저널로 맹목적 재생 대신
  안전한 복구를 제공합니다.
- **멀티 에이전트 팀** — 의존성 게이트 작업 그래프, 출처 프레임 메시지,
  worktree 격리, 게이트 병합.
- **증거 기반 검증** — 요구사항/증거 기록과 코드 상태 지문을 뒷받침하는
  완료 게이트.
- **감사 로그** — 권한 프리셋, 시크릿 마스킹, 감사 기록을 절대 삭제하지
  않는 보관 정리 기능을 갖춘 해시 체인 로컬 감사 추적.
- **프로젝트 메모리** — 완료된 세션의 요약을 `.cccode/memory/`에 로컬 Markdown으로 저장하고 `cccode memory search`로 검색할 수 있습니다. 서버나 클라우드가 필요 없습니다.
- **서명된 업데이트** — 업데이트 피드와 설치 프로그램은 Ed25519로 서명되어
  적용 전에 검증됩니다.

## 명령

<p align="center">
  <img src=".github/assets/cccode-help.png" alt="cccode --help 출력" width="860">
</p>

| 명령 | 설명 |
|---|---|
| `cccode models --free` | 대상 무료 모델 목록 |
| `cccode audit list` / `verify` | 감사 로그 확인 및 검증 |
| `cccode team list` / `status` | 에이전트 팀 확인 |
| `cccode db check` / `backup` | 모든 CCcode 데이터베이스 검사 및 백업 |
| `cccode service status` | 백그라운드 서버 표시 |
| `cccode upgrade` | CCcode 서명 피드로 업데이트 |
| `cccode run "<메시지>"` | 셸에서 일회성 작업 실행 |

전체 명령 참조는 `cccode --help`를 실행하세요.

---

## 문서

- **[INSTALLATION.md](INSTALLATION.md)** — 설치, 업데이트, 제거, 소스에서 빌드의 정확한 가이드
- **[docs/cccode/FINAL_PRODUCTION_READINESS.md](docs/cccode/FINAL_PRODUCTION_READINESS.md)** — 2.5.2 릴리스 검증 기록
- **[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)** — 업스트림 및 종속성 고지

## 기여

[GitHub](https://github.com/aabo5/CCcode)에서 이슈와 풀 리퀘스트를 환영합니다.
풀 리퀘스트를 제출하기 전에 [CONTRIBUTING.md](CONTRIBUTING.md)를 읽어 주세요.

## 라이선스 및 업스트림

CCcode는 MIT 라이선스로 배포됩니다([LICENSE](LICENSE) 참조). 이는
[OpenCode](https://github.com/anomalyco/opencode) 2.5.1(MIT)의 포크이며,
내부 `@opencode/*` 패키지 이름은 호환성을 위해 유지됩니다. CCcode는 독립
프로젝트이며 OpenCode 팀과 제휴 관계가 없습니다.
