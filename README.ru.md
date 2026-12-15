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

<p align="center"><strong>ИИ-агент для программирования, использующий только бесплатные модели.</strong></p>

<p align="center">
  <a href="https://www.npmjs.com/package/cccode-cli"><img alt="Версия в npm" src="https://img.shields.io/npm/v/cccode-cli?style=flat-square"></a>
  <a href="https://github.com/aabo5/CCcode/releases/tag/v2.5.5"><img alt="Релиз на GitHub" src="https://img.shields.io/github/v/release/aabo5/CCcode?style=flat-square&label=release"></a>
  <a href="https://github.com/aabo5/CCcode/actions/workflows/cccode-check.yml"><img alt="Статус CI" src="https://img.shields.io/github/actions/workflow/status/aabo5/CCcode/cccode-check.yml?style=flat-square&branch=final-readiness&label=CI"></a>
  <img alt="Лицензия: MIT" src="https://img.shields.io/badge/license-MIT-blue?style=flat-square">
</p>

<p align="center">
  CCcode — это форк <a href="https://github.com/anomalyco/opencode">OpenCode</a> 2.5.1 (MIT) с<br>
  принудительным использованием бесплатных моделей, долговечными чекпоинтами, мульти-агентными командами,<br>
  верификацией на основе доказательств и хэш-цепочкой аудита. Основная команда — <code>cccode</code>; унаследованные <code>opencode</code>/<code>opencode2</code> остаются как совместимые алиасы.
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
  <img src=".github/assets/cccode-install.png" alt="Терминал CCcode: установка cccode-cli и выполнение команд CCcode" width="860">
</p>

---

## Установка

CCcode распространяется как npm-пакет **`cccode-cli`** (голое имя `cccode`
недоступно в npm). Поддерживаемые платформы: **Windows x64** и **Linux x64
(glibc)** на процессоре с поддержкой AVX2.

### 1. Установка через npm (рекомендуется)

Нужны Node.js/npm. Bun, клонирование репозитория и компилятор не требуются:
npm лишь запускает установщик, который проверяет платформенный бинарник,
прежде чем заменить его.

```bash
npm install -g cccode-cli
```

> [!TIP]
> В новых версиях npm, если установка предупреждает о заблокированных
> установочных скриптах, повторите с
> `npm install -g --allow-scripts=cccode-cli cccode-cli`.

### 2. Проверка установки

```bash
cccode --version   # ожидаемый вывод: cccode v2.5.5
```

### 3. Запуск CCcode

```bash
cd your-project
cccode
```

При первом запуске настройте провайдера хотя бы с одной **бесплатной**
моделью. Продакшн-сборки принудительно разрешают только бесплатные модели:
платные модели и модели с неизвестной стоимостью недоступны. Посмотреть
доступные модели:

```bash
cccode models --free
cccode models --why provider/model   # объяснение каждого решения о доступности
```

### Альтернатива: установщик через curl (Linux)

```bash
curl -fsSL https://aabo5.github.io/CCcode/v2/install | bash
```

Устанавливает в `~/.cccode/bin` и обновляется через подписанный фид CCcode.
В Windows используйте установку через npm, описанную выше.

### Обновление и удаление

```bash
cccode upgrade                  # подписанный фид (установки через npm и curl)
npm install -g cccode-cli@latest
npm uninstall -g cccode-cli     # ваши данные CCcode сохраняются, если вы не удалите их сами
```

### Релизные артефакты и сборка из исходников

Скачайте тарболы лаунчера/платформы вместе с `SHA256SUMS.txt` и
`provenance.json` из [релиза v2.5.2 на GitHub](https://github.com/aabo5/CCcode/releases/tag/v2.5.5),
проверьте контрольные суммы и установите тарболы через npm. Полное
руководство — проверенные суммы, матрица платформ, замечания о первом
запуске и сборка из исходников — в **[INSTALLATION.md](INSTALLATION.md)**.

> [!NOTE]
> Десктопное приложение не входит в начальный CLI-релиз (его установщикам
> ещё нужны продакшн-подпись/нотаризация). Используйте CLI выше.

---

## Возможности

- **Только бесплатные, по построению** — продакшн-сборки разрешают лишь
  модели с подтверждённой нулевой стоимостью; доступность, акции и отказы
  объясняются через `cccode models --why`.
- **Долговечные чекпоинты** — журналы задач с классификацией побочных
  эффектов и безопасным восстановлением вместо слепого повтора.
- **Мульти-агентные команды** — графы задач с зависимостями, сообщения с
  фреймингом происхождения, изоляция worktree и гейтованные мержи.
- **Верификация на основе доказательств** — гейты завершения, подкреплённые
  записями требований/доказательств и отпечатком состояния кода.
- **Журнал аудита** — локальная аудиторская цепочка с хэш-связкой,
  пресетами разрешений, редактированием секретов и чисткой по сроку
  хранения, которая никогда не удаляет записи аудита.
- **Память проекта** — локальные Markdown-сводки завершённых сессий в `.cccode/memory/`, поиск через `cccode memory search`; сервер и облако не нужны.
- **Подписанные обновления** — фид обновлений и установщик подписаны
  Ed25519 и проверяются перед применением.

## Команды

<p align="center">
  <img src=".github/assets/cccode-help.png" alt="Вывод cccode --help" width="860">
</p>

| Команда | Что делает |
|---|---|
| `cccode models --free` | Список доступных бесплатных моделей |
| `cccode audit list` / `verify` | Просмотр и проверка журнала аудита |
| `cccode team list` / `status` | Просмотр агентных команд |
| `cccode db check` / `backup` | Проверка и резервное копирование всех баз CCcode |
| `cccode service status` | Показать фоновый сервер |
| `cccode upgrade` | Обновление через подписанный фид CCcode |
| `cccode run "<сообщение>"` | Разовая задача из оболочки |

Полный справочник команд: `cccode --help`.

---

## Документация

- **[INSTALLATION.md](INSTALLATION.md)** — точное руководство по установке, обновлению, удалению и сборке из исходников
- **[docs/cccode/FINAL_PRODUCTION_READINESS.md](docs/cccode/FINAL_PRODUCTION_READINESS.md)** — запись о валидации релиза 2.5.2
- **[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)** — уведомления об upstream и зависимостях

## Участие в разработке

Issues и pull request приветствуются на [GitHub](https://github.com/aabo5/CCcode).
Пожалуйста, прочитайте [CONTRIBUTING.md](CONTRIBUTING.md) перед отправкой pull request.

## Лицензия и upstream

CCcode распространяется по лицензии MIT (см. [LICENSE](LICENSE)). Это форк
[OpenCode](https://github.com/anomalyco/opencode) 2.5.1 (MIT); внутренние
имена пакетов `@opencode/*` сохранены для совместимости. CCcode — независимый
проект и не связан с командой OpenCode.
