import type { CanaryCode } from "./client.js"
import { CanaryCode as Client } from "./client.js"

export * from "./generated/index.js"
export { CanaryCode } from "./client.js"
/** Backwards-compatible SDK constructor and name. */
export { Client as OpenCode }
export const createCanaryCode = Client.make
export const createOpencode = Client.make
export { mediaHashFromUri, withMediaRefs, type MediaRequestOptions } from "./media.js"
export type {
  AgentApi,
  CommandApi,
  ConfigApi,
  EventApi,
  IntegrationApi,
  ModelApi,
  PluginApi,
  ProviderApi,
  ReferenceApi,
  RpcApi,
  RpcCallOptions,
  RpcClient,
  RpcEventPayload,
  WebSearchApi,
  SessionApi,
  SkillApi,
} from "./api.js"
export type { EventSubscribeOutput as OpenCodeEvent, EventSubscribeOutput as CanaryCodeEvent } from "./generated/types.js"
export type {
  MediaFileAttachment as PromptMediaFileAttachment,
  Attachment as PromptAttachment,
} from "@canarycode/schema/prompt"
export type OpenCodeClient = ReturnType<typeof CanaryCode.make>
export type CanaryCodeClient = OpenCodeClient
