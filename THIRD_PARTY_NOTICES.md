# Third-Party Notices — CCcode Stage 0

Stage 0 contains **only the OpenCode baseline** (see the `LICENSE` file at the
repository root for its full MIT text). No candidate-repository code has been
copied into this tree yet. The register below records the license disposition
of every audited component; when a component is ported in a later stage, its
full license text must be vendored here and its entry in `licenses.json`
flipped to `included`.

| Component | Version / commit | License | Stage 0 status |
|---|---|---|---|
| OpenCode (engine) | 2.5.1 / `1bd6c99` | MIT — Copyright (c) 2025 opencode | **Included.** Full text in `LICENSE`. |
| checkpoint-orchestrator | 2.0.0 / `26becb2` | MIT — Copyright (c) 2026 Evan | **Included (Stage 3).** Store, schema v1–v2, service logic, pure utilities, and the eight original tool shapes were ported from this project into `packages/core/src/checkpoint/` and `packages/core/src/plugin/checkpoint.ts`, adapted to OpenCode 2.5.1/CCcode; the tool journal, side-effect classification, redaction, and resume planner are CCcode additions. Full MIT text in the next section. |
| opencode-ensemble | 0.21.5 / `f52c2af` | MIT — Copyright (c) 2026 opencode-ensemble contributors | **Included (Stage 4).** V2 architecture adapted: dual state machines, SQLite schema shape, message delivery model, sub-agent isolation, branch-preservation invariant, watchdog/recovery rules, and the 14-tool surface were ported into `packages/team/` and `packages/core/src/plugin/team.ts`, extended with CCcode lifecycle/task-graph/provenance/proposal rules. V1 code and dashboard were not ported. Full MIT text in the next section. |
| opencode-background-tasks | 0.3.0 / `122738a` | MIT — Copyright (c) 2026 PrismKitty | **Included (Stage 5).** Pure task-derivation logic and sidebar/shell-panel UI adapted into `packages/tui/src/feature-plugins/background/` as a built-in TUI plugin (relative imports, `cccode.background` id), plus a cross-session `/background` page. Full MIT text in the next section. |
| opencode-resume-checkpoint | 0.1.0 / `83245f4` | MIT — Copyright (c) 2026 engida32 | Ideas only; not copied. |
| opencode-agent-memory | 2.6.0 / `fa796e0` | MIT asserted — Copyright (c) 2025 Josh Thomas | **Blocked for copying** pending provenance confirmation (see `docs/cccode/STAGE0.md`); not copied. |
| opencode-model-router | 1.0.0 / `38679b6` | **None** | Blocked; clean-room ideas only; not copied. |
| oh-my-openagent | 5.1.107 / `1ec5efb` | SUL-1.0 | Blocked; do not copy; not included. |
| Zoo-Code | `18e05e1` | Apache-2.0 | Rejected (architecture); not included. |

CCcode is built on OpenCode 2.5.1. Factual attribution does not imply upstream
sponsorship or endorsement, and no upstream name, logo, or mark is used as
CCcode identity. CCcode's own contributions are distributed under the MIT
License in the repository-root `LICENSE` file (which also preserves the
upstream OpenCode MIT text), and the MIT portions above remain available
under MIT regardless.

Dependency-level license inventory (1082 packages, including MPL-2.0
native components and the CC-BY-SA-4.0 `commonmark-spec` test data) is
generated in `docs/cccode/DEPENDENCY_LICENSES.md`; those items' notices
must ship with any public distribution. Excluded research projects
(opencode-model-router, oh-my-openagent, Zoo-Code, agent-memory) are not
included in release artifacts.

## License text — checkpoint-orchestrator (MIT)

MIT License

Copyright (c) 2026 Evan

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## License text — opencode-ensemble (MIT)

MIT License

Copyright (c) 2026 opencode-ensemble contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## License text — opencode-background-tasks (MIT)

MIT License

Copyright (c) 2026 PrismKitty

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
