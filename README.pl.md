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

<p align="center"><strong>Agent kodujący z AI, który używa wyłącznie darmowych modeli.</strong></p>

<p align="center">
  <a href="https://www.npmjs.com/package/cccode-cli"><img alt="Wersja w npm" src="https://img.shields.io/npm/v/cccode-cli?style=flat-square"></a>
  <a href="https://github.com/aabo5/CCcode/releases/tag/v2.5.5"><img alt="Wydanie na GitHub" src="https://img.shields.io/github/v/release/aabo5/CCcode?style=flat-square&label=release"></a>
  <a href="https://github.com/aabo5/CCcode/actions/workflows/cccode-check.yml"><img alt="Status CI" src="https://img.shields.io/github/actions/workflow/status/aabo5/CCcode/cccode-check.yml?style=flat-square&branch=final-readiness&label=CI"></a>
  <img alt="Licencja: MIT" src="https://img.shields.io/badge/license-MIT-blue?style=flat-square">
</p>

<p align="center">
  CCcode to fork <a href="https://github.com/anomalyco/opencode">OpenCode</a> 2.5.1 (MIT) z<br>
  wymuszaniem darmowych modeli, trwałymi punktami kontrolnymi, zespołami wieloagentowymi, weryfikacją<br>
  opartą na dowodach i łańcuchem audytu. Główną komendą jest <code>cccode</code>; legacy <code>opencode</code>/<code>opencode2</code> pozostają jako aliasy kompatybilności.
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
  <img src=".github/assets/cccode-install.png" alt="Terminal CCcode: instalacja cccode-cli i uruchamianie komend CCcode" width="860">
</p>

---

## Instalacja

CCcode jest dystrybuowany jako pakiet npm **`cccode-cli`** (goła nazwa
`cccode` jest niedostępna w npm). Obsługiwane platformy: **Windows x64**
i **Linux x64 (glibc)** na procesorze z AVX2.

### 1. Instalacja przez npm (zalecane)

Potrzebujesz Node.js/npm. Nie są wymagane Bun, klon repozytorium ani
kompilator: npm uruchamia jedynie instalator, który weryfikuje binarny
plik platformy, zanim go zamieni.

```bash
npm install -g cccode-cli
```

> [!TIP]
> W najnowszych wersjach npm, jeśli instalacja ostrzega, że skrypty
> instalacyjne zostały zablokowane, uruchom ponownie z
> `npm install -g --allow-scripts=cccode-cli cccode-cli`.

### 2. Weryfikacja instalacji

```bash
cccode --version   # oczekiwane wyjście: cccode v2.5.5
```

### 3. Uruchamianie CCcode

```bash
cd your-project
cccode
```

Przy pierwszym uruchomieniu skonfiguruj dostawcę z co najmniej jednym
**darmowym** modelem. Kompilacje produkcyjne wymuszają wybór wyłącznie
darmowych modeli: płatne modele i modele o nieznanym koszcie nie kwalifikują
się. Sprawdź kwalifikujące się modele:

```bash
cccode models --free
cccode models --why provider/model   # wyjaśnia każdą decyzję kwalifikacyjną
```

### Alternatywa: instalator curl (Linux)

```bash
curl -fsSL https://aabo5.github.io/CCcode/v2/install | bash
```

Instaluje do `~/.cccode/bin` i aktualizuje się przez podpisany kanał CCcode.
W systemie Windows użyj instalacji npm powyżej.

### Aktualizacja i odinstalowanie

```bash
cccode upgrade                  # podpisany kanał (instalacje npm i curl)
npm install -g cccode-cli@latest
npm uninstall -g cccode-cli     # Twoje dane CCcode są zachowywane, chyba że sam je usuniesz
```

### Artefakty wydania i budowanie ze źródeł

