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

<p align="center"><strong>O agente de codificação com IA que usa apenas modelos gratuitos.</strong></p>

<p align="center">
  <a href="https://www.npmjs.com/package/cccode-cli"><img alt="Versão no npm" src="https://img.shields.io/npm/v/cccode-cli?style=flat-square"></a>
  <a href="https://github.com/aabo5/CCcode/releases/tag/v2.6.0"><img alt="Release no GitHub" src="https://img.shields.io/github/v/release/aabo5/CCcode?style=flat-square&label=release"></a>
  <a href="https://github.com/aabo5/CCcode/actions/workflows/cccode-check.yml"><img alt="Status do CI" src="https://img.shields.io/github/actions/workflow/status/aabo5/CCcode/cccode-check.yml?style=flat-square&branch=final-readiness&label=CI"></a>
  <img alt="Licença: MIT" src="https://img.shields.io/badge/license-MIT-blue?style=flat-square">
</p>

<p align="center">
  O CCcode é um fork do <a href="https://github.com/anomalyco/opencode">OpenCode</a> 2.5.1 (MIT) com<br>
  imposição de modelos gratuitos, checkpoints duráveis, equipes multiagente, verificação<br>
  baseada em evidências e um log de auditoria encadeado por hash. O comando é <code>cccode</code>; os aliases legados <code>opencode</code>/<code>opencode2</code> continuam disponíveis.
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
  <img src=".github/assets/cccode-install.png" alt="Terminal do CCcode: instalar o cccode-cli e executar comandos do CCcode" width="860">
</p>

---

## Instalação

O CCcode é distribuído como o pacote npm **`cccode-cli`** (o nome simples
`cccode` não está disponível no npm). Plataformas suportadas: **Windows
x64** e **Linux x64 (glibc)** em uma CPU com AVX2.

### 1. Instalar com npm (recomendado)

Você precisa de Node.js/npm. Não é necessário Bun, clone do repositório
nem compilador: o npm apenas executa o instalador, que verifica o binário
da sua plataforma antes de substituí-lo.

```bash
npm install -g cccode-cli
```

> [!TIP]
> Em versões recentes do npm, se a instalação avisar que os scripts de
> instalação foram bloqueados, execute novamente com
> `npm install -g --allow-scripts=cccode-cli cccode-cli`.

### 2. Verificar a instalação

```bash
cccode --version   # esperado: cccode v2.6.0
```

### 3. Executar o CCcode

```bash
cd your-project
cccode
```

Na primeira execução, configure um provedor com pelo menos um modelo
**gratuito**. Builds de produção impõem a seleção de modelos apenas
gratuitos: modelos pagos e de custo desconhecido são inelegíveis.
Inspecione os modelos elegíveis com:

```bash
cccode models --free
cccode models --why provider/model   # explica cada decisão de elegibilidade
```

### Alternativa: instalador curl (Linux)

```bash
curl -fsSL https://aabo5.github.io/CCcode/v2/install | bash
```

Instala em `~/.cccode/bin` e atualiza pelo feed assinado do CCcode. No
Windows, use a instalação via npm acima.

### Atualizar e desinstalar

```bash
cccode upgrade                  # feed assinado (instalações npm ou curl)
npm install -g cccode-cli@latest
npm uninstall -g cccode-cli     # seus dados do CCcode são mantidos, salvo se você apagá-los
```

### Artefatos da release e build do código-fonte

Baixe os tarballs do launcher e da plataforma junto com `SHA256SUMS.txt`
e `provenance.json` da [release v2.5.2 no GitHub](https://github.com/aabo5/CCcode/releases/tag/v2.6.0),
verifique os checksums e instale os tarballs com npm. O guia completo —
checksums verificados, matriz de plataformas, notas da primeira execução
e build do código-fonte — está em **[INSTALLATION.md](INSTALLATION.md)**.

> [!NOTE]
> O app desktop não faz parte da release CLI inicial (seus instaladores
> ainda precisam de assinatura/notarização de produção). Use a CLI acima.

---

## Recursos

- **Somente gratuitos, por construção** — builds de produção permitem
  apenas modelos com custo zero verificado; elegibilidade, promoções e
  recusas são explicáveis com `cccode models --why`.
- **Checkpoints duráveis** — diários de tarefas com classificação de
  efeitos colaterais e recuperação segura em vez de replay cego.
- **Equipes multiagente** — grafos de tarefas dependentes, mensagens
  enquadradas por proveniência, isolamento por worktree e merges controlados.
- **Verificação baseada em evidências** — gates de conclusão apoiados por
  registros de requisitos/evidências e fingerprint do estado do código.
- **Log de auditoria** — trilha de auditoria local encadeada por hash, com
  presets de permissão, redação de segredos e expurgos de retenção que
  nunca apagam registros de auditoria.
- **Memória do projeto** — resumos locais em Markdown de sessões concluídas em `.cccode/memory/`, pesquisáveis com `cccode memory search`; sem servidor ou nuvem.
- **Atualizações assinadas** — o feed de atualização e o instalador são
  assinados com Ed25519 e verificados antes de qualquer aplicação.

## Comandos

<p align="center">
  <img src=".github/assets/cccode-help.png" alt="Saída de cccode --help" width="860">
</p>

| Comando | O que faz |
|---|---|
| `cccode models --free` | Lista os modelos gratuitos elegíveis |
| `cccode audit list` / `verify` | Inspeciona e verifica o log de auditoria |
| `cccode team list` / `status` | Inspeciona as equipes de agentes |
| `cccode db check` / `backup` | Verifica e faz backup de todos os bancos do CCcode |
| `cccode service status` | Mostra o servidor em segundo plano |
| `cccode upgrade` | Atualiza pelo feed assinado do CCcode |
| `cccode run "<mensagem>"` | Executa uma tarefa única a partir do shell |

Execute `cccode --help` para a referência completa de comandos.

---

## Documentação

- **[INSTALLATION.md](INSTALLATION.md)** — guia exato de instalação, atualização, desinstalação e build do código-fonte
- **[docs/cccode/FINAL_PRODUCTION_READINESS.md](docs/cccode/FINAL_PRODUCTION_READINESS.md)** — registro de validação da release 2.5.2
- **[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)** — avisos de upstream e dependências

## Contribuindo

Issues e pull requests são bem-vindos no [GitHub](https://github.com/aabo5/CCcode).
Leia [CONTRIBUTING.md](CONTRIBUTING.md) antes de enviar um pull request.

## Licença e upstream

O CCcode é lançado sob a licença MIT (consulte [LICENSE](LICENSE)). É um
fork do [OpenCode](https://github.com/anomalyco/opencode) 2.5.1 (MIT); os
nomes internos de pacotes `@opencode/*` são mantidos por compatibilidade.
O CCcode é um projeto independente, sem afiliação com a equipe OpenCode.
