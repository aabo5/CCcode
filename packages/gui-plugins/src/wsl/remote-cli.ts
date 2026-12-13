// The part of the SSH plugin's remote CLI scripts that WSL uses. Plugins share only contracts, so
// keep the two copies in step.

export function quote(value: string) {
  return `'${value.replaceAll("'", "'\\''")}'`
}

function requireVersion(version: string) {
  if (version !== "local" && !/^[0-9][a-zA-Z0-9.+-]*$/.test(version)) throw new Error(version)

  return version
}

export function discoverScript() {
  return `cli=""
if [ -z "$cli" ] && [ -x "$HOME/.cccode/bin/cccode" ]; then cli="$HOME/.cccode/bin/cccode"; fi
if [ -z "$cli" ] && [ -x "$HOME/.opencode/bin/opencode" ]; then cli="$HOME/.opencode/bin/opencode"; fi
if [ -n "$cli" ]; then printf '%s\\n' "$cli"; fi
`
}

// Adapters supply a quoted shell expression, including remote HOME or wslpath expansion.
export function versionScript(command: string) {
  return `if [ -x ${command} ]; then ${command} --version 2>/dev/null || true; fi\n`
}

export function parseVersion(output: string) {
  const line = output
    .split(/\r?\n/)
    .find((line) => line.trim())
    ?.trim()

  if (!line) return null
  const marker = line.lastIndexOf(" v")
  const version = marker === -1 ? line : line.slice(marker + 2)

  if (!version) throw new Error("V2 CLI did not provide a version")

  return version
}

/**
 * Installs the CCcode binary inside WSL from the published npm platform
 * package. Never runs the upstream OpenCode installer: there is no hosted
 * CCcode installer feed yet, so the archive flow is the only download path.
 * A local development binary (`binary`) is copied instead of downloading.
 */
export function installScript(input: { version: string; binary?: string }) {
  const version = requireVersion(input.version)
  const verify = `test "$("$HOME/.cccode/bin/cccode" --version | awk '{print $NF}' | sed 's/^v//')" = ${quote(version)}`

  if (input.binary)
    return `set -eu
mkdir -p "$HOME/.cccode/bin"
cp ${input.binary} "$HOME/.cccode/bin/cccode"
chmod 755 "$HOME/.cccode/bin/cccode"
${verify}
`

  return `set -eu
arch=$(uname -m)
case "$arch" in x86_64|amd64) arch=x64 ;; aarch64|arm64) arch=arm64 ;; *) echo "Unsupported architecture: $arch" >&2; exit 1 ;; esac
target="linux-$arch"
if [ "$arch" = x64 ] && ! grep -qwi avx2 /proc/cpuinfo 2>/dev/null; then target="$target-baseline"; fi
if [ -f /etc/alpine-release ] || (ldd --version 2>&1 | grep -qi musl); then target="$target-musl"; fi
url="https://registry.npmjs.org/cccode-$target/-/cccode-$target-${version}.tgz"
stage=$(mktemp -d)
trap 'rm -rf "$stage"' EXIT
if command -v curl >/dev/null 2>&1; then
  curl -fsSL --connect-timeout 15 --max-time 300 "$url" -o "$stage/archive.tgz"
else
  wget -T 120 -O "$stage/archive.tgz" "$url"
fi
tar -xzf "$stage/archive.tgz" -C "$stage"
mkdir -p "$HOME/.cccode/bin"
cp "$stage/package/bin/cccode" "$HOME/.cccode/bin/cccode"
chmod 755 "$HOME/.cccode/bin/cccode"
${verify}
`
}