Pobierz tarballe launchera/platformy wraz z `SHA256SUMS.txt` i
`provenance.json` z [wydania v2.5.2 na GitHub](https://github.com/aabo5/CCcode/releases/tag/v2.5.5),
zweryfikuj sumy kontrolne i zainstaluj tarballe przez npm. Pełny przewodnik
— zweryfikowane sumy, macierz platform, uwagi o pierwszym uruchomieniu
i budowanie ze źródeł — znajdziesz w **[INSTALLATION.md](INSTALLATION.md)**.

> [!NOTE]
> Aplikacja desktop nie wchodzi w skład początkowego wydania CLI (jej
> instalatory wymagają jeszcze produkcyjnego podpisywania/notaryzacji).
> Skorzystaj z CLI powyżej.

---

## Funkcje

- **Tylko darmowe, z założenia** — kompilacje produkcyjne dopuszczają
  wyłącznie modele o zweryfikowanym zerowym koszcie; kwalifikowalność,
  promocje i odmowy wyjaśnia `cccode models --why`.
- **Trwałe punkty kontrolne** — dzienniki zadań z klasyfikacją efektów
  ubocznych i bezpiecznym odzyskiwaniem zamiast ślepego odtwarzania.
- **Zespoły wieloagentowe** — grafy zadań zależne od zależności, wiadomości
  z ramowaniem pochodzenia, izolacja worktree i bramkowane scalenia.
- **Weryfikacja oparta na dowodach** — bramki ukończenia wspierane zapisami
  wymagań/dowodów i odciskiem stanu kodu.
- **Dziennik audytu** — lokalny ślad audytu powiązany haszowo, z presetami
  uprawnień, redakcją sekretów i czyszczeniem retencji, które nigdy nie
  usuwa rekordów audytu.
- **Pamięć projektu** — lokalne streszczenia ukończonych sesji w Markdown w `.cccode/memory/`, przeszukiwalne przez `cccode memory search`; bez serwera i chmury.
- **Podpisane aktualizacje** — kanał aktualizacji i instalator są podpisane
  Ed25519 i weryfikowane przed zastosowaniem.

## Komendy

<p align="center">
  <img src=".github/assets/cccode-help.png" alt="Wyjście cccode --help" width="860">
</p>

| Komenda | Co robi |
|---|---|
| `cccode models --free` | Lista kwalifikujących się darmowych modeli |
| `cccode audit list` / `verify` | Przeglądanie i weryfikacja dziennika audytu |
| `cccode team list` / `status` | Przeglądanie zespołów agentów |
| `cccode db check` / `backup` | Sprawdzanie i kopia zapasowa wszystkich baz CCcode |
| `cccode service status` | Pokazuje serwer w tle |
| `cccode upgrade` | Aktualizacja przez podpisany kanał CCcode |
| `cccode run "<wiadomość>"` | Jednorazowe zadanie z powłoki |

Pełny przewodnik po komendach: `cccode --help`.

---

## Dokumentacja

- **[INSTALLATION.md](INSTALLATION.md)** — dokładny przewodnik instalacji, aktualizacji, odinstalowania i budowania ze źródeł
- **[docs/cccode/FINAL_PRODUCTION_READINESS.md](docs/cccode/FINAL_PRODUCTION_READINESS.md)** — zapis walidacji wydania 2.5.2
- **[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)** — informacje o upstream i zależnościach

## Wkład

Zgłoszenia i pull requesty są mile widziane na [GitHub](https://github.com/aabo5/CCcode).
Przed wysłaniem pull requesta przeczytaj [CONTRIBUTING.md](CONTRIBUTING.md).

## Licencja i upstream

CCcode jest wydawany na licencji MIT (zobacz [LICENSE](LICENSE)). Jest to
fork [OpenCode](https://github.com/anomalyco/opencode) 2.5.1 (MIT); wewnętrzne
nazwy pakietów `@opencode/*` zachowano dla kompatybilności. CCcode to
niezależny projekt, niezwiązany z zespołem OpenCode.
