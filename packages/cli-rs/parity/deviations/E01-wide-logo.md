# E.1: wide home logo

TypeScript: at terminal width 84 and above, the home logo is the wide 8-row CCcode wordmark
(76 columns: ember CC, sand code, split at column 37), with a short boot sweep on first mount.
Below that width it renders the compact 3-row logo in the existing stepped fallbacks.

Rust: keeps rendering the compact 3-row logo at every width.

Reason: regenerating the E.1 home fixtures is required before the Rust client can switch, and
`parity/fixtures.ts` currently fails on Windows paths (`/C:/Users/...%20...`) in the CCcode
release environment, which also has no Rust toolchain. Port the wide logo (split at column 37,
`interactive().step(400)` for the ember segment) together with fixture regeneration on a system
where both work.
