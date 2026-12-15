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

<p align="center"><strong>L’agente di coding AI che usa solo modelli gratuiti.</strong></p>

<p align="center">
  <a href="https://www.npmjs.com/package/cccode-cli"><img alt="Versione npm" src="https://img.shields.io/npm/v/cccode-cli?style=flat-square"></a>
  <a href="https://github.com/aabo5/CCcode/releases/tag/v2.5.5"><img alt="Release GitHub" src="https://img.shields.io/github/v/release/aabo5/CCcode?style=flat-square&label=release"></a>
  <a href="https://github.com/aabo5/CCcode/actions/workflows/cccode-check.yml"><img alt="Stato CI" src="https://img.shields.io/github/actions/workflow/status/aabo5/CCcode/cccode-check.yml?style=flat-square&branch=final-readiness&label=CI"></a>
  <img alt="Licenza: MIT" src="https://img.shields.io/badge/license-MIT-blue?style=flat-square">
</p>

<p align="center">
  CCcode è un fork di <a href="https://github.com/anomalyco/opencode">OpenCode</a> 2.5.1 (MIT) con<br>
  applicazione dei modelli gratuiti, checkpoint durevoli, team multi-agente, verifica basata<br>
  sull’evidenza e registro di audit concatenato tramite hash. Il comando è <code>cccode</code>; gli alias legacy <code>opencode</code>/<code>opencode2</code> restano disponibili.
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
  <img src=".github/assets/cccode-install.png" alt="Terminale CCcode: installare cccode-cli ed eseguire comandi CCcode" width="860">
</p>

---

## Installazione

CCcode è distribuito come pacchetto npm **`cccode-cli`** (il nome semplice
`cccode` non è disponibile su npm). Piattaforme supportate: **Windows x64**
e **Linux x64 (glibc)** su CPU con AVX2.

### 1. Installare con npm (consigliato)

Servono Node.js/npm. Non sono necessari Bun, clone del repository né
compilatore: npm esegue solo l’installer, che verifica il binario della
tua piattaforma prima di sostituirlo.

```bash
npm install -g cccode-cli
```

> [!TIP]
> Con le versioni npm più recenti, se l’installazione segnala script
> bloccati, rieseguui con
> `npm install -g --allow-scripts=cccode-cli cccode-cli`.

### 2. Verificare l’installazione

```bash
cccode --version   # atteso: cccode v2.5.5
```

### 3. Avviare CCcode

```bash
cd your-project
cccode
```

Al primo avvio configura un provider con almeno un modello **gratuito**.
Le build di produzione impongono la selezione di soli modelli gratuiti:
i modelli a pagamento e a costo sconosciuto non sono idonei. Controlla i
modelli idonei con:

```bash
cccode models --free
cccode models --why provider/model   # spiega ogni decisione di idoneità
```

### Alternativa: installer curl (Linux)

```bash
curl -fsSL https://aabo5.github.io/CCcode/v2/install | bash
```

Installa in `~/.cccode/bin` e si aggiorna tramite il feed firmato di
CCcode. Su Windows usa l’installazione npm qui sopra.

### Aggiornare e disinstallare

```bash
cccode upgrade                  # feed firmato (installazioni npm o curl)
npm install -g cccode-cli@latest
npm uninstall -g cccode-cli     # i tuoi dati CCcode restano, salvo che li elimini tu
```

### Artefatti di release e build dai sorgenti

Scarica i tarball launcher/piattaforma insieme a `SHA256SUMS.txt` e
`provenance.json` dalla [release GitHub v2.5.2](https://github.com/aabo5/CCcode/releases/tag/v2.5.5),
verifica i checksum e installa i tarball con npm. La guida completa —
checksum verificati, matrice piattaforme, note sul primo avvio e build
dai sorgenti — è in **[INSTALLATION.md](INSTALLATION.md)**.

> [!NOTE]
> L’app desktop non fa parte della release CLI iniziale (i suoi installer
> richiedono ancora firma/notarizzazione di produzione). Usa la CLI qui sopra.

---

## Funzionalità

- **Solo gratuiti, per costruzione** — le build di produzione consentono
  solo modelli con costo zero verificato; idoneità, promozioni e rifiuti
  sono spiegabili con `cccode models --why`.
- **Checkpoint durevoli** — registri di attività con classificazione degli
  effetti collaterali e recupero sicuro invece di replay ciechi.
- **Team multi-agente** — grafi di attività dipendenti, messaggi inquadrati
  per provenienza, isolamento con worktree e merge controllati.
- **Verifica basata sull’evidenza** — gate di completamento supportati da
  record di requisiti/evidenze e fingerprint dello stato del codice.
- **Registro di audit** — traccia di audit locale concatenata tramite hash,
  preset di permessi, redazione dei segreti e purghe di retention che non
  eliminano mai i record di audit.
- **Memoria di progetto** — riepiloghi Markdown locali delle sessioni completate in `.cccode/memory/`, ricercabili con `cccode memory search`; nessun server o cloud richiesto.
- **Aggiornamenti firmati** — feed di aggiornamento e installer sono
  firmati Ed25519 e verificati prima di qualsiasi applicazione.

## Comandi

<p align="center">
  <img src=".github/assets/cccode-help.png" alt="Output di cccode --help" width="860">
</p>

| Comando | Cosa fa |
|---|---|
| `cccode models --free` | Elenca i modelli gratuiti idonei |
| `cccode audit list` / `verify` | Ispeziona e verifica il registro di audit |
| `cccode team list` / `status` | Ispeziona i team di agenti |
| `cccode db check` / `backup` | Controlla e salva tutti i database CCcode |
| `cccode service status` | Mostra il server in background |
| `cccode upgrade` | Aggiorna tramite il feed firmato CCcode |
| `cccode run "<messaggio>"` | Esegue un’attività una tantum dalla shell |

Esegui `cccode --help` per il riferimento completo dei comandi.

---

## Documentazione

- **[INSTALLATION.md](INSTALLATION.md)** — guida esatta per installazione, aggiornamento, disinstallazione e build dai sorgenti
- **[docs/cccode/FINAL_PRODUCTION_READINESS.md](docs/cccode/FINAL_PRODUCTION_READINESS.md)** — registro di validazione della release 2.5.2
- **[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)** — avvisi upstream e dipendenze

## Contribuire

Issue e pull request sono benvenuti su [GitHub](https://github.com/aabo5/CCcode).
Leggi [CONTRIBUTING.md](CONTRIBUTING.md) prima di inviare una pull request.

## Licenza e upstream

CCcode è rilasciato con licenza MIT (vedi [LICENSE](LICENSE)). È un fork di
[OpenCode](https://github.com/anomalyco/opencode) 2.5.1 (MIT); i nomi interni
dei pacchetti `@opencode/*` sono conservati per compatibilità. CCcode è un
progetto indipendente, non affiliato al team OpenCode.
