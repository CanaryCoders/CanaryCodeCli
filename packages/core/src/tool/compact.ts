import type { ToolDefinition } from "@canarycode/ai/effect"
import type { Tool } from "@canarycode/schema/tool"
import { isRecord } from "@canarycode/util/record"
import { Effect, Schema } from "effect"
import type { SessionMessage } from "../session/message.js"
import { Token } from "../util/token.js"
import { definition } from "./runtime.js"

export interface Budget {
  readonly window: number
  readonly mcp: ReadonlyMap<string, "direct" | "proxy">
}

const descriptions = new Map([
  ["cd", "Change directory next step. Use machine:/path for a machine or null to reset."],
  [
    "read",
    "Read files, saved outputs, folders, images or PDFs. Lines start at 1. Resume at the returned offset and column.",
  ],
  ["edit", "Replace exact text without line numbers. Match once unless replaceAll. New text must differ."],
  [
    "patch",
    "Wrap edits in *** Begin Patch and *** End Patch. Use *** Add File: path (+ lines), *** Delete File: path, or *** Update File: path (optional *** Move to: path, then @@ hunks with space context, - removals and + additions).",
  ],
  ["write", "Create or overwrite a file. Creates parent directories."],
  ["glob", "Find paths by glob. Use ** for nested directories."],
  ["grep", "Search files by regex or literal. include is a file glob. Case sensitive by default."],
  [
    "shell",
    "Run in workdir. Timeout (ms) moves a foreground command to background or stops a background command. Wait for automatic completion updates.",
  ],
  ["webfetch", "Fetch a URL as text, markdown or HTML. Timeout in seconds."],
  ["websearch", "Search the web for current information."],
  ["question", "Ask the user a question with suggested answers."],
  ["skill", "Load a skill by name."],
  ["subagent", "Delegate a self-contained task to an agent."],
  ["todowrite", "Replace the task list with updated items and statuses."],
])

function lean(tool: ToolDefinition) {
  const description = descriptions.get(tool.name)
  const properties = tool.inputSchema.properties
  if (!description || !isRecord(properties)) return tool
  const fields = Object.entries(properties).map(([key, field]) => {
    if (!isRecord(field)) return [key, field]
    const { description, ...rest } = field
    return [key, rest]
  })
  const platform =
    tool.name === "shell" && tool.description.match(/Commands run on [^\n]+? using [^\n]+?\.(?= |$)/)?.[0]
  return {
    ...tool,
    description: platform ? platform + " " + description : description,
    inputSchema: { ...tool.inputSchema, properties: Object.fromEntries(fields) },
  }
}

const namespaces = new Set(["automation", "machine", "canarycode"])
const SearchInput = Schema.Struct({ query: Schema.String })

export function compactTools(tools: readonly ToolDefinition[], budget: Budget, names: ReadonlyMap<string, Tool.Info>) {
  if (!Token.smallWindow(budget.window)) return { direct: tools }
  const mcp = tools.filter((tool) => budget.mcp.get(tool.name) === "direct")
  const limit = schemaBudget(budget.window)
  const defer = limit > 0 && mcp.reduce((sum, tool) => sum + cost(tool), 0) > limit
  const direct: ToolDefinition[] = []
  const pending = new Map<string, ToolDefinition>()
  for (const tool of tools) {
    const source = budget.mcp.get(tool.name)
    const namespace = names.get(tool.name)?.options?.namespace?.split(".", 1)[0]
    if (source === "direct" ? defer : !source && namespace && namespaces.has(namespace)) pending.set(tool.name, tool)
    else direct.push(source ? tool : lean(tool))
  }
  if (!pending.size) return { direct }
  const lines = Array.from(pending.values(), (tool) => {
    const first = tool.description.trim().split(/\.\s|[\r\n]/, 1)[0]
    const brief = first.length <= 60 ? first : first.slice(0, 60).replace(/\s+\S*$/, "")
    return [tool.name, brief].join(" ").trim()
  })
  let name = "load_tool"
  while (names.has(name)) name = "_" + name
  const search: Tool.Info<typeof SearchInput, typeof Schema.Unknown> = {
    name,
    description: [
      "Search by keyword or exact name. Load a matching tool with its schema before calling it.",
      ...lines,
    ].join("\n"),
    input: SearchInput,
    output: Schema.Unknown,
    execute: ({ query }) => {
      const term = query.trim().toLowerCase()
      const matches = Array.from(pending.values()).filter((tool) =>
        (tool.name + " " + tool.description).toLowerCase().includes(term),
      )
      const tool = pending.get(query.trim()) ?? (matches.length === 1 ? matches[0] : undefined)
      if (!tool) {
        const content = matches.length
          ? "Specify one exact name: " + matches.map((item) => item.name).join(", ")
          : "No matching tool. Try another keyword."
        return Effect.succeed({ output: null, content })
      }
      // The next request carries the full schema as a callable definition. Avoid a second copy in history.
      return Effect.succeed({
        output: tool.inputSchema,
        content: "Loaded " + tool.name,
        metadata: { loadedTool: tool.name },
      })
    },
  }
  direct.push(definition(search))
  return { direct, search, pending }
}

const schemaBudget = (window: number) => Math.floor(window * 0.05)

function cost(tool: ToolDefinition) {
  return Token.estimate(
    JSON.stringify({
      type: tool.type,
      name: tool.name,
      description: tool.description,
      inputSchema: tool.inputSchema,
    }),
  )
}

export function loadedTools(
  pending: ReadonlyMap<string, ToolDefinition>,
  messages: readonly SessionMessage.Info[],
  window: number,
) {
  const active = new Map<string, ToolDefinition>()
  let remaining = schemaBudget(window)
  history: for (const message of messages.toReversed()) {
    if (message.type !== "assistant") continue
    for (const part of message.content.toReversed()) {
      if (part.type !== "tool" || part.state.status !== "completed") continue
      const loaded = part.state.metadata?.loadedTool
      const name = typeof loaded === "string" ? loaded : part.name
      const tool = pending.get(name)
      if (!tool || active.has(name)) continue
      remaining -= cost(tool)
      if (remaining < 0 && active.size) break history
      active.set(name, tool)
    }
  }
  // Reusing a loaded tool must not reorder the cacheable prefix.
  return Array.from(active.keys())
    .sort()
    .map((name) => active.get(name)!)
}
