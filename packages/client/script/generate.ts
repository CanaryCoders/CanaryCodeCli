import { NodeFileSystem } from "@effect/platform-node"
import { compile, emitEffectImported, emitEffectShape, emitPromise, write } from "@canarycode/httpapi-codegen"
import {
  ClientApi,
  clientNamespace,
  deprecatedClientPaths,
  effectOmitEndpoints,
  groupNames,
  promiseOmitEndpoints,
} from "@canarycode/protocol/client"
import { Agent } from "@canarycode/schema/agent"
import { Artifact } from "@canarycode/schema/artifact"
import { Automation } from "@canarycode/schema/automation"
import { Command } from "@canarycode/schema/command"
import { Config } from "@canarycode/schema/config"
import { Credential } from "@canarycode/schema/credential"
import { Event } from "@canarycode/schema/event"
import { EventLog } from "@canarycode/schema/event-log"
import { FileDiff } from "@canarycode/schema/file-diff"
import { FileSystem } from "@canarycode/schema/filesystem"
import { Form } from "@canarycode/schema/form"
import { Generate } from "@canarycode/schema/generate"
import { Instruction } from "@canarycode/schema/instruction"
import { InstructionEntry } from "@canarycode/schema/instruction-entry"
import { Integration } from "@canarycode/schema/integration"
import { Job } from "@canarycode/schema/job"
import { Location } from "@canarycode/schema/location"
import { Mcp } from "@canarycode/schema/mcp"
import { Model } from "@canarycode/schema/model"
import { Money } from "@canarycode/schema/money"
import { Permission } from "@canarycode/schema/permission"
import { PermissionSaved } from "@canarycode/schema/permission-saved"
import { Plugin } from "@canarycode/schema/plugin"
import { Project } from "@canarycode/schema/project"
import { Worktree } from "@canarycode/schema/worktree"
import { AgentAttachment, FileAttachment, Prompt, PromptMention } from "@canarycode/schema/prompt"
import { PromptInput } from "@canarycode/schema/prompt-input"
import { Provider } from "@canarycode/schema/provider"
import { Pty } from "@canarycode/schema/pty"
import { Push } from "@canarycode/schema/push"
import { PtyTicket } from "@canarycode/schema/pty-ticket"
import { Question } from "@canarycode/schema/question"
import { Reference } from "@canarycode/schema/reference"
import { AbsolutePath, RelativePath } from "@canarycode/schema/schema"
import { Session } from "@canarycode/schema/session"
import { SessionMessage } from "@canarycode/schema/session-message"
import { SessionInbox } from "@canarycode/schema/session-inbox"
import { Shell } from "@canarycode/schema/shell"
import { Skill } from "@canarycode/schema/skill"
import { Snapshot } from "@canarycode/schema/snapshot"
import { UsageLimits } from "@canarycode/schema/usage-limits"
import { Vcs } from "@canarycode/schema/vcs"
import { WebSearch } from "@canarycode/schema/websearch"
import { Workspace } from "@canarycode/schema/workspace"
import { Effect, Schema } from "effect"
import { fileURLToPath } from "url"

