import { EOL } from "node:os"
import { Effect } from "effect"
import { Commands } from "../../commands"
import { Runtime } from "../../../framework/runtime"
import { listSections, memoryRoot } from "@cccode/memory"

export default Runtime.handler(
  Commands.commands.memory.commands.list,
  Effect.fn("cli.memory.list")(function* () {
    const sections = listSections(memoryRoot(process.cwd())).slice().reverse()
    if (sections.length === 0) {
      process.stdout.write(`No project memory yet. (.cccode/memory)${EOL}`)
      return
    }
    process.stdout.write(sections.slice(0, 50).map((section) => `${section.id} ${section.heading}`).join(EOL) + EOL)
  }),
)
