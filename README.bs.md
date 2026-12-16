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

<p align="center"><strong>AI agentski programer koji koristi samo besplatne modele.</strong></p>

<p align="center">
  <a href="https://www.npmjs.com/package/cccode-cli"><img alt="npm verzija" src="https://img.shields.io/npm/v/cccode-cli?style=flat-square"></a>
  <a href="https://github.com/aabo5/CCcode/releases/tag/v2.6.0"><img alt="GitHub izdanje" src="https://img.shields.io/github/v/release/aabo5/CCcode?style=flat-square&label=release"></a>
  <a href="https://github.com/aabo5/CCcode/actions/workflows/cccode-check.yml"><img alt="CI status" src="https://img.shields.io/github/actions/workflow/status/aabo5/CCcode/cccode-check.yml?style=flat-square&branch=final-readiness&label=CI"></a>
  <img alt="Licenca: MIT" src="https://img.shields.io/badge/license-MIT-blue?style=flat-square">
</p>

<p align="center">
  CCcode je fork <a href="https://github.com/anomalyco/opencode">OpenCode</a> 2.5.1 (MIT) s<br>
  prisilnim korištenjem besplatnih modela, trajnim kontrolnim tačkama, višeslojnim agent timovima, verifikacijom<br>
  zasnovanom na dokazima i hash-lančanim zapisnikom revizije. Glavna komanda je <code>cccode</code>; legacy <code>opencode</code>/<code>opencode2</code> ostaju kao aliasi kompatibilnosti.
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
  <img src=".github/assets/cccode-install.png" alt="CCcode terminal: instalacija cccode-cli i pokretanje CCcode komandi" width="860">
</p>

---

## Instalacija

CCcode se distribuira kao npm paket **`cccode-cli`** (golo ime `cccode`
nije dostupno na npm-u). Podržane platforme: **Windows x64** i
**Linux x64 (glibc)** na CPU s AVX2.

### 1. Instalacija putem npm (preporučeno)

Potreban je Node.js/npm. Nisu potrebni Bun, kloniranje repozitorija ni
kompajler: npm samo pokreće instalater, koji provjerava binarnu datoteku
platforme prije nego što je zamijeni.

```bash
npm install -g cccode-cli
```

> [!TIP]
> Kod novijih npm verzija, ako instalacija upozori da su skripte
> blokirane, pokreni ponovo s
> `npm install -g --allow-scripts=cccode-cli cccode-cli`.

### 2. Provjera instalacije

```bash
cccode --version   # očekivani izlaz: cccode v2.6.0
```

### 3. Pokretanje CCcodea

```bash
cd your-project
cccode
```

Prilikom prvog pokretanja konfiguriraj pružaoca s barem jednim
**besplatnim** modelom. Produkcijske verzije prisilno dozvoljavaju samo
besplatne modele: plaćeni modeli i modeli s nepoznatom cijenom nisu
podobni. Pregledaj podobne modele:

```bash
cccode models --free
cccode models --why provider/model   # objašnjava svaku odluku o podobnosti
```

### Alternativa: curl instalater (Linux)

```bash
curl -fsSL https://aabo5.github.io/CCcode/v2/install | bash
```

Instalira u `~/.cccode/bin` i ažurira se putem potpisanog CCcode feeda.
Na Windowsu koristi npm instalaciju iznad.

### Ažuriranje i deinstalacija

```bash
cccode upgrade                  # potpisani feed (npm ili curl instalacije)
npm install -g cccode-cli@latest
npm uninstall -g cccode-cli     # tvoji CCcode podaci se zadržavaju osim ako ih sam ne izbrišeš
```

### Artefakti izdanja i izgradnja iz izvora

Preuzmi tarballove pokretača/platforme zajedno sa `SHA256SUMS.txt` i
`provenance.json` iz [GitHub izdanja v2.5.2](https://github.com/aabo5/CCcode/releases/tag/v2.6.0),
provjeri kontrolne zbrojeve i instaliraj tarballove putem npm-a. Potpuni
vodič — provjereni zbrojevi, matrica platformi, napomene o prvom pokretanju
i izgradnja iz izvora — nalazi se u **[INSTALLATION.md](INSTALLATION.md)**.

> [!NOTE]
> Desktop aplikacija nije dio početnog CLI izdanja (njeni instalateri još
> trebaju produkcijsko potpisivanje/notarizaciju). Koristi CLI iznad.

---

## Funkcije

- **Samo besplatno, po dizajnu** — produkcijske verzije dozvoljavaju samo
  modele s provjerenom nultom cijenom; podobnost, promocije i odbijanja
  objašnjava `cccode models --why`.
- **Trajne kontrolne tačke** — dnevnici zadataka s klasifikacijom nuspojava
  i sigurnim oporavkom umjesto slijepog ponavljanja.
- **Višeagentni timovi** — grafovi zadataka zavisni o zavisnostima, poruke
  uokvirene porijeklom, izolacija radnog stabla i gated spajanja.
- **Verifikacija zasnovana na dokazima** — kapije završetka podržane
  zapisima zahtjeva/dokaza i otiskom stanja koda.
- **Zapisnik revizije** — lokalni trag revizije povezan hashom, s unaprijed
  podešenim dozvolama, redakcijom tajni i čišćenjem retencije koje nikad
  ne briše zapise revizije.
- **Memorija projekta** — lokalni Markdown sažeci završenih sesija u `.cccode/memory/`, pretraživi komandom `cccode memory search`; bez servera i clouda.
- **Potpisana ažuriranja** — feed ažuriranja i instalater su potpisani
  Ed25519 pristupom i provjeravaju se prije primjene.

## Komande

<p align="center">
  <img src=".github/assets/cccode-help.png" alt="Izlaz cccode --help" width="860">
</p>

| Komanda | Šta radi |
|---|---|
| `cccode models --free` | Lista podobnih besplatnih modela |
| `cccode audit list` / `verify` | Pregled i provjera zapisnika revizije |
| `cccode team list` / `status` | Pregled timova agenata |
| `cccode db check` / `backup` | Provjera i sigurnosna kopija svih CCcode baza |
| `cccode service status` | Prikazuje pozadinski server |
| `cccode upgrade` | Ažurira putem potpisanog CCcode feeda |
| `cccode run "<poruka>"` | Pokreće jednokratni zadatak iz ljuske |

Pokreni `cccode --help` za potpunu referencu komandi.

---

## Dokumentacija

- **[INSTALLATION.md](INSTALLATION.md)** — tačan vodič za instalaciju, ažuriranje, deinstalaciju i izgradnju iz izvora
- **[docs/cccode/FINAL_PRODUCTION_READINESS.md](docs/cccode/FINAL_PRODUCTION_READINESS.md)** — evidencija validacije izdanja 2.5.2
- **[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)** — obavijesti o upstreamu i zavisnostima

## Doprinos

Prijave problema i pull requestovi dobrodošli su na [GitHubu](https://github.com/aabo5/CCcode).
Molimo pročitaj [CONTRIBUTING.md](CONTRIBUTING.md) prije slanja pull requesta.

## Licenca i upstream

CCcode se izdaje pod MIT licencom (vidi [LICENSE](LICENSE)). To je fork
[OpenCodea](https://github.com/anomalyco/opencode) 2.5.1 (MIT); interna imena
paketa `@opencode/*` zadržana su radi kompatibilnosti. CCcode je nezavisan
projekat i nema veze s OpenCode timom.
