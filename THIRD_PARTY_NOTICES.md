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
| checkpoint-orchestrator | 2.0.0 / `26becb2` | MIT — Copyright (c) 2026 Evan | Approved for Stage 3 port; not copied. |
| opencode-ensemble | 0.21.5 / `f52c2af` | MIT — Copyright (c) 2026 opencode-ensemble contributors | Approved for Stage 4 **V2-only** port; not copied. |
| opencode-background-tasks | 0.3.0 / `122738a` | MIT — Copyright (c) 2026 PrismKitty | Approved for Stage 5 built-in TUI port; not copied. |
| opencode-resume-checkpoint | 0.1.0 / `83245f4` | MIT — Copyright (c) 2026 engida32 | Ideas only; not copied. |
| opencode-agent-memory | 2.6.0 / `fa796e0` | MIT asserted — Copyright (c) 2025 Josh Thomas | **Blocked for copying** pending provenance confirmation (see `docs/cccode/STAGE0.md`); not copied. |
| opencode-model-router | 1.0.0 / `38679b6` | **None** | Blocked; clean-room ideas only; not copied. |
| oh-my-openagent | 5.1.107 / `1ec5efb` | SUL-1.0 | Blocked; do not copy; not included. |
| Zoo-Code | `18e05e1` | Apache-2.0 | Rejected (architecture); not included. |

CCcode is built on OpenCode 2.5.1. Factual attribution does not imply upstream
sponsorship or endorsement, and no upstream name, logo, or mark is used as
CCcode identity. CCcode's own license is not yet chosen (pre-release gate);
the MIT portions above remain available under MIT regardless.
