import path from "node:path"
import { databaseFilename } from "@opencode/util/brand"
import { OPENCODE_CHANNEL } from "./version"

export function databasePath(data: string) {
  const filename = databaseFilename(OPENCODE_CHANNEL)
  return filename === ":memory:" ? filename : path.resolve(data, filename)
}
