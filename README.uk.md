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

<p align="center"><strong>ШІ-агент для програмування, який використовує лише безкоштовні моделі.</strong></p>

<p align="center">
  <a href="https://www.npmjs.com/package/cccode-cli"><img alt="Версія в npm" src="https://img.shields.io/npm/v/cccode-cli?style=flat-square"></a>
  <a href="https://github.com/aabo5/CCcode/releases/tag/v2.5.5"><img alt="Реліз на GitHub" src="https://img.shields.io/github/v/release/aabo5/CCcode?style=flat-square&label=release"></a>
  <a href="https://github.com/aabo5/CCcode/actions/workflows/cccode-check.yml"><img alt="Статус CI" src="https://img.shields.io/github/actions/workflow/status/aabo5/CCcode/cccode-check.yml?style=flat-square&branch=final-readiness&label=CI"></a>
  <img alt="Ліцензія: MIT" src="https://img.shields.io/badge/license-MIT-blue?style=flat-square">
</p>

<p align="center">
  CCcode — це форк <a href="https://github.com/anomalyco/opencode">OpenCode</a> 2.5.1 (MIT) із<br>
  примусовим використанням безкоштовних моделей, довговічними чекпоїнтами, мультиагентними командами,<br>
  верифікацією на основі доказів і хеш-ланцюжком аудиту. Основна команда — <code>cccode</code>; успадковані <code>opencode</code>/<code>opencode2</code> лишаються як сумісні аліаси.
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
  <img src=".github/assets/cccode-install.png" alt="Термінал CCcode: встановлення cccode-cli та виконання команд CCcode" width="860">
</p>

---

## Встановлення

CCcode розповсюджується як npm-пакет **`cccode-cli`** (голе ім’я `cccode`
недоступне в npm). Підтримувані платформи: **Windows x64** та **Linux x64
(glibc)** на процесорі з підтримкою AVX2.

### 1. Встановлення через npm (рекомендовано)

Потрібні Node.js/npm. Bun, клонування репозиторію та компілятор не потрібні:
npm лише запускає інсталятор, який перевіряє платформний бінарник, перш ніж
його замінити.

```bash
npm install -g cccode-cli
```

> [!TIP]
> У нових версіях npm, якщо встановлення попереджає про заблоковані
> інсталяційні скрипти, повторіть із
> `npm install -g --allow-scripts=cccode-cli cccode-cli`.

### 2. Перевірка встановлення

```bash
cccode --version   # очікуваний вивід: cccode v2.5.5
```

### 3. Запуск CCcode

```bash
cd your-project
cccode
```

Під час першого запуску налаштуйте провайдера принаймні з однією
**безкоштовною** моделлю. Продакшн-збірки примусово дозволяють лише
безкоштовні моделі: платні моделі та моделі з невідомою вартістю недоступні.
Переглянути доступні моделі:

```bash
cccode models --free
cccode models --why provider/model   # пояснення кожного рішення про доступність
```

### Альтернатива: інсталятор через curl (Linux)

```bash
curl -fsSL https://aabo5.github.io/CCcode/v2/install | bash
```

Встановлює в `~/.cccode/bin` і оновлюється через підписаний фід CCcode.
У Windows використовуйте встановлення через npm, описане вище.

### Оновлення та видалення

```bash
cccode upgrade                  # підписаний фід (встановлення через npm і curl)
npm install -g cccode-cli@latest
npm uninstall -g cccode-cli     # ваші дані CCcode зберігаються, якщо ви не видалите їх самі
```

### Релізні артефакти та збірка з початкового коду

Завантажте тарболи лаунчера/платформи разом із `SHA256SUMS.txt` та
`provenance.json` із [релізу v2.5.2 на GitHub](https://github.com/aabo5/CCcode/releases/tag/v2.5.5),
перевірте контрольні суми та встановіть тарболи через npm. Повний посібник —
перевірені суми, матриця платформ, зауваження щодо першого запуску та збірка
з початкового коду — у **[INSTALLATION.md](INSTALLATION.md)**.

> [!NOTE]
> Десктопний застосунок не входить до початкового CLI-релізу (його
> інсталяторам ще потрібні продакшн-підпис/нотаризація). Використовуйте CLI вище.

---

## Можливості

- **Лише безкоштовні за задумом** — продакшн-збірки дозволяють лише моделі
  з підтвердженою нульовою вартістю; доступність, акції та відмови
  пояснюються через `cccode models --why`.
- **Довговічні чекпоїнти** — журнали завдань із класифікацією побічних
  ефектів і безпечним відновленням замість сліпого повтору.
- **Мультиагентні команди** — графи завдань із залежностями, повідомлення
  з фреймінгом походження, ізоляція worktree та гейтовані мерджі.
- **Верифікація на основі доказів** — гейти завершення, підкріплені записами
  вимог/доказів і відбитком стану коду.
- **Журнал аудиту** — локальний аудиторський ланцюжок із хеш-зв’язкою,
  пресетами дозволів, редагуванням секретів і очищенням за строком
  зберігання, яке ніколи не видаляє записи аудиту.
- **Пам'ять проєкту** — локальні Markdown-зведення завершених сесій у `.cccode/memory/`, пошук через `cccode memory search`; сервер і хмара не потрібні.
- **Підписані оновлення** — фід оновлень та інсталятор підписані Ed25519 і
  перевіряються перед застосуванням.

## Команди

<p align="center">
  <img src=".github/assets/cccode-help.png" alt="Вивід cccode --help" width="860">
</p>

| Команда | Що робить |
|---|---|
| `cccode models --free` | Список доступних безкоштовних моделей |
| `cccode audit list` / `verify` | Перегляд і перевірка журналу аудиту |
| `cccode team list` / `status` | Перегляд агентних команд |
| `cccode db check` / `backup` | Перевірка та резервне копіювання всіх баз CCcode |
| `cccode service status` | Показати фоновий сервер |
| `cccode upgrade` | Оновлення через підписаний фід CCcode |
| `cccode run "<повідомлення>"` | Разове завдання з оболонки |

Повний довідник команд: `cccode --help`.

---

## Документація

- **[INSTALLATION.md](INSTALLATION.md)** — точний посібник із встановлення, оновлення, видалення та збірки з початкового коду
- **[docs/cccode/FINAL_PRODUCTION_READINESS.md](docs/cccode/FINAL_PRODUCTION_READINESS.md)** — запис про валідацію релізу 2.5.2
- **[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)** — сповіщення про upstream і залежності

## Участь у розробці

Issues і pull request вітаються на [GitHub](https://github.com/aabo5/CCcode).
Будь ласка, прочитайте [CONTRIBUTING.md](CONTRIBUTING.md) перед надсиланням pull request.

## Ліцензія та upstream

CCcode розповсюджується за ліцензією MIT (див. [LICENSE](LICENSE)). Це форк
[OpenCode](https://github.com/anomalyco/opencode) 2.5.1 (MIT); внутрішні
назви пакетів `@opencode/*` збережено для сумісності. CCcode — незалежний
проєкт і не пов’язаний із командою OpenCode.
