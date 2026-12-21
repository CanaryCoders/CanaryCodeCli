export * as GlobTool from "./glob.js"

import { ToolFailure } from "@canarycode/ai/effect"
import type { Context } from "@canarycode/plugin/effect/plugin"
import { Effect, Schema } from "effect"
import path from "path"
import { toolFailure } from "../runtime.js"
import { ToolOutput } from "../../tool-output.js"
import { ToolSearch } from "../search.js"
import { FileSystem } from "../../filesystem.js"
import { Location } from "../../location.js"
import { FileAccess } from "../../file-access.js"
import { Ripgrep } from "../../ripgrep.js"
import { RelativePath } from "../../schema.js"
import { Permission } from "../../permission.js"

export const name = "glob"

export const Input = Schema.Struct({
  pattern: FileSystem.GlobInput.fields.pattern.annotate({ description: "Glob pattern to match files against" }),
  path: Schema.optionalKey(RelativePath).annotate({
    description: "Directory to search. Defaults to the current working directory.",
  }),
  hidden: FileSystem.GlobInput.fields.hidden.annotate({
    description: "Include hidden files and directories (default: false).",
  }),
  limit: FileSystem.GlobInput.fields.limit.annotate({
    description: `Maximum number of matching files to return (default: ${FileSystem.DEFAULT_SEARCH_LIMIT})`,
  }),
})

export const Output = Schema.Array(FileSystem.Entry)
type EncodedOutput = typeof Output.Encoded

/** Format raw search results into the concise line-oriented output models expect. */
export const toModelContent = (entries: EncodedOutput, truncated = false) => {
  const lines = entries.length === 0 ? ["No files found"] : entries.map((item) => item.path)
  if (truncated)
    lines.push(
      "",
      `(Results are truncated: showing first ${entries.length} results. Consider using a more specific path or pattern.)`,
    )
  return lines.join("\n")
}

/** Glob leaf that defaults its filesystem root to the active Location. */
export const Plugin = {
  id: "canarycode.tool.glob",
  effect: Effect.fn("GlobTool.Plugin")(function* (ctx: Context) {
    const ripgrep = yield* Ripgrep.Service
    const output = yield* ToolOutput.Service
    const location = yield* Location.Service
    const access = yield* FileAccess.Service
    const permission = yield* Permission.Service

    yield* ctx.tool
      .transform((editor) =>
        editor.add({
          name,
          options: { codemode: false },
          description: 'Search file paths using a glob pattern (examples: "**/*.ts", "src/**/*.tsx").',
          input: Input,
          output: Output,
          execute: (input, context) =>
            Effect.gen(function* () {
              const searchPath = input.path === "undefined" || input.path === "null" ? undefined : input.path
              const target = yield* access.resolve({ path: searchPath ?? ".", kind: "directory" })
              yield* ToolSearch.available(target.environment)
              yield* access.authorizeExternal([target], context)
              yield* permission.assert({
                action: name,
                resources: [input.pattern],
                save: ["*"],
                metadata: {
                  root: searchPath ?? ".",
                  path: searchPath,
                  hidden: input.hidden,
                  limit: input.limit,
                },
                ...Permission.invocation(context),
              })
              const type = yield* ToolSearch.pathType(target.environment.files, target.absolute, searchPath ?? ".")
              if (type !== "directory")
                return yield* Effect.fail(
                  new ToolFailure({ message: `Search path is not a directory: ${searchPath ?? "."}` }),
                )
              const root = target.absolute
              const budget = yield* ToolOutput.Budget
              const count = input.limit ?? FileSystem.DEFAULT_SEARCH_LIMIT
              const result = yield* ToolSearch.bounded(count, (limit) =>
                ripgrep.glob({
                  environment: target.environment,
                  cwd: root,
                  pattern: input.pattern,
                  hidden: input.hidden,
                  limit,
                }),
              )
              const entries = result.items.map((entry) => ({
                ...entry,
                path: path.resolve(root, entry.path),
              }))
              let bytes = 0
              const end = entries.findIndex((entry, index) => {
                bytes += Buffer.byteLength(entry.path) + 1
                return index >= budget.matches || bytes > budget.maxBytes
              })
              const shown = end < 0 ? entries : entries.slice(0, end)
              const preview = yield* ToolSearch.preview(output, {
                content: shown.length || !entries.length ? toModelContent(shown) : "",
                full: () => toModelContent(entries),
                shown: shown.length,
                total: entries.length,
                truncated: result.truncated,
              })
              return {
                output: entries.map((entry) =>
                  FileSystem.Entry.make({
                    ...entry,
                    path: RelativePath.make(path.relative(location.directory, entry.path)),
                  }),
                ),
                content: preview.content,
                metadata: { count: entries.length, ...preview.metadata },
              }
            }).pipe(
              Effect.mapError((error) =>
                error instanceof Ripgrep.InvalidGlobError
                  ? new ToolFailure({ message: `Invalid glob in pattern ${error.message}` })
                  : toolFailure(`Unable to find files matching ${input.pattern}`)(error),
              ),
            ),
        }),
      )
      .pipe(Effect.orDie)
  }),
}
