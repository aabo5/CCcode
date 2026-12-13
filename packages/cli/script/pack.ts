#!/usr/bin/env bun
import { $ } from "bun"
import pkg from "../package.json"
import { Script } from "@opencode/script"
import { archiveDir, npmDir } from "@opencode/script/pack"
import { existsSync } from "fs"
import { chmod, mkdir, rm, utimes } from "node:fs/promises"
import path from "node:path"

// Packs the built CLI (dist/) into npm tarballs in dist/npm and standalone archives in dist/archives at
// the repository root. The public distribution is the unscoped `cccode` npm package with unscoped
// platform packages (`cccode-windows-x64`, `cccode-linux-x64`, ...) as optional dependencies.
// Only runtime-tested targets are included in the initial release; other built
// targets stay out of the public package until they pass runtime smoke tests.
const dir = path.resolve(import.meta.dir, "..")
const repoRoot = path.resolve(dir, "../..")
const root = path.join(dir, "dist")
process.chdir(dir)
await mkdir(npmDir, { recursive: true })
await mkdir(archiveDir, { recursive: true })

await packDistribution({
  root,
  name: "cccode",
  description: "CCcode — the free-model AI coding agent",
  command: "cccode",
  legacyCommands: ["opencode", "cccode2", "opencode2"],
  binary: "cccode",
  packagePrefix: "cccode-",
  supportedTargets: new Set(["windows-x64", "linux-x64"]),
  os: ["linux", "win32"],
  cpu: ["x64"],
  archive: (target) => target.startsWith("linux-"),
})
if (existsSync(path.join(root, "node"))) {
  await packDistribution({
    root: path.join(root, "node"),
    name: "@opencode/cli-node",
    command: "cccode2-node",
    legacyCommands: ["opencode2-node"],
    binary: "cccode2-node",
    packagePrefix: "@opencode/cli-node-",
    archive: () => true,
  })
}

async function packDistribution(input: {
  root: string
  name: string
  description?: string
  command: string
  legacyCommands?: readonly string[]
  binary: string
  packagePrefix: string
  supportedTargets?: ReadonlySet<string>
  os?: readonly string[]
  cpu?: readonly string[]
  archive: (target: string) => boolean
}) {
  const binaries: Record<string, string> = {}
  const directories = new Map<string, string>()
  for (const filepath of new Bun.Glob("*/package.json").scanSync({ cwd: input.root })) {
    const item = await Bun.file(`${input.root}/${filepath}`).json()
    if (!item.name.startsWith(input.packagePrefix)) continue
    const target = item.name.slice(input.packagePrefix.length)
    if (input.supportedTargets && !input.supportedTargets.has(target)) continue
    binaries[item.name] = item.version
    directories.set(item.name, path.dirname(filepath))
  }
  console.log(input.name, "binaries", binaries)
  const versions = new Set(Object.values(binaries))
  if (versions.size > 1) throw new Error(`Binary package versions do not match for ${input.name}`)
  const version = versions.values().next().value
  if (!version) throw new Error(`No binary packages found for ${input.name}`)
  if (version !== Script.version) throw new Error(`Expected ${Script.version}, got ${version} for ${input.name}`)

  await $`mkdir -p ${input.root}/${input.name}/bin`
  await $`cp ./script/postinstall.mjs ${input.root}/${input.name}/postinstall.mjs`
  // Every published tarball ships the license texts its binary is distributed under.
  await $`cp ${path.join(repoRoot, "LICENSE")} ${input.root}/${input.name}/LICENSE`
  await $`cp ${path.join(repoRoot, "THIRD_PARTY_NOTICES.md")} ${input.root}/${input.name}/THIRD_PARTY_NOTICES.md`
  if (existsSync(path.join(dir, "npm-readme.md")))
    await $`cp ./npm-readme.md ${input.root}/${input.name}/README.md`
  for (const directory of directories.values())
    await $`cp ${path.join(repoRoot, "LICENSE")} ${path.join(input.root, directory, "LICENSE")}`
  await Bun.file(`${input.root}/${input.name}/bin/${input.command}.exe`).write(
    [
      `echo "Error: ${input.name}'s postinstall script was not run." >&2`,
      'echo "" >&2',
      'echo "This occurs when installation scripts are disabled." >&2',
      'echo "Run the package postinstall script or reinstall with scripts enabled." >&2',
      "exit 1",
      "",
    ].join("\n"),
  )
  await Bun.file(`${input.root}/${input.name}/package.json`).write(
    JSON.stringify(
      {
        name: input.name,
        bin: {
          [input.command]: `./bin/${input.command}.exe`,
          ...Object.fromEntries((input.legacyCommands ?? []).map((legacy) => [legacy, `./bin/${input.command}.exe`])),
        },
        ...(input.command !== input.binary ? { cccodeSourceBinary: input.binary } : {}),
        scripts: { postinstall: "node ./postinstall.mjs" },
        version,
        ...(input.description ? { description: input.description } : {}),
        license: pkg.license,
        os: input.os ?? ["darwin", "linux", "win32"],
        cpu: input.cpu ?? ["arm64", "x64"],
        optionalDependencies: binaries,
      },
      null,
      2,
    ),
  )

  await Promise.all(
    Object.keys(binaries).map((name) => pack(path.join(input.root, directories.get(name)!))),
  )
  await pack(`${input.root}/${input.name}`)
  await Promise.all(
    Object.keys(binaries)
      .map((name) => name.slice(input.packagePrefix.length))
      .filter(input.archive)
      .map((target) =>
        archive(path.join(input.root, directories.get(`${input.packagePrefix}${target}`)!, "bin"), target, input.binary),
      ),
  )
}

async function pack(directory: string) {
  if (process.platform !== "win32") await $`chmod -R 755 .`.cwd(directory)
  await $`bun pm pack --destination ${npmDir}`.cwd(directory)
}

async function archive(bin: string, target: string, binary: string) {
  const executable = `${binary}${target.startsWith("windows-") ? ".exe" : ""}`
  const source = path.join(bin, executable)
  if (!(await Bun.file(source).exists()) || !Bun.file(source).size) throw new Error(`Missing binary: ${source}`)
  // GitHub artifact downloads lose execute bits. Fixed timestamps make retries reproducible.
  await chmod(source, 0o755)
  await utimes(source, new Date("1980-01-01T00:00:00Z"), new Date("1980-01-01T00:00:00Z"))
  const extension = target.startsWith("linux-") ? "tar.gz" : "zip"
  const output = path.join(archiveDir, `${binary}-${target}.${extension}`)
  await rm(output, { force: true })
  if (extension === "tar.gz") {
    await $`tar --mtime=@0 --owner=0 --group=0 --numeric-owner -czf ${output} -C ${bin} ${executable}`
  }
  if (extension === "zip") await $`zip -X -q ${output} ${executable}`.cwd(bin)
  return output
}
