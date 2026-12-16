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

<p align="center"><strong>只使用免费模型的 AI 编程智能体。</strong></p>

<p align="center">
  <a href="https://www.npmjs.com/package/cccode-cli"><img alt="npm 版本" src="https://img.shields.io/npm/v/cccode-cli?style=flat-square"></a>
  <a href="https://github.com/aabo5/CCcode/releases/tag/v2.6.0"><img alt="GitHub 发布" src="https://img.shields.io/github/v/release/aabo5/CCcode?style=flat-square&label=release"></a>
  <a href="https://github.com/aabo5/CCcode/actions/workflows/cccode-check.yml"><img alt="CI 状态" src="https://img.shields.io/github/actions/workflow/status/aabo5/CCcode/cccode-check.yml?style=flat-square&branch=final-readiness&label=CI"></a>
  <img alt="许可证：MIT" src="https://img.shields.io/badge/license-MIT-blue?style=flat-square">
</p>

<p align="center">
  CCcode 是 <a href="https://github.com/anomalyco/opencode">OpenCode</a> 2.5.1（MIT）的分支，并增加了<br>
  免费模型强制、持久化检查点、多智能体团队、基于证据的验证以及哈希链审计日志。<br>
  主命令为 <code>cccode</code>；旧版 <code>opencode</code>/<code>opencode2</code> 命令保留为兼容别名。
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
  <img src=".github/assets/cccode-install.png" alt="CCcode 终端：安装 cccode-cli 并运行 CCcode 命令" width="860">
</p>

---

## 安装

CCcode 以 npm 包 **`cccode-cli`** 形式分发（裸名称 `cccode` 在 npm 上不可用）。
支持的平台：**Windows x64** 和 **Linux x64 (glibc)**，需支持 AVX2 的 CPU。

### 1. 使用 npm 安装（推荐）

你需要 Node.js/npm。无需 Bun、无需克隆仓库、无需编译器——npm 只运行
安装程序，后者在替换平台二进制文件前会先验证它是否可运行。

```bash
npm install -g cccode-cli
```

> [!TIP]
> 在最新版 npm 上，如果安装时提示安装脚本被阻止，请重新运行：
> `npm install -g --allow-scripts=cccode-cli cccode-cli`。

### 2. 验证安装

```bash
cccode --version   # 预期输出：cccode v2.6.0
```

### 3. 运行 CCcode

```bash
cd your-project
cccode
```

首次启动时，请配置至少包含一个**免费**模型的服务提供商。正式版本强制
只允许免费模型选择：付费和费用未知的模型不符合资格。用以下命令查看
符合资格的模型：

```bash
cccode models --free
cccode models --why provider/model   # 解释每项资格判定
```

### 备选：curl 安装程序（Linux）

```bash
curl -fsSL https://aabo5.github.io/CCcode/v2/install | bash
```

安装到 `~/.cccode/bin`，并通过 CCcode 签名更新源进行更新。Windows 请使用上面的 npm 安装方式。

### 更新与卸载

```bash
cccode upgrade                  # 签名更新源（npm 或 curl 安装均可）
npm install -g cccode-cli@latest
npm uninstall -g cccode-cli     # 默认保留你的 CCcode 数据，除非你自行删除
```

### 发布制品与从源码构建

从 [GitHub v2.5.2 发布页面](https://github.com/aabo5/CCcode/releases/tag/v2.6.0)
下载启动器/平台 tarball 以及 `SHA256SUMS.txt` 和 `provenance.json`，验证
校验和，然后用 npm 安装这些 tarball。完整指南——校验和验证、支持平台
矩阵、首次运行说明和从源码构建——见 **[INSTALLATION.md](INSTALLATION.md)**。

> [!NOTE]
> 桌面应用不在首个 CLI 发布范围内（其安装程序仍需正式签名/公证）。请使用上面的 CLI。

---

## 功能

- **天生只用免费模型** — 正式版本只允许经验证零成本的模型；资格、促销
  和拒绝原因都可通过 `cccode models --why` 解释。
- **持久化检查点** — 带副作用分类的任务日志，安全恢复而非盲目重放。
- **多智能体团队** — 依赖门控任务图、带溯源框架的消息、工作树隔离和
  受控合并。
- **基于证据的验证** — 由需求/证据记录和代码状态指纹支撑的完成门禁。
- **审计日志** — 哈希链本地审计轨迹，带权限预设、密钥脱敏和从不删
  除审计记录的保留清理。
- **项目记忆** — 在 `.cccode/memory/` 中以本地 Markdown 保存已完成会话的摘要，可用 `cccode memory search` 搜索；无需服务器或云服务。
- **签名更新** — 更新源和安装程序均经 Ed25519 签名，应用前先验证。

## 命令

<p align="center">
  <img src=".github/assets/cccode-help.png" alt="cccode --help 输出" width="860">
</p>

| 命令 | 说明 |
|---|---|
| `cccode models --free` | 列出符合资格的免费模型 |
| `cccode audit list` / `verify` | 查看并验证审计日志 |
| `cccode team list` / `status` | 查看智能体团队 |
| `cccode db check` / `backup` | 检查并备份所有 CCcode 数据库 |
| `cccode service status` | 显示后台服务 |
| `cccode upgrade` | 通过 CCcode 签名源更新 |
| `cccode run "<消息>"` | 从 Shell 运行一次性任务 |

完整命令参考见 `cccode --help`。

---

## 文档

- **[INSTALLATION.md](INSTALLATION.md)** — 安装、更新、卸载与从源码构建的完整指南
- **[docs/cccode/FINAL_PRODUCTION_READINESS.md](docs/cccode/FINAL_PRODUCTION_READINESS.md)** — 2.5.2 发布验证记录
- **[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)** — 上游与依赖声明

## 参与贡献

欢迎在 [GitHub](https://github.com/aabo5/CCcode) 提交 issue 和 pull request。
提交 pull request 前请先阅读 [CONTRIBUTING.md](CONTRIBUTING.md)。

## 许可证与上游

CCcode 采用 MIT 许可证（见 [LICENSE](LICENSE)）。它源自
[OpenCode](https://github.com/anomalyco/opencode) 2.5.1（MIT）；内部
`@opencode/*` 包名为兼容性而保留。CCcode 是独立项目，与 OpenCode 团队无关。
