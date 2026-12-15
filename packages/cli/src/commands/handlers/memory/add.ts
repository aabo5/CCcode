import { Option } from "effect"
import { EOL } from "node:os"
import { Effect } from "effect"
import { Commands } from "../../commands"
import { Runtime } from "../../../framework/runtime"
import { addNote, memoryRoot } from "@cccode/memory"

export default Runtime.handler(
  Commands.commands.memory.commands.add,
  Effect.fn("cli.memory.add")(function* (input) {
    const text = Option.getOrUndefined(input.text)?.trim()
    if (!text) {
      process.stdout.write(`Usage: cccode memory add --text <note>${EOL}`)
      return
    }
    const note = addNote(memoryRoot(process.cwd()), text)
    process.stdout.write(`Saved ${note.id} (${note.file})${EOL}`)
  }),
)
