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

<p align="center"><strong>El agente de codificación con IA que solo usa modelos gratuitos.</strong></p>

<p align="center">
  <a href="https://www.npmjs.com/package/cccode-cli"><img alt="Versión en npm" src="https://img.shields.io/npm/v/cccode-cli?style=flat-square"></a>
  <a href="https://github.com/aabo5/CCcode/releases/tag/v2.6.0"><img alt="Release en GitHub" src="https://img.shields.io/github/v/release/aabo5/CCcode?style=flat-square&label=release"></a>
  <a href="https://github.com/aabo5/CCcode/actions/workflows/cccode-check.yml"><img alt="Estado de CI" src="https://img.shields.io/github/actions/workflow/status/aabo5/CCcode/cccode-check.yml?style=flat-square&branch=final-readiness&label=CI"></a>
  <img alt="Licencia: MIT" src="https://img.shields.io/badge/license-MIT-blue?style=flat-square">
</p>

<p align="center">
  CCcode es un fork de <a href="https://github.com/anomalyco/opencode">OpenCode</a> 2.5.1 (MIT) con<br>
  aplicación de modelos gratuitos, checkpoints duraderos, equipos multiagente, verificación<br>
  basada en evidencias y un registro de auditoría encadenado por hash. El comando es <code>cccode</code>; los alias heredados <code>opencode</code>/<code>opencode2</code> se mantienen por compatibilidad.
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
  <img src=".github/assets/cccode-install.png" alt="Terminal de CCcode: instalar cccode-cli y ejecutar comandos de CCcode" width="860">
</p>

---

## Instalación

CCcode se distribuye como el paquete npm **`cccode-cli`** (el nombre
simple `cccode` no está disponible en npm). Plataformas compatibles:
**Windows x64** y **Linux x64 (glibc)** en una CPU con AVX2.

### 1. Instalar con npm (recomendado)

Necesitas Node.js/npm. No hace falta Bun, clonar el repositorio ni un
compilador: npm solo ejecuta el instalador, que verifica el binario de tu
plataforma antes de reemplazarlo.

```bash
npm install -g cccode-cli
```

> [!TIP]
> En las versiones más recientes de npm, si la instalación advierte que los
> scripts de instalación fueron bloqueados, ejecútalo de nuevo con
> `npm install -g --allow-scripts=cccode-cli cccode-cli`.

### 2. Verificar la instalación

```bash
cccode --version   # esperado: cccode v2.6.0
```

### 3. Ejecutar CCcode

```bash
cd your-project
cccode
```

En el primer inicio, configura un proveedor con al menos un modelo
**gratuito**. Las builds de producción imponen la selección de modelos
gratuitos: los modelos de pago y de coste desconocido no son elegibles.
Consulta los modelos elegibles con:

```bash
cccode models --free
cccode models --why provider/model   # explica cada decisión de elegibilidad
```

### Alternativa: instalador curl (Linux)

```bash
curl -fsSL https://aabo5.github.io/CCcode/v2/install | bash
```

Instala en `~/.cccode/bin` y se actualiza mediante el feed firmado de
CCcode. En Windows, usa la instalación con npm indicada arriba.

### Actualizar y desinstalar

```bash
cccode upgrade                  # feed firmado (instalaciones npm o curl)
npm install -g cccode-cli@latest
npm uninstall -g cccode-cli     # tus datos de CCcode se conservan salvo que los borres
```

### Artefactos de release y compilación desde el código

Descarga los tarballs del lanzador y de la plataforma junto con
`SHA256SUMS.txt` y `provenance.json` desde la
[release v2.5.2 en GitHub](https://github.com/aabo5/CCcode/releases/tag/v2.6.0),
verifica las sumas de comprobación e instala los tarballs con npm. La guía
completa — sumas verificadas, matriz de plataformas, notas de primer
inicio y compilación desde el código — está en **[INSTALLATION.md](INSTALLATION.md)**.

> [!NOTE]
> La app de escritorio no forma parte de la release inicial de CLI (sus
> instaladores aún necesitan firma/notarización de producción). Usa la CLI anterior.

---

## Funciones

- **Solo gratuitos, por construcción** — las builds de producción solo
  permiten modelos con coste cero verificado; la elegibilidad, las
  promociones y los rechazos se explican con `cccode models --why`.
- **Checkpoints duraderos** — diarios de tareas con clasificación de
  efectos secundarios y recuperación segura en lugar de repetición ciega.
- **Equipos multiagente** — grafos de tareas con dependencias, mensajes
  enmarcados por procedencia, aislamiento con worktrees y merges controlados.
- **Verificación basada en evidencias** — puertas de finalización con
  registros de requisitos/evidencias y huella del estado del código.
- **Registro de auditoría** — pista de auditoría local encadenada por
  hash, con presets de permisos, redacción de secretos y purgas de
  retención que nunca borran registros de auditoría.
- **Memoria del proyecto** — resúmenes locales en Markdown de sesiones completadas en `.cccode/memory/`, buscables con `cccode memory search`; sin servidor ni nube.
- **Actualizaciones firmadas** — el feed de actualizaciones y el instalador
  están firmados con Ed25519 y se verifican antes de aplicar nada.

## Comandos

<p align="center">
  <img src=".github/assets/cccode-help.png" alt="Salida de cccode --help" width="860">
</p>

| Comando | Qué hace |
|---|---|
| `cccode models --free` | Lista los modelos gratuitos elegibles |
| `cccode audit list` / `verify` | Inspecciona y verifica el registro de auditoría |
| `cccode team list` / `status` | Inspecciona los equipos de agentes |
| `cccode db check` / `backup` | Comprueba y respalda todas las bases de datos de CCcode |
| `cccode service status` | Muestra el servidor en segundo plano |
| `cccode upgrade` | Actualiza mediante el feed firmado de CCcode |
| `cccode run "<mensaje>"` | Ejecuta una tarea puntual desde la shell |

Ejecuta `cccode --help` para ver la referencia completa de comandos.

---

## Documentación

- **[INSTALLATION.md](INSTALLATION.md)** — guía exacta de instalación, actualización, desinstalación y compilación desde el código
- **[docs/cccode/FINAL_PRODUCTION_READINESS.md](docs/cccode/FINAL_PRODUCTION_READINESS.md)** — registro de validación de la release 2.5.2
- **[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)** — avisos de upstream y dependencias

## Contribuir

Los issues y pull requests son bienvenidos en [GitHub](https://github.com/aabo5/CCcode).
Lee [CONTRIBUTING.md](CONTRIBUTING.md) antes de enviar un pull request.

## Licencia y upstream

CCcode se publica bajo la licencia MIT (consulta [LICENSE](LICENSE)). Es un
fork de [OpenCode](https://github.com/anomalyco/opencode) 2.5.1 (MIT); los
nombres internos de paquetes `@opencode/*` se conservan por compatibilidad.
CCcode es un proyecto independiente y no está afiliado al equipo de OpenCode.
