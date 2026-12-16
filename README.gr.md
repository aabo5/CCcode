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

<p align="center"><strong>Ο agent κώδικα AI που χρησιμοποιεί μόνο δωρεάν μοντέλα.</strong></p>

<p align="center">
  <a href="https://www.npmjs.com/package/cccode-cli"><img alt="Έκδοση npm" src="https://img.shields.io/npm/v/cccode-cli?style=flat-square"></a>
  <a href="https://github.com/aabo5/CCcode/releases/tag/v2.6.0"><img alt="Κυκλοφορία GitHub" src="https://img.shields.io/github/v/release/aabo5/CCcode?style=flat-square&label=release"></a>
  <a href="https://github.com/aabo5/CCcode/actions/workflows/cccode-check.yml"><img alt="Κατάσταση CI" src="https://img.shields.io/github/actions/workflow/status/aabo5/CCcode/cccode-check.yml?style=flat-square&branch=final-readiness&label=CI"></a>
  <img alt="Άδεια: MIT" src="https://img.shields.io/badge/license-MIT-blue?style=flat-square">
</p>

<p align="center">
  Το CCcode είναι fork του <a href="https://github.com/anomalyco/opencode">OpenCode</a> 2.5.1 (MIT) με<br>
  επιβολή δωρεάν μοντέλων, ανθεκτικά checkpoints, ομάδες πολλαπλών πρακτόρων, επαλήθευση<br>
  βασισμένη σε αποδείξεις και καταγραφή ελέγχου με αλυσίδα hash. Η κύρια εντολή είναι <code>cccode</code>· οι legacy εντολές <code>opencode</code>/<code>opencode2</code> παραμένουν ως ψευδώνυμα συμβατότητας.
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
  <img src=".github/assets/cccode-install.png" alt="Τερματικό CCcode: εγκατάσταση του cccode-cli και εκτέλεση εντολών CCcode" width="860">
</p>

---

## Εγκατάσταση

Το CCcode διανέμεται ως το πακέτο npm **`cccode-cli`** (το γυμνό όνομα
`cccode` δεν είναι διαθέσιμο στο npm). Υποστηριζόμενες πλατφόρμες:
**Windows x64** και **Linux x64 (glibc)** σε CPU με δυνατότητα AVX2.

### 1. Εγκατάσταση με npm (συνιστάται)

Χρειάζεστε Node.js/npm. Δεν απαιτούνται Bun, κλωνοποίηση αποθετηρίου ή
μεταγλωττιστής — το npm εκτελεί μόνο το πρόγραμμα εγκατάστασης, το οποίο
επαληθεύει ότι το δυαδικό της πλατφόρμας εκτελείται πριν το αντικαταστήσει.

```bash
npm install -g cccode-cli
```

> [!TIP]
> Σε νεότερες εκδόσεις npm, αν η εγκατάσταση προειδοποιήσει ότι τα σενάρια
> εγκατάστασης αποκλείστηκαν, εκτελέστε ξανά με
> `npm install -g --allow-scripts=cccode-cli cccode-cli`.

### 2. Επαλήθευση της εγκατάστασης

```bash
cccode --version   # αναμενόμενη έξοδος: cccode v2.6.0
```

### 3. Εκτέλεση του CCcode

```bash
cd your-project
cccode
```

Κατά την πρώτη εκκίνηση, ρυθμίστε έναν πάροχο με τουλάχιστον ένα
**δωρεάν** μοντέλο. Οι εκδόσεις παραγωγής επιβάλλουν επιλογή μόνο δωρεάν
μοντέλων: τα μοντέλα επί πληρωμή και αγνώστου κόστους δεν είναι επιλέξιμα.
Δείτε τα επιλέξιμα μοντέλα:

```bash
cccode models --free
cccode models --why provider/model   # εξηγεί κάθε απόφαση επιλεξιμότητας
```

### Εναλλακτική: πρόγραμμα εγκατάστασης curl (Linux)

```bash
curl -fsSL https://aabo5.github.io/CCcode/v2/install | bash
```

Εγκαθιστά στο `~/.cccode/bin` και ενημερώνεται μέσω της υπογεγραμμένης
τροφοδοσίας CCcode. Στα Windows χρησιμοποιήστε την εγκατάσταση npm παραπάνω.

### Ενημέρωση & απεγκατάσταση

```bash
cccode upgrade                  # υπογεγραμμένη τροφοδοσία (εγκαταστάσεις npm ή curl)
npm install -g cccode-cli@latest
npm uninstall -g cccode-cli     # τα δεδομένα CCcode σας διατηρούνται εκτός αν τα διαγράψετε εσείς
```

### Αρχεία κυκλοφορίας & δόμηση από τον πηγαίο κώδικα

