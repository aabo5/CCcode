import { Option } from "effect"
import { EOL } from "node:os"
import { Effect } from "effect"
import { Commands } from "../../commands"
import { Runtime } from "../../../framework/runtime"
import { memoryRoot, search } from "@cccode/memory"

export default Runtime.handler(
  Commands.commands.memory.commands.search,
  Effect.fn("cli.memory.search")(function* (input) {
    const query = Option.getOrUndefined(input.query)
    if (!query) {
      process.stdout.write(`Usage: cccode memory search --query <text>${EOL}`)
      return
    }
    const limit = Number.parseInt(Option.getOrUndefined(input.limit) ?? "", 10) || 5
    const hits = search(memoryRoot(process.cwd()), query, Math.min(20, Math.max(1, limit)))
    if (hits.length === 0) {
      process.stdout.write(`No memories match.${EOL}`)
      return
    }
    process.stdout.write(
      hits.map((hit) => `${hit.id} [${hit.score}] ${hit.heading} (${hit.file})\n  ${hit.snippet}`).join(EOL) + EOL,
    )
  }),
)
