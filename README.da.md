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

<p align="center"><strong>AI-kodeagenten der kun bruger gratis modeller.</strong></p>

<p align="center">
  <a href="https://www.npmjs.com/package/cccode-cli"><img alt="npm-version" src="https://img.shields.io/npm/v/cccode-cli?style=flat-square"></a>
  <a href="https://github.com/aabo5/CCcode/releases/tag/v2.6.0"><img alt="GitHub-udgivelse" src="https://img.shields.io/github/v/release/aabo5/CCcode?style=flat-square&label=release"></a>
  <a href="https://github.com/aabo5/CCcode/actions/workflows/cccode-check.yml"><img alt="CI-status" src="https://img.shields.io/github/actions/workflow/status/aabo5/CCcode/cccode-check.yml?style=flat-square&branch=final-readiness&label=CI"></a>
  <img alt="Licens: MIT" src="https://img.shields.io/badge/license-MIT-blue?style=flat-square">
</p>

<p align="center">
  CCcode er en fork af <a href="https://github.com/anomalyco/opencode">OpenCode</a> 2.5.1 (MIT) med<br>
  håndhævelse af gratis modeller, holdbare kontrolpunkter, multi-agent-teams, evidensbaseret verifikation<br>
  og en hash-kædet auditlog. Kommandoen er <code>cccode</code>; legacy <code>opencode</code>/<code>opencode2</code> forbliver som kompatibilitetsaliaser.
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
  <img src=".github/assets/cccode-install.png" alt="CCcode-terminal: installer cccode-cli og kører CCcode-kommandoer" width="860">
</p>

---

## Installation

CCcode distribueres som npm-pakken **`cccode-cli`** (det rene navn `cccode`
er ikke tilgængeligt på npm). Understøttede platforme: **Windows x64** og
**Linux x64 (glibc)** på en AVX2-aktiveret CPU.

### 1. Installer med npm (anbefalet)

Du skal bruge Node.js/npm. Ingen Bun, ingen repository-klon og ingen
kompilator er nødvendig — npm kører kun installeren, som verificerer
platformbinæren, før den udskiftes.

```bash
npm install -g cccode-cli
```

> [!TIP]
> På de nyeste npm-versioner, hvis installationen advarer om, at
> installationsscripts blev blokeret, så kør igen med
> `npm install -g --allow-scripts=cccode-cli cccode-cli`.

### 2. Bekræft installationen

```bash
cccode --version   # forventet: cccode v2.6.0
```

### 3. Kør CCcode

```bash
cd your-project
cccode
```

Ved første start skal du konfigurere en udbyder med mindst én **gratis**
model. Produktionsbuilds håndhæver kun gratis modelvalg: betalte modeller
og modeller med ukendt pris er ikke berettigede. Se berettigede modeller:

```bash
cccode models --free
cccode models --why provider/model   # forklarer hver berettigelsesbeslutning
```

### Alternativ: curl-installer (Linux)

```bash
curl -fsSL https://aabo5.github.io/CCcode/v2/install | bash
```

Installerer til `~/.cccode/bin` og opdaterer via det signerede CCcode-feed.
På Windows skal du bruge npm-installationen ovenfor.

### Opdatering & afinstallation

```bash
cccode upgrade                  # signeret feed (npm- eller curl-installationer)
npm install -g cccode-cli@latest
npm uninstall -g cccode-cli     # dine CCcode-data beholdes, medmindre du selv sletter dem
```

### Udgivelsesartefakter & bygning fra kildekode

Download launcher-/platform-tarballerne sammen med `SHA256SUMS.txt` og
`provenance.json` fra [GitHub-udgivelsen v2.5.2](https://github.com/aabo5/CCcode/releases/tag/v2.6.0),
bekræft checksums og installer tarballerne med npm. Den fulde guide —
verificerede checksums, understøttet platformmatrix, noter om første
start og bygning fra kildekode — findes i **[INSTALLATION.md](INSTALLATION.md)**.

> [!NOTE]
> Desktop-appen er ikke en del af den første CLI-udgivelse (dens installere
> har stadig brug for produktsignering/notarisering). Brug CLI'en ovenfor.

---

## Funktioner

- **Kun gratis, by design** — produktionsbuilds tillader kun modeller med
  verificeret nulomkostning; berettigelse, kampagner og afslag forklares
  med `cccode models --why`.
- **Holdbare kontrolpunkter** — opgavejournaler med klassifikation af
  bivirkninger og sikker genoprettelse i stedet for blind gentagelse.
- **Multi-agent-teams** — afhængighedsgatede opgavegrafer, proveniens-
  framete beskeder, worktree-isolation og gated merges.
- **Evidensbaseret verifikation** — færdiggørelsesgates understøttet af
  krav-/evidensposter og kode-tilstandsfingeraftryk.
- **Auditlog** — lokalt hash-kædet auditspor med tilladelsespresets,
  hemmelighedsredaktion og retention-purges, der aldrig sletter auditposter.
- **Projekthukommelse** — lokale Markdown-resuméer af afsluttede sessioner i `.cccode/memory/`, søgbare med `cccode memory search`; ingen server eller sky påkrævet.
- **Signerede opdateringer** — opdateringsfeedet og installeren er
  Ed25519-signerede og verificeres før anvendelse.

## Kommandoer

<p align="center">
  <img src=".github/assets/cccode-help.png" alt="Output fra cccode --help" width="860">
</p>

| Kommando | Hvad den gør |
|---|---|
| `cccode models --free` | Lister berettigede gratis modeller |
| `cccode audit list` / `verify` | Inspicér og verificér auditloggen |
| `cccode team list` / `status` | Inspicér agent-teams |
| `cccode db check` / `backup` | Tjek og sikkerhedskopiér alle CCcode-databaser |
| `cccode service status` | Vis baggrundsserveren |
| `cccode upgrade` | Opdatér via det signerede CCcode-feed |
| `cccode run "<besked>"` | Kør en engangsopgave fra shellen |

Kør `cccode --help` for den fulde kommandoreference.

---

## Dokumentation

- **[INSTALLATION.md](INSTALLATION.md)** — nøjagtig guide til installation, opdatering, afinstallation og bygning fra kildekode
- **[docs/cccode/FINAL_PRODUCTION_READINESS.md](docs/cccode/FINAL_PRODUCTION_READINESS.md)** — valideringslog for 2.5.2-udgivelsen
- **[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)** — upstream- og afhængighedsmeddelelser

## Bidrag

Issues og pull requests er velkomne på [GitHub](https://github.com/aabo5/CCcode).
Læs [CONTRIBUTING.md](CONTRIBUTING.md), før du indsender en pull request.

## Licens & upstream

CCcode udgives under MIT-licensen (se [LICENSE](LICENSE)). Det er en fork af
[OpenCode](https://github.com/anomalyco/opencode) 2.5.1 (MIT); interne
`@opencode/*`-pakkenavne bevares for kompatibilitet. CCcode er et uafhængigt
projekt og er ikke tilknyttet OpenCode-teamet.
