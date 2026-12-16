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

<p align="center"><strong>Der KI-Coding-Agent, der nur freie Modelle nutzt.</strong></p>

<p align="center">
  <a href="https://www.npmjs.com/package/cccode-cli"><img alt="npm-Version" src="https://img.shields.io/npm/v/cccode-cli?style=flat-square"></a>
  <a href="https://github.com/aabo5/CCcode/releases/tag/v2.6.0"><img alt="GitHub-Release" src="https://img.shields.io/github/v/release/aabo5/CCcode?style=flat-square&label=release"></a>
  <a href="https://github.com/aabo5/CCcode/actions/workflows/cccode-check.yml"><img alt="CI-Status" src="https://img.shields.io/github/actions/workflow/status/aabo5/CCcode/cccode-check.yml?style=flat-square&branch=final-readiness&label=CI"></a>
  <img alt="Lizenz: MIT" src="https://img.shields.io/badge/license-MIT-blue?style=flat-square">
</p>

<p align="center">
  CCcode ist ein Fork von <a href="https://github.com/anomalyco/opencode">OpenCode</a> 2.5.1 (MIT) mit<br>
  Erzwingung kostenloser Modelle, dauerhaften Checkpoints, Multi-Agent-Teams, evidenzbasierter<br>
  Verifizierung und einem hash-verketteten Audit-Log. Der Befehl lautet <code>cccode</code>; die Legacy-Befehle <code>opencode</code>/<code>opencode2</code> bleiben als Kompatibilitätsaliase erhalten.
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
  <img src=".github/assets/cccode-install.png" alt="CCcode-Terminal: cccode-cli installieren und CCcode-Befehle ausführen" width="860">
</p>

---

## Installation

CCcode wird als npm-Paket **`cccode-cli`** vertrieben (der nackte Name `cccode`
ist auf npm nicht verfügbar). Unterstützte Plattformen: **Windows x64** und
**Linux x64 (glibc)** auf einer AVX2-fähigen CPU.

### 1. Mit npm installieren (empfohlen)

Du brauchst Node.js/npm. Kein Bun, kein Repository-Clone und kein Compiler
sind nötig — npm führt nur das Installationsprogramm aus, das die
Plattform-Binärdatei prüft, bevor sie ersetzt wird.

```bash
npm install -g cccode-cli
```

> [!TIP]
> Falls neue npm-Versionen warnen, dass Installationsskripte blockiert wurden,
> führe den Befehl erneut aus mit
> `npm install -g --allow-scripts=cccode-cli cccode-cli`.

### 2. Installation prüfen

```bash
cccode --version   # erwartet: cccode v2.6.0
```

### 3. CCcode starten

```bash
cd your-project
cccode
```

Konfiguriere beim ersten Start einen Provider mit mindestens einem **freien**
Modell. Produktions-Builds erzwingen ausschließlich kostenlose Modelle:
Bezahlte und Modelle mit unbekannten Kosten sind nicht berechtigt. Prüfe
die berechtigten Modelle mit:

```bash
cccode models --free
cccode models --why provider/model   # erklärt jede Berechtigungsentscheidung
```

### Alternative: curl-Installer (Linux)

```bash
curl -fsSL https://aabo5.github.io/CCcode/v2/install | bash
```

Dadurch wird nach `~/.cccode/bin` installiert und über den signierten
CCcode-Update-Feed aktualisiert. Unter Windows nutze die npm-Installation oben.

### Aktualisieren & deinstallieren

```bash
cccode upgrade                  # signierter Update-Feed (npm- oder curl-Installationen)
npm install -g cccode-cli@latest
npm uninstall -g cccode-cli     # deine CCcode-Daten bleiben erhalten, außer du löschst sie selbst
```

### Release-Artefakte & aus Quellcode bauen

