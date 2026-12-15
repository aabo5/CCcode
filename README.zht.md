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

<p align="center"><strong>只使用免費模型的 AI 程式設計代理。</strong></p>

<p align="center">
  <a href="https://www.npmjs.com/package/cccode-cli"><img alt="npm 版本" src="https://img.shields.io/npm/v/cccode-cli?style=flat-square"></a>
  <a href="https://github.com/aabo5/CCcode/releases/tag/v2.5.5"><img alt="GitHub 發布" src="https://img.shields.io/github/v/release/aabo5/CCcode?style=flat-square&label=release"></a>
  <a href="https://github.com/aabo5/CCcode/actions/workflows/cccode-check.yml"><img alt="CI 狀態" src="https://img.shields.io/github/actions/workflow/status/aabo5/CCcode/cccode-check.yml?style=flat-square&branch=final-readiness&label=CI"></a>
  <img alt="授權：MIT" src="https://img.shields.io/badge/license-MIT-blue?style=flat-square">
</p>

<p align="center">
  CCcode 是 <a href="https://github.com/anomalyco/opencode">OpenCode</a> 2.5.1（MIT）的分支，並增加了<br>
  免費模型強制、持久化檢查點、多代理團隊、基於證據的驗證以及雜湊鏈稽核日誌。<br>
  主命令為 <code>cccode</code>；舊版 <code>opencode</code>/<code>opencode2</code> 命令保留為相容別名。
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
  <img src=".github/assets/cccode-install.png" alt="CCcode 終端：安裝 cccode-cli 並執行 CCcode 命令" width="860">
</p>

---

## 安裝

CCcode 以 npm 套件 **`cccode-cli`** 形式散佈（裸名稱 `cccode` 在 npm 上不可用）。
支援的平台：**Windows x64** 和 **Linux x64 (glibc)**，需支援 AVX2 的 CPU。

### 1. 使用 npm 安裝（建議）

你需要 Node.js/npm。無需 Bun、無需複製儲存庫、無需編譯器——npm 只執行
安裝程式，後者在更換平台二進位檔前會先驗證它能否執行。

```bash
npm install -g cccode-cli
```

> [!TIP]
> 在最新版 npm 上，若安裝時提示安裝指令碼被封鎖，請重新執行：
> `npm install -g --allow-scripts=cccode-cli cccode-cli`。

### 2. 驗證安裝

```bash
cccode --version   # 預期輸出：cccode v2.5.5
```

### 3. 執行 CCcode

```bash
cd your-project
cccode
```

首次啟動時，請設定至少包含一個**免費**模型的服務提供者。正式版本強制
只允許免費模型：付費與費用未知的模型不具資格。用以下命令查看具資格
的模型：

```bash
cccode models --free
cccode models --why provider/model   # 說明每項資格判定
```

### 備選：curl 安裝程式（Linux）

```bash
curl -fsSL https://aabo5.github.io/CCcode/v2/install | bash
```

安裝到 `~/.cccode/bin`，並透過 CCcode 簽章更新來源進行更新。Windows 請使用上方的 npm 安裝方式。

### 更新與卸載

```bash
cccode upgrade                  # 簽章更新來源（npm 或 curl 安裝皆可）
npm install -g cccode-cli@latest
npm uninstall -g cccode-cli     # 預設保留你的 CCcode 資料，除非你自行刪除
```

### 發布製品與從原始碼建置

從 [GitHub v2.5.2 發布頁面](https://github.com/aabo5/CCcode/releases/tag/v2.5.5)
下載啟動器/平台 tarball 以及 `SHA256SUMS.txt` 與 `provenance.json`，驗證
總和檢查碼，然後用 npm 安裝這些 tarball。完整指南——總和檢查碼驗證、
支援平台矩陣、首次執行說明與從原始碼建置——見 **[INSTALLATION.md](INSTALLATION.md)**。

> [!NOTE]
> 桌面應用不在首個 CLI 發布範圍內（其安裝程式仍需正式簽章/公證）。請使用上方的 CLI。

---

## 功能

- **天生只用免費模型** — 正式版本只允許經驗證零成本的模型；資格、促銷
  與拒絕原因都可透過 `cccode models --why` 說明。
- **持久化檢查點** — 附副作用分類的任務日誌，安全復原而非盲目重播。
- **多代理團隊** — 依賴把關任務圖、附溯源框架的訊息、工作樹隔離與
  受控合併。
- **基於證據的驗證** — 由需求/證據記錄與程式碼狀態指紋支撐的完成把關。
- **稽核日誌** — 雜湊鏈本機稽核軌跡，附權限預設、機密遮罩與從不刪
  除稽核記錄的保留清理。
- **專案記憶** — 在 `.cccode/memory/` 中以本機 Markdown 保存已完成工作階段的摘要，可用 `cccode memory search` 搜尋；無需伺服器或雲端服務。
- **簽章更新** — 更新來源與安裝程式均經 Ed25519 簽章，套用前先驗證。

## 命令

<p align="center">
  <img src=".github/assets/cccode-help.png" alt="cccode --help 輸出" width="860">
</p>

| 命令 | 說明 |
|---|---|
| `cccode models --free` | 列出具資格的免費模型 |
| `cccode audit list` / `verify` | 查看並驗證稽核日誌 |
| `cccode team list` / `status` | 查看代理團隊 |
| `cccode db check` / `backup` | 檢查並備份所有 CCcode 資料庫 |
| `cccode service status` | 顯示背景服務 |
| `cccode upgrade` | 透過 CCcode 簽章來源更新 |
| `cccode run "<訊息>"` | 從 Shell 執行一次性任務 |

完整命令參考見 `cccode --help`。

---

## 文件

- **[INSTALLATION.md](INSTALLATION.md)** — 安裝、更新、卸載與從原始碼建置的完整指南
- **[docs/cccode/FINAL_PRODUCTION_READINESS.md](docs/cccode/FINAL_PRODUCTION_READINESS.md)** — 2.5.2 發布驗證記錄
- **[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)** — 上游與相依宣告

## 貢獻

歡迎在 [GitHub](https://github.com/aabo5/CCcode) 提交 issue 與 pull request。
提交 pull request 前請先閱讀 [CONTRIBUTING.md](CONTRIBUTING.md)。

## 授權與上游

CCcode 採用 MIT 授權（見 [LICENSE](LICENSE)）。它源自
[OpenCode](https://github.com/anomalyco/opencode) 2.5.1（MIT）；內部
`@opencode/*` 套件名為相容性而保留。CCcode 是獨立專案，與 OpenCode 團隊無關。
