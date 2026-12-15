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

<p align="center"><strong>無料モデルだけを使う AI コーディングエージェント。</strong></p>

<p align="center">
  <a href="https://www.npmjs.com/package/cccode-cli"><img alt="npm バージョン" src="https://img.shields.io/npm/v/cccode-cli?style=flat-square"></a>
  <a href="https://github.com/aabo5/CCcode/releases/tag/v2.5.5"><img alt="GitHub リリース" src="https://img.shields.io/github/v/release/aabo5/CCcode?style=flat-square&label=release"></a>
  <a href="https://github.com/aabo5/CCcode/actions/workflows/cccode-check.yml"><img alt="CI ステータス" src="https://img.shields.io/github/actions/workflow/status/aabo5/CCcode/cccode-check.yml?style=flat-square&branch=final-readiness&label=CI"></a>
  <img alt="ライセンス: MIT" src="https://img.shields.io/badge/license-MIT-blue?style=flat-square">
</p>

<p align="center">
  CCcode は <a href="https://github.com/anomalyco/opencode">OpenCode</a> 2.5.1（MIT）のフォークで、<br>
  無料モデルの強制、永続チェックポイント、マルチエージェントチーム、エビデンスベースの検証、<br>
  ハッシュチェーン監査ログを追加しています。メインコマンドは <code>cccode</code> で、レガシーな <code>opencode</code>/<code>opencode2</code> は互換エイリアスとして残っています。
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
  <img src=".github/assets/cccode-install.png" alt="CCcode ターミナル: cccode-cli のインストールと CCcode コマンドの実行" width="860">
</p>

---

## インストール

CCcode は npm パッケージ **`cccode-cli`** として配布されます（単独の
`cccode` 名は npm では使用できません）。サポート対象プラットフォームは
**Windows x64** と **Linux x64 (glibc)** で、AVX2 対応 CPU が必要です。

### 1. npm でインストール（推奨）

Node.js/npm が必要です。Bun、リポジトリのクローン、コンパイラは不要です。
npm はインストーラを実行するだけで、インストーラはプラットフォーム用
バイナリの動作を検証してから置き換えます。

```bash
npm install -g cccode-cli
```

> [!TIP]
> 最新の npm では、インストールスクリプトがブロックされたと警告される
> ことがあります。その場合は次で再実行してください:
> `npm install -g --allow-scripts=cccode-cli cccode-cli`。

### 2. インストールを検証

```bash
cccode --version   # 期待される出力: cccode v2.5.5
```

### 3. CCcode を起動

```bash
cd your-project
cccode
```

初回起動時に、**無料**モデルが少なくとも 1 つあるプロバイダを設定して
ください。プロダクションビルドでは無料モデルのみの選択が強制されます:
有料モデルやコスト不明のモデルは対象外です。対象モデルの確認には:

```bash
cccode models --free
cccode models --why provider/model   # 各判定理由を表示
```

### 代替: curl インストーラ（Linux）

```bash
curl -fsSL https://aabo5.github.io/CCcode/v2/install | bash
```

`~/.cccode/bin` にインストールされ、CCcode の署名付き更新フィードで
更新されます。Windows では上記の npm インストールを使ってください。

### 更新とアンインストール

```bash
cccode upgrade                  # 署名付き更新フィード（npm / curl インストール共通）
npm install -g cccode-cli@latest
npm uninstall -g cccode-cli     # CCcode のデータは自分で削除しない限り保持されます
```

### リリースアーティファクトとソースからのビルド

[GitHub の v2.5.2 リリース](https://github.com/aabo5/CCcode/releases/tag/v2.5.5)から
ランチャー/プラットフォーム tarball と `SHA256SUMS.txt`、`provenance.json`
をダウンロードし、チェックサムを検証して、npm で tarball をインストール
してください。完全なガイド（検証済みチェックサム、対応プラットフォーム
一覧、初回起動時の注意、ソースからのビルド）は
**[INSTALLATION.md](INSTALLATION.md)** を参照してください。

> [!NOTE]
> デスクトップアプリは初回の CLI リリースには含まれません（インストーラ
> には本番用署名/公証がまだ必要です）。上の CLI を使ってください。

---

## 機能

- **最初から無料のみ** — プロダクションビルドでは検証済みゼロコストの
  モデルだけが許可され、対象可否・プロモーション・却下理由は
  `cccode models --why` で説明できます。
- **永続チェックポイント** — 副作用分類付きのタスクジャーナルにより、
  盲目的なリプレイではなく安全な復旧を行います。
- **マルチエージェントチーム** — 依存関係ゲート付きタスクグラフ、
  プロビナンスを意識したメッセージ、worktree 分離、ゲート付きマージ。
- **エビデンスベースの検証** — 要件/エビデンス記録とコード状態フィンガー
  プリントに裏打ちされた完了ゲート。
- **監査ログ** — ハッシュチェーン化されたローカル監査証跡。権限プリセット、
  シークレットのマスキング、監査レコードを決して削除しない保持パージ付き。
- **プロジェクトメモリ** — 完了したセッションの要約を `.cccode/memory/` にローカル Markdown で保存し、`cccode memory search` で検索できます。サーバーやクラウドは不要です。
- **署名付きアップデート** — 更新フィードとインストーラは Ed25519 で
  署名され、適用前に検証されます。

## コマンド

<p align="center">
  <img src=".github/assets/cccode-help.png" alt="cccode --help の出力" width="860">
</p>

| コマンド | 内容 |
|---|---|
| `cccode models --free` | 対象となる無料モデルを一覧表示 |
| `cccode audit list` / `verify` | 監査ログの確認と検証 |
| `cccode team list` / `status` | エージェントチームの確認 |
| `cccode db check` / `backup` | すべての CCcode データベースを検査・バックアップ |
| `cccode service status` | バックグラウンドサーバーを表示 |
| `cccode upgrade` | CCcode の署名付きフィードで更新 |
| `cccode run "<メッセージ>"` | シェルから単発タスクを実行 |

全コマンドの詳細は `cccode --help` を参照してください。

---

## ドキュメント

- **[INSTALLATION.md](INSTALLATION.md)** — インストール、更新、アンインストール、ソースからのビルドの正確なガイド
- **[docs/cccode/FINAL_PRODUCTION_READINESS.md](docs/cccode/FINAL_PRODUCTION_READINESS.md)** — 2.5.2 リリース検証記録
- **[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)** — 上流および依存関係の告知

## コントリビューション

[GitHub](https://github.com/aabo5/CCcode) への Issue と Pull Request を歓迎します。
Pull Request を送る前に [CONTRIBUTING.md](CONTRIBUTING.md) をお読みください。

## ライセンスと上流

CCcode は MIT ライセンスで提供されます（[LICENSE](LICENSE) を参照）。
[OpenCode](https://github.com/anomalyco/opencode) 2.5.1（MIT）のフォークであり、
内部の `@opencode/*` パッケージ名は互換性のために保持されています。
CCcode は独立したプロジェクトで、OpenCode チームとは関係ありません。
