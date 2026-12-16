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

<p align="center"><strong>L’agent de codage IA qui n’utilise que des modèles gratuits.</strong></p>

<p align="center">
  <a href="https://www.npmjs.com/package/cccode-cli"><img alt="Version npm" src="https://img.shields.io/npm/v/cccode-cli?style=flat-square"></a>
  <a href="https://github.com/aabo5/CCcode/releases/tag/v2.6.0"><img alt="Release GitHub" src="https://img.shields.io/github/v/release/aabo5/CCcode?style=flat-square&label=release"></a>
  <a href="https://github.com/aabo5/CCcode/actions/workflows/cccode-check.yml"><img alt="Statut CI" src="https://img.shields.io/github/actions/workflow/status/aabo5/CCcode/cccode-check.yml?style=flat-square&branch=final-readiness&label=CI"></a>
  <img alt="Licence : MIT" src="https://img.shields.io/badge/license-MIT-blue?style=flat-square">
</p>

<p align="center">
  CCcode est un fork d’<a href="https://github.com/anomalyco/opencode">OpenCode</a> 2.5.1 (MIT) avec<br>
  application des modèles gratuits, checkpoints durables, équipes multi-agents, vérification<br>
  fondée sur les preuves et journal d’audit chaîné par hachage. La commande est <code>cccode</code> ; les alias hérités <code>opencode</code>/<code>opencode2</code> restent disponibles.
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
  <img src=".github/assets/cccode-install.png" alt="Terminal CCcode : installer cccode-cli et lancer des commandes CCcode" width="860">
</p>

---

## Installation

CCcode est distribué sous le package npm **`cccode-cli`** (le nom simple
`cccode` n’est pas disponible sur npm). Plateformes prises en charge :
**Windows x64** et **Linux x64 (glibc)** sur un CPU compatible AVX2.

### 1. Installer avec npm (recommandé)

Vous avez besoin de Node.js/npm. Ni Bun, ni dépôt cloné, ni compilateur ne
sont requis : npm exécute uniquement l’installateur, qui vérifie le
binaire de votre plateforme avant de le remplacer.

```bash
npm install -g cccode-cli
```

> [!TIP]
> Sur les versions npm récentes, si l’installation avertit que les scripts
> d’installation ont été bloqués, relancez avec
> `npm install -g --allow-scripts=cccode-cli cccode-cli`.

### 2. Vérifier l’installation

```bash
cccode --version   # attendu : cccode v2.6.0
```

### 3. Lancer CCcode

```bash
cd your-project
cccode
```

Lors du premier lancement, configurez un fournisseur avec au moins un
modèle **gratuit**. Les builds de production imposent la sélection de
modèles gratuits : les modèles payants et à coût inconnu sont inéligibles.
Inspectez les modèles éligibles avec :

```bash
cccode models --free
cccode models --why provider/model   # explique chaque décision d’éligibilité
```

### Alternative : installateur curl (Linux)

```bash
curl -fsSL https://aabo5.github.io/CCcode/v2/install | bash
```

Il installe dans `~/.cccode/bin` et se met à jour via le flux signé de
CCcode. Sous Windows, utilisez l’installation npm ci-dessus.

### Mettre à jour & désinstaller

```bash
cccode upgrade                  # flux signé (installations npm ou curl)
npm install -g cccode-cli@latest
npm uninstall -g cccode-cli     # vos données CCcode sont conservées sauf suppression manuelle
```

### Artefacts de release & build depuis les sources

Téléchargez les tarballs lanceur/plateforme ainsi que `SHA256SUMS.txt` et
`provenance.json` depuis la [release GitHub v2.5.2](https://github.com/aabo5/CCcode/releases/tag/v2.6.0),
vérifiez les sommes de contrôle, puis installez les tarballs avec npm. Le
guide complet — sommes vérifiées, matrice des plateformes, notes de
premier lancement et build depuis les sources — est dans **[INSTALLATION.md](INSTALLATION.md)**.

> [!NOTE]
> L’application desktop ne fait pas partie de la release CLI initiale (ses
> installateurs ont encore besoin d’une signature/notarisation de
> production). Utilisez la CLI ci-dessus.

---

## Fonctionnalités

- **Gratuit uniquement, par construction** — les builds de production
  n’autorisent que des modèles au coût nul vérifié ; l’éligibilité, les
  promotions et les refus s’expliquent via `cccode models --why`.
- **Checkpoints durables** — journaux de tâches avec classification des
  effets de bord et reprise sûre au lieu d’une rejeu aveugle.
- **Équipes multi-agents** — graphes de tâches dépendants, messages cadrés
  par provenance, isolation par worktree et merges contrôlés.
- **Vérification fondée sur les preuves** — portes de complétion adossées
  à des enregistrements d’exigences/preuves et à l’empreinte de l’état du code.
- **Journal d’audit** — piste d’audit locale chaînée par hachage, avec
  préréglages de permissions, rédaction des secrets et purges de rétention
  qui ne suppriment jamais les enregistrements d’audit.
- **Mémoire du projet** — résumés Markdown locaux des sessions terminées sous `.cccode/memory/`, recherchables avec `cccode memory search` ; aucun serveur ni cloud requis.
- **Mises à jour signées** — le flux de mise à jour et l’installateur sont
  signés Ed25519 et vérifiés avant toute application.

## Commandes

<p align="center">
  <img src=".github/assets/cccode-help.png" alt="Sortie de cccode --help" width="860">
</p>

| Commande | Rôle |
|---|---|
| `cccode models --free` | Liste les modèles gratuits éligibles |
| `cccode audit list` / `verify` | Inspecte et vérifie le journal d’audit |
| `cccode team list` / `status` | Inspecte les équipes d’agents |
| `cccode db check` / `backup` | Vérifie et sauvegarde les bases CCcode |
| `cccode service status` | Affiche le serveur d’arrière-plan |
| `cccode upgrade` | Met à jour via le flux signé CCcode |
| `cccode run "<message>"` | Exécute une tâche ponctuelle depuis le shell |

Lancez `cccode --help` pour la référence complète des commandes.

---

## Documentation

- **[INSTALLATION.md](INSTALLATION.md)** — guide exact d’installation, de mise à jour, de désinstallation et de build depuis les sources
- **[docs/cccode/FINAL_PRODUCTION_READINESS.md](docs/cccode/FINAL_PRODUCTION_READINESS.md)** — dossier de validation de la release 2.5.2
- **[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)** — mentions upstream et dépendances

## Contribuer

Les issues et pull requests sont bienvenus sur [GitHub](https://github.com/aabo5/CCcode).
Veuillez lire [CONTRIBUTING.md](CONTRIBUTING.md) avant de soumettre une pull request.

## Licence & upstream

CCcode est publié sous licence MIT (voir [LICENSE](LICENSE)). C’est un fork
d’[OpenCode](https://github.com/anomalyco/opencode) 2.5.1 (MIT) ; les noms
internes de packages `@opencode/*` sont conservés pour compatibilité.
CCcode est un projet indépendant, sans affiliation avec l’équipe OpenCode.
