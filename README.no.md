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

<p align="center"><strong>AI-kodeagenten som bare bruker gratis modeller.</strong></p>

<p align="center">
  <a href="https://www.npmjs.com/package/cccode-cli"><img alt="npm-versjon" src="https://img.shields.io/npm/v/cccode-cli?style=flat-square"></a>
  <a href="https://github.com/aabo5/CCcode/releases/tag/v2.5.5"><img alt="GitHub-utgivelse" src="https://img.shields.io/github/v/release/aabo5/CCcode?style=flat-square&label=release"></a>
  <a href="https://github.com/aabo5/CCcode/actions/workflows/cccode-check.yml"><img alt="CI-status" src="https://img.shields.io/github/actions/workflow/status/aabo5/CCcode/cccode-check.yml?style=flat-square&branch=final-readiness&label=CI"></a>
  <img alt="Lisens: MIT" src="https://img.shields.io/badge/license-MIT-blue?style=flat-square">
</p>

<p align="center">
  CCcode er en fork av <a href="https://github.com/anomalyco/opencode">OpenCode</a> 2.5.1 (MIT) med<br>
  håndheving av gratis modeller, varige sjekkpunkter, multi-agent-team, evidensbasert verifisering<br>
  og en hash-kjedet revisjonslogg. Kommandoen er <code>cccode</code>; eldre <code>opencode</code>/<code>opencode2</code> forblir som kompatibilitetsaliaser.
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
  <img src=".github/assets/cccode-install.png" alt="CCcode-terminal: installer cccode-cli og kjører CCcode-kommandoer" width="860">
</p>

---

## Installasjon

CCcode distribueres som npm-pakken **`cccode-cli`** (det rene navnet `cccode`
er ikke tilgjengelig på npm). Støttede plattformer: **Windows x64** og
**Linux x64 (glibc)** på en AVX2-aktivert CPU.

### 1. Installer med npm (anbefalt)

Du trenger Node.js/npm. Ingen Bun, ingen kloning av repoet og ingen
kompilator er nødvendig — npm kjører bare installasjonsprogrammet, som
verifiserer plattformbinæren før den byttes ut.

```bash
npm install -g cccode-cli
```

> [!TIP]
> På de nyeste npm-versjonene, hvis installasjonen advarer om at
> installasjonsskript ble blokkert, kjør på nytt med
> `npm install -g --allow-scripts=cccode-cli cccode-cli`.

### 2. Bekreft installasjonen

```bash
cccode --version   # forventet: cccode v2.5.5
```

### 3. Kjør CCcode

```bash
cd your-project
cccode
```

Ved første start må du konfigurere en leverandør med minst én **gratis**
modell. Produksjonsbygg håndhever valg av bare gratis modeller: betalte
modeller og modeller med ukjent kostnad er ikke kvalifisert. Se
kvalifiserte modeller:

```bash
cccode models --free
cccode models --why provider/model   # forklarer hver kvalifiseringsbeslutning
```

### Alternativ: curl-installasjonsprogram (Linux)

```bash
curl -fsSL https://aabo5.github.io/CCcode/v2/install | bash
```

Installerer til `~/.cccode/bin` og oppdaterer via den signerte
CCcode-feeden. På Windows bruker du npm-installasjonen ovenfor.

### Oppdatering og avinstallasjon

```bash
cccode upgrade                  # signert feed (npm- eller curl-installasjoner)
npm install -g cccode-cli@latest
npm uninstall -g cccode-cli     # CCcode-dataene dine beholdes med mindre du sletter dem selv
```

### Utgivelsesartefakter og bygging fra kildekode

Last ned launcher-/plattform-tarballene sammen med `SHA256SUMS.txt` og
`provenance.json` fra [GitHub-utgivelsen v2.5.2](https://github.com/aabo5/CCcode/releases/tag/v2.5.5),
bekreft sjekksummer og installer tarballene med npm. Hele guiden —
verifiserte sjekksummer, støttede plattformmatrise, notater om første
start og bygging fra kildekode — finner du i
**[INSTALLATION.md](INSTALLATION.md)**.

> [!NOTE]
> Desktop-appen er ikke en del av den første CLI-utgivelsen (installasjons-
> programmene trenger fortsatt produksjonssignering/notarisering). Bruk CLI-en ovenfor.

---

## Funksjoner

- **Bare gratis, per design** — produksjonsbygg tillater bare modeller med
  verifisert nullkostnad; kvalifisering, kampanjer og avslag forklares med
  `cccode models --why`.
- **Varige sjekkpunkter** — oppgavejournaler med klassifisering av
  bivirkninger og sikker gjenoppretting i stedet for blind gjensending.
- **Multi-agent-team** — avhengighetsgatede oppgavegrafer, proveniens-
  innrammede meldinger, worktree-isolering og gatede sammenslåinger.
- **Evidensbasert verifisering** — fullføringsporter støttet av
  krav-/evidensposter og kode-tilstands-fingeravtrykk.
- **Revisjonslogg** — lokal hash-kjedet revisjonsspor med
  tillatelsesforhåndsinnstillinger, hemmelighetsredaksjon og
  oppbevaringstømminger som aldri sletter revisjonsposter.
- **Prosjektminne** — lokale Markdown-sammendrag av fullførte økter i `.cccode/memory/`, søkbare med `cccode memory search`; ingen server eller sky kreves.
- **Signerte oppdateringer** — oppdateringsfeeden og installasjonsprogrammet
  er Ed25519-signert og verifiseres før bruk.

## Kommandoer

<p align="center">
  <img src=".github/assets/cccode-help.png" alt="cccode --help-utdata" width="860">
</p>

| Kommando | Hva den gjør |
|---|---|
| `cccode models --free` | Lister kvalifiserte gratis modeller |
| `cccode audit list` / `verify` | Inspiser og verifiser revisjonsloggen |
| `cccode team list` / `status` | Inspiser agent-team |
| `cccode db check` / `backup` | Sjekk og sikkerhetskopier alle CCcode-databaser |
| `cccode service status` | Vis bakgrunnsserveren |
| `cccode upgrade` | Oppdater via den signerte CCcode-feeden |
| `cccode run "<melding>"` | Kjør en enkelt oppgave fra shellen |

Kjør `cccode --help` for full kommandoreferanse.

---

## Dokumentasjon

- **[INSTALLATION.md](INSTALLATION.md)** — nøyaktig guide for installasjon, oppdatering, avinstallasjon og bygging fra kildekode
- **[docs/cccode/FINAL_PRODUCTION_READINESS.md](docs/cccode/FINAL_PRODUCTION_READINESS.md)** — valideringslogg for 2.5.2-utgivelsen
- **[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)** — upstream- og avhengighetsvarsler

## Bidrag

Issues og pull requests er velkomne på [GitHub](https://github.com/aabo5/CCcode).
Les [CONTRIBUTING.md](CONTRIBUTING.md) før du sender en pull request.

## Lisens og upstream

CCcode er utgitt under MIT-lisensen (se [LICENSE](LICENSE)). Det er en fork
av [OpenCode](https://github.com/anomalyco/opencode) 2.5.1 (MIT); interne
`@opencode/*`-pakkenavn bevares for kompatibilitet. CCcode er et uavhengig
prosjekt og er ikke tilknyttet OpenCode-teamet.
