export * as ToolSearch from "./search.js"

import { ToolFailure } from "@canarycode/ai/effect"
import { Effect } from "effect"
import { Environment } from "../environment/index.js"
import type { ToolOutput } from "../tool-output.js"
import { FileSystem } from "../filesystem.js"

/** Refuses a search where none can run yet: it needs a ripgrep binary the environment's spawner can start. */
export const available = (environment: Environment.Interface) =>
  environment.rg
    ? Effect.void
    : Effect.fail(new ToolFailure({ message: `Search is not available on ${environment.id} yet.` }))

export const pathType = (files: Environment.Files, absolute: string, display: string) =>
  Environment.typeFollowing(files, absolute).pipe(
    Effect.catchTag("Environment.NotFound", () =>
      Effect.fail(new ToolFailure({ message: `Search path does not exist: ${display}` })),
    ),
  )

// Fetches one result past the limit so truncation can be reported without a second search.
export const bounded = <A, E, R>(limit: number, search: (limit: number) => Effect.Effect<readonly A[], E, R>) =>
  search(limit + 1).pipe(
    Effect.timeoutOrElse({
      duration: FileSystem.DEFAULT_SEARCH_TIMEOUT_MS,
      orElse: () =>
        Effect.fail(
          new ToolFailure({
            message: `Search timed out after ${FileSystem.DEFAULT_SEARCH_TIMEOUT_MS / 1_000} seconds. Consider using a more specific path or pattern.`,
          }),
        ),
    }),
    Effect.map((items) => ({ items: items.slice(0, limit), truncated: items.length > limit })),
  )

// The search limit controls what ripgrep returns. The model window only limits the inline preview.
export const preview = Effect.fnUntraced(function* (
  output: ToolOutput.Interface,
  result: {
    content: string
    full: () => string
    shown: number
    total: number
    truncated: boolean
  },
) {
  const clipped = result.shown < result.total
  const outputPath = clipped
    ? yield* output.save(new TextEncoder().encode(result.full()), ".txt").pipe(
        Effect.tapError((cause) => Effect.logWarning("failed to save search results", { cause })),
        Effect.orElseSucceed(() => undefined),
      )
    : undefined
  const note = []
  if (clipped) {
    const more = outputPath ? "Read the full list at " + outputPath : "Full list could not be saved. Narrow the search."
    note.push(`Showing ${result.shown} of ${result.total} results. ${more}`)
  }
  if (result.truncated) note.push(`More than ${result.total} matches. Increase limit or narrow the search.`)
  return {
    content: note.length ? result.content + "\n\n[" + note.join("\n") + "]" : result.content,
    metadata: { shown: result.shown, truncated: note.length > 0, ...(outputPath && { outputPath }) },
  }
})