Lade die Launcher-/Plattform-Tarballs sowie `SHA256SUMS.txt` und
`provenance.json` aus dem [GitHub-Release v2.5.2](https://github.com/aabo5/CCcode/releases/tag/v2.6.0),
prüfe die Prüfsummen und installiere die Tarballs mit npm. Die vollständige
Anleitung — geprüfte Prüfsummen, Plattformmatrix, Hinweise zum ersten Start
und Build aus Quellcode — findest du in **[INSTALLATION.md](INSTALLATION.md)**.

> [!NOTE]
> Die Desktop-App ist nicht Teil der initialen CLI-Veröffentlichung (ihre
> Installer brauchen noch Produktions-Signierung/Notarisierung). Nutze die CLI oben.

---

## Funktionen

- **Durchgehend nur freie Modelle** — Produktions-Builds erlauben nur Modelle
  mit nachweislich null Kosten; Berechtigung, Promotions und Ablehnungen
  lassen sich per `cccode models --why` erklären.
- **Dauerhafte Checkpoints** — Aufgaben-Journale mit Seiteneffekt-Klassifikation
  und sicherer Wiederherstellung statt blinder Wiederholung.
- **Multi-Agent-Teams** — abhängigkeitsgesteuerte Aufgabengraphen,
  provenance-gerahmte Nachrichten, Worktree-Isolation und gegatete Merges.
- **Evidenzbasierte Verifizierung** — Completion-Gates mit Anforderungs-/
  Evidenznachweisen und Code-State-Fingerprinting.
- **Audit-Log** — lokal hash-verkettete Audit-Spur mit Permission-Presets,
  Secret-Redaction und Retention-Purges, die Audit-Datensätze nie löschen.
- **Projektgedächtnis** — lokale Markdown-Zusammenfassungen abgeschlossener Sitzungen unter `.cccode/memory/`, durchsuchbar mit `cccode memory search`; kein Server oder Cloud nötig.
- **Signierte Updates** — Update-Feed und Installer sind Ed25519-signiert
  und werden vor jeder Anwendung geprüft.

## Befehle

<p align="center">
  <img src=".github/assets/cccode-help.png" alt="Ausgabe von cccode --help" width="860">
</p>

| Befehl | Was er tut |
|---|---|
| `cccode models --free` | Berechtigte freie Modelle auflisten |
| `cccode audit list` / `verify` | Audit-Log prüfen und verifizieren |
| `cccode team list` / `status` | Agent-Teams prüfen |
| `cccode db check` / `backup` | Alle CCcode-Datenbanken prüfen und sichern |
| `cccode service status` | Den Hintergrund-Server anzeigen |
| `cccode upgrade` | Über den signierten CCcode-Feed aktualisieren |
| `cccode run "<Nachricht>"` | Eine einmalige Aufgabe aus der Shell ausführen |

Die vollständige Befehlsreferenz zeigt `cccode --help`.

---

## Dokumentation

- **[INSTALLATION.md](INSTALLATION.md)** — genaue Anleitung für Installation, Update, Deinstallation und Build aus Quellcode
- **[docs/cccode/FINAL_PRODUCTION_READINESS.md](docs/cccode/FINAL_PRODUCTION_READINESS.md)** — Validierungsbericht der 2.5.2-Veröffentlichung
- **[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)** — Upstream- und Dependency-Hinweise

## Beitragen

Issues und Pull Requests sind auf [GitHub](https://github.com/aabo5/CCcode) willkommen.
Bitte lies [CONTRIBUTING.md](CONTRIBUTING.md), bevor du einen Pull Request einreichst.

## Lizenz & Upstream

CCcode steht unter der MIT-Lizenz (siehe [LICENSE](LICENSE)). Es ist ein Fork
von [OpenCode](https://github.com/anomalyco/opencode) 2.5.1 (MIT); interne
`@opencode/*`-Paketnamen bleiben zur Kompatibilität erhalten. CCcode ist ein
unabhängiges Projekt und steht in keiner Verbindung zum OpenCode-Team.