const promiseContract = compile(ClientApi, {
  groupNames,
  omitEndpoints: promiseOmitEndpoints,
  namespace: clientNamespace,
  aliases: deprecatedClientPaths,
})
const effectContract = compile(ClientApi, {
  groupNames,
  omitEndpoints: effectOmitEndpoints,
  namespace: clientNamespace,
  aliases: deprecatedClientPaths,
})
const effectTypeReferences = [
  ...namespaceTypes("Agent", "@canarycode/schema/agent", Agent),
  ...namespaceTypes("Artifact", "@canarycode/schema/artifact", Artifact),
  ...namespaceTypes("Automation", "@canarycode/schema/automation", Automation),
  ...namespaceTypes("Command", "@canarycode/schema/command", Command),
  ...namespaceTypes("Config", "@canarycode/schema/config", Config),
  ...namespaceTypes("Credential", "@canarycode/schema/credential", Credential),
  ...namespaceTypes("Event", "@canarycode/schema/event", Event),
  ...namespaceTypes("EventLog", "@canarycode/schema/event-log", EventLog),
  ...namespaceTypes("FileDiff", "@canarycode/schema/file-diff", FileDiff),
  ...namespaceTypes("FileSystem", "@canarycode/schema/filesystem", FileSystem),
  ...namespaceTypes("Form", "@canarycode/schema/form", Form),
  ...namespaceTypes("Generate", "@canarycode/schema/generate", Generate),
  ...namespaceTypes("Instruction", "@canarycode/schema/instruction", Instruction),
  ...namespaceTypes("InstructionEntry", "@canarycode/schema/instruction-entry", InstructionEntry),
  ...namespaceTypes("Integration", "@canarycode/schema/integration", Integration),
  ...namespaceTypes("Job", "@canarycode/schema/job", Job),
  typeReference("Location.PublicRef", "@canarycode/schema/location", Location.PublicRef),
  typeReference("Location.PublicInfo", "@canarycode/schema/location", Location.PublicInfo),
  ...namespaceTypes("Mcp", "@canarycode/schema/mcp", Mcp),
  ...namespaceTypes("Model", "@canarycode/schema/model", Model),
  ...namespaceTypes("Money", "@canarycode/schema/money", Money),
  ...namespaceTypes("Permission", "@canarycode/schema/permission", Permission),
  ...namespaceTypes("PermissionSaved", "@canarycode/schema/permission-saved", PermissionSaved),
  ...namespaceTypes("Plugin", "@canarycode/schema/plugin", Plugin),
  ...namespaceTypes("Project", "@canarycode/schema/project", Project),
  ...namespaceTypes("Worktree", "@canarycode/schema/worktree", Worktree),
  ...namespaceTypes("PromptInput", "@canarycode/schema/prompt-input", PromptInput),
  ...namespaceTypes("Provider", "@canarycode/schema/provider", Provider),
  ...namespaceTypes("Pty", "@canarycode/schema/pty", Pty),
  ...namespaceTypes("Push", "@canarycode/schema/push", Push),
  ...namespaceTypes("PtyTicket", "@canarycode/schema/pty-ticket", PtyTicket),
  ...namespaceTypes("Question", "@canarycode/schema/question", Question),
  ...namespaceTypes("Reference", "@canarycode/schema/reference", Reference),
  ...namespaceTypes("Session", "@canarycode/schema/session", Session),
  ...namespaceTypes("SessionMessage", "@canarycode/schema/session-message", SessionMessage),
  ...namespaceTypes("SessionInbox", "@canarycode/schema/session-inbox", SessionInbox),
  ...namespaceTypes("Shell", "@canarycode/schema/shell", Shell),
  ...namespaceTypes("Skill", "@canarycode/schema/skill", Skill),
  ...namespaceTypes("Snapshot", "@canarycode/schema/snapshot", Snapshot),
  ...namespaceTypes("UsageLimits", "@canarycode/schema/usage-limits", UsageLimits),
  ...namespaceTypes("Vcs", "@canarycode/schema/vcs", Vcs),
  ...namespaceTypes("WebSearch", "@canarycode/schema/websearch", WebSearch),
  ...namespaceTypes("Workspace", "@canarycode/schema/workspace", Workspace),
  typeReference("Prompt", "@canarycode/schema/prompt", Prompt),
  typeReference("PromptMention", "@canarycode/schema/prompt", PromptMention),
  typeReference("FileAttachment", "@canarycode/schema/prompt", FileAttachment),
  typeReference("AgentAttachment", "@canarycode/schema/prompt", AgentAttachment),
  typeReference("AbsolutePath", "@canarycode/schema/schema", AbsolutePath),
  typeReference("RelativePath", "@canarycode/schema/schema", RelativePath),
]

await Effect.runPromise(
  Effect.all(
    [
      write(
        emitPromise(promiseContract, {
          mutableOutputs: true,
        }),
        fileURLToPath(new URL("../src/promise/generated", import.meta.url)),
      ),
      write(
        emitEffectImported(effectContract, {
          module: "../../contract",
          api: "ClientApi",
          shapeModule: "../api/api.js",
        }),
        fileURLToPath(new URL("../src/effect/generated", import.meta.url)),
      ),
      write(
        emitEffectShape(effectContract, {
          typeReferences: effectTypeReferences,
          outputTypes: {
            "event.subscribe": {
              name: "OpenCodeEvent",
              import: 'import type { OpenCodeEvent } from "@canarycode/protocol/groups/event"',
            },
          },
        }),
        fileURLToPath(new URL("../src/effect/api", import.meta.url)),
      ),
    ],
    { concurrency: 3, discard: true },
  ).pipe(Effect.provide(NodeFileSystem.layer)),
)

function namespaceTypes(namespace: string, module: string, values: object) {
  return Object.entries(values).flatMap(([name, schema]) =>
    Schema.isSchema(schema) ? [typeReference(`${namespace}.${name}`, module, schema)] : [],
  )
}

function typeReference(name: string, module: string, schema: Schema.Top) {
  return {
    schema,
    name,
    import: `import type { ${name.split(".")[0]} } from ${JSON.stringify(module)}`,
  }
}