Κατεβάστε τα tarball εκκινητή/πλατφόρμας μαζί με τα `SHA256SUMS.txt` και
`provenance.json` από την [κυκλοφορία v2.5.2 στο GitHub](https://github.com/aabo5/CCcode/releases/tag/v2.6.0),
επαληθεύστε τα checksums και εγκαταστήστε τα tarball με npm. Ο πλήρης
οδηγός — επαληθευμένα checksums, πίνακας υποστηριζόμενων πλατφορμών,
σημειώσεις πρώτης εκτέλεσης και δόμηση από πηγαίο κώδικα — βρίσκεται στο
**[INSTALLATION.md](INSTALLATION.md)**.

> [!NOTE]
> Η εφαρμογή desktop δεν περιλαμβάνεται στην αρχική κυκλοφορία CLI (οι
> εγκαταστάτες της χρειάζονται ακόμη υπογραφή/νοταριοποίηση παραγωγής).
> Χρησιμοποιήστε το CLI παραπάνω.

---

## Χαρακτηριστικά

- **Μόνο δωρεάν, εκ σχεδιασμού** — οι εκδόσεις παραγωγής επιτρέπουν μόνο
  μοντέλα με επαληθευμένο μηδενικό κόστος· η επιλεξιμότητα, οι προσφορές
  και οι απορρίψεις εξηγούνται με το `cccode models --why`.
- **Ανθεκτικά checkpoints** — ημερολόγια εργασιών με ταξινόμηση παρενεργειών
  και ασφαλή ανάκτηση αντί για τυφλή επανάληψη.
- **Ομάδες πολλαπλών πρακτόρων** — γραφήματα εργασιών με πύλες εξάρτησης,
  μηνύματα πλαισιωμένα με προέλευση, απομόνωση worktree και πύλες συγχώνευσης.
- **Επαλήθευση βασισμένη σε αποδείξεις** — πύλες ολοκλήρωσης που
  υποστηρίζονται από εγγραφές απαιτήσεων/αποδείξεων και δακτυλικό αποτύπωμα
  κατάστασης κώδικα.
- **Καταγραφή ελέγχου** — τοπικό ίχνος ελέγχου με αλυσίδα hash, προεπιλογές
  αδειών, απόκρυψη μυστικών και εκκαθαρίσεις διατήρησης που δεν διαγράφουν
  ποτέ εγγραφές ελέγχου.
- **Μνήμη έργου** — τοπικές περιλήψεις Markdown ολοκληρωμένων συνεδριών στο `.cccode/memory/`, με αναζήτηση μέσω `cccode memory search`· χωρίς διακομιστή ή cloud.
- **Υπογεγραμμένες ενημερώσεις** — η τροφοδοσία ενημερώσεων και το πρόγραμμα
  εγκατάστασης είναι υπογεγραμμένα με Ed25519 και επαληθεύονται πριν την εφαρμογή.

## Εντολές

<p align="center">
  <img src=".github/assets/cccode-help.png" alt="Έξοδος του cccode --help" width="860">
</p>

| Εντολή | Τι κάνει |
|---|---|
| `cccode models --free` | Παραθέτει τα επιλέξιμα δωρεάν μοντέλα |
| `cccode audit list` / `verify` | Επιθεωρεί και επαληθεύει το ημερολόγιο ελέγχου |
| `cccode team list` / `status` | Επιθεωρεί τις ομάδες πρακτόρων |
| `cccode db check` / `backup` | Ελέγχει και δημιουργεί αντίγραφα όλων των βάσεων CCcode |
| `cccode service status` | Εμφανίζει τον διακομιστή παρασκηνίου |
| `cccode upgrade` | Ενημερώνει μέσω της υπογεγραμμένης τροφοδοσίας CCcode |
| `cccode run "<μήνυμα>"` | Εκτελεί εφάπαξ εργασία από το shell |

Εκτελέστε το `cccode --help` για την πλήρη αναφορά εντολών.

---

## Τεκμηρίωση

- **[INSTALLATION.md](INSTALLATION.md)** — ακριβής οδηγός εγκατάστασης, ενημέρωσης, απεγκατάστασης και δόμησης από πηγαίο κώδικα
- **[docs/cccode/FINAL_PRODUCTION_READINESS.md](docs/cccode/FINAL_PRODUCTION_READINESS.md)** — αρχείο επικύρωσης της κυκλοφορίας 2.5.2
- **[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)** — ειδοποιήσεις upstream και εξαρτήσεων

## Συνεισφορά

Issues και pull requests είναι ευπρόσδεκτα στο [GitHub](https://github.com/aabo5/CCcode).
Παρακαλούμε διαβάστε το [CONTRIBUTING.md](CONTRIBUTING.md) πριν υποβάλετε pull request.

## Άδεια & upstream

Το CCcode κυκλοφορεί υπό την άδεια MIT (δείτε το [LICENSE](LICENSE)). Είναι
fork του [OpenCode](https://github.com/anomalyco/opencode) 2.5.1 (MIT)· τα
εσωτερικά ονόματα πακέτων `@opencode/*` διατηρούνται για συμβατότητα. Το
CCcode είναι ανεξάρτητο έργο και δεν σχετίζεται με την ομάδα OpenCode.
