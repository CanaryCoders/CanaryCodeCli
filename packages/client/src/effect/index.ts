// TODO: Keep additional network capabilities inside Schema and Protocol as the client grows; /effect must never import
// Core or Server. Preserve these datatype exports so internal model reorganizations do not require caller migrations.
import type { Effect } from "effect"
import type { CanaryCode } from "./client.js"
import { CanaryCode as Client } from "./client.js"

export * from "./generated/index"
export { CanaryCode } from "./client.js"
export { Client as OpenCode }
export type {
  AgentApi,
  AppApi,
  CommandApi,
  ConfigApi,
  EventApi,
  IntegrationApi,
  ModelApi,
  PluginApi,
  ProviderApi,
  ReferenceApi,
  RpcApi,
  RpcClient,
  WebSearchApi,
  SessionApi,
  SkillApi,
} from "./api.js"
export { Agent } from "@canarycode/schema/agent"
export { Command } from "@canarycode/schema/command"
export { Config } from "@canarycode/schema/config"
export { Credential } from "@canarycode/schema/credential"
export { Event } from "@canarycode/schema/event"
export { EventLog } from "@canarycode/schema/event-log"
export { FileSystem } from "@canarycode/schema/filesystem"
export { Form } from "@canarycode/schema/form"
export { Integration } from "@canarycode/schema/integration"
export { Location } from "@canarycode/schema/location"
export { Model } from "@canarycode/schema/model"
export { Permission } from "@canarycode/schema/permission"
export { PermissionSaved } from "@canarycode/schema/permission-saved"
export { Project } from "@canarycode/schema/project"
export { Worktree } from "@canarycode/schema/worktree"
export { Vcs } from "@canarycode/schema/vcs"
export { Provider } from "@canarycode/schema/provider"
export { Pty } from "@canarycode/schema/pty"
export { Question } from "@canarycode/schema/question"
export { Reference } from "@canarycode/schema/reference"
export { WebSearch } from "@canarycode/schema/websearch"
export { AbsolutePath, RelativePath } from "@canarycode/schema/schema"
export { Session } from "@canarycode/schema/session"
export { SessionInbox } from "@canarycode/schema/session-inbox"
export { SessionMessage } from "@canarycode/schema/session-message"
export { Skill } from "@canarycode/schema/skill"
export { Prompt } from "@canarycode/schema/prompt"
export { PromptInput } from "@canarycode/schema/prompt-input"
export type { OpenCodeEvent, OpenCodeEvent as CanaryCodeEvent } from "@canarycode/protocol/groups/event"
export type OpenCodeClient = Effect.Success<ReturnType<typeof CanaryCode.make>>
export type CanaryCodeClient = OpenCodeClient
