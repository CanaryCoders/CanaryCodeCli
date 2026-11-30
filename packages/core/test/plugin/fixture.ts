import { Agent } from "@canarycode/core/agent"
import { App } from "@canarycode/core/app"
import { Artifact } from "@canarycode/core/artifact"
import { BlobStore } from "@canarycode/core/blob-store"
import { AISDK } from "@canarycode/core/aisdk"
import { Automation } from "@canarycode/core/automation"
import { Command } from "@canarycode/core/command"
import { Config } from "@canarycode/core/config"
import { Credential } from "@canarycode/core/credential"
import { Database } from "@canarycode/core/database/database"
import { Environment } from "@canarycode/core/environment/index"
import { FileAccess } from "@canarycode/core/file-access"
import { Flag } from "@canarycode/core/flag"
import { LayerNodePlatform } from "@canarycode/util/effect/app-node-platform"
import { AppProcess } from "@canarycode/util/process"
import { LayerNode } from "@canarycode/util/effect/layer-node"
import { Bus } from "@canarycode/core/bus"
import { FileSystem } from "@canarycode/core/filesystem"
import { FSUtil } from "@canarycode/util/fs-util"
import { Global } from "@canarycode/util/global"
import { Form } from "@canarycode/core/form"
import { Generate } from "@canarycode/core/generate"
import { InstructionDiscovery } from "@canarycode/core/instruction-discovery"
import { Integration } from "@canarycode/core/integration"
import { Job } from "@canarycode/core/job"
import { KV } from "@canarycode/core/kv"
import { Location } from "@canarycode/core/location"
import { Mcp } from "@canarycode/core/mcp/index"
import { Model } from "@canarycode/core/model"
import { ModelsDev } from "@canarycode/core/models-dev"
import { Npm } from "@canarycode/util/npm"
import { Plugin } from "@canarycode/core/plugin"
import { PluginHooks } from "@canarycode/core/plugin/hooks"
import { Provider } from "@canarycode/core/provider"
import { Session } from "@canarycode/core/session"
import { SessionInbox } from "@canarycode/core/session/inbox"
import { SharedCache } from "@canarycode/core/shared-cache"
import { InstructionEntry } from "@canarycode/core/session/instruction-entry"
import { PersistentPty } from "@canarycode/core/persistent-pty"
import { LocationServiceMap } from "@canarycode/core/location-service-map"
import { AppNodeBuilder } from "@canarycode/core/effect/app-node-builder"
import { Permission } from "@canarycode/core/permission"
import { Reference } from "@canarycode/core/reference"
import { Rpc } from "@canarycode/core/rpc"
import { Skill } from "@canarycode/core/skill"
import { SkillDiscovery } from "@canarycode/core/skill/discovery"
import { Watcher } from "@canarycode/core/filesystem/watcher"
import { Tool } from "@canarycode/core/tool"
import { Vcs } from "@canarycode/core/vcs"
import { VideoGeneration } from "@canarycode/core/video-generation"
import { WebSearch } from "@canarycode/core/websearch"
import { Worktree } from "@canarycode/core/worktree"
import { WorktreeStrategies } from "@canarycode/core/worktree/strategies"
import { Effect, Layer } from "effect"
import { tempLocationLayer } from "../fixture/location"
import { emptyMcpLayer } from "../fixture/mcp"
import { offlineModels } from "../fixture/models"

const npmLayer = Layer.succeed(
  Npm.Service,
  Npm.Service.of({
    add: (name) => Effect.succeed({ directory: "", name }),
    resolve: (name) => Effect.succeed({ directory: "", name }),
    check: () => Effect.succeed(false),
    update: (name) => Effect.succeed({ directory: "", name }),
    follows: () => Effect.succeed(false),
    reject: () => Effect.succeed(false),
    which: () => Effect.undefined,
  }),
)

const generateLayer = Layer.succeed(
  Generate.Service,
  Generate.Service.of({
    text: () => Effect.succeed(""),
    image: () => Effect.die("unused"),
    decisions: () => Effect.die("unused"),
    video: {
      start: () => Effect.die("unused"),
      status: () => Effect.die("unused"),
      result: () => Effect.die("unused"),
      cancel: () => Effect.die("unused"),
    },
  }),
)

const configLayer = Config.testLayer()

const permissionLayer = Layer.succeed(
  Permission.Service,
  Permission.Service.of({
    close: Effect.void,
    ask: (input) => Effect.succeed({ id: input.id ?? Permission.ID.create(), effect: "ask" }),
    assert: () => Effect.void,
    assertNotDenied: () => Effect.void,
    allows: () => Effect.succeed(false),
    reply: () => Effect.void,
    get: () => Effect.succeed(undefined),
    forSession: () => Effect.succeed([]),
    list: () => Effect.succeed([]),
    nested: () => Effect.void,
  }),
)

export const makePluginTestLayer = (
  permission = permissionLayer,
  generate = generateLayer,
  replacements: LayerNode.Replacements = [],
) =>
  AppNodeBuilder.build(
    LayerNode.group([
      App.node,
      AppProcess.node,
      FileSystem.node,
      FSUtil.node,
      Location.node,
      Npm.node,
      Credential.node,
      Config.node,
      Flag.node,
      Database.node,
      Environment.node,
      FileAccess.node,
      Global.node,
      Bus.node,
      Form.node,
      Generate.node,
      LayerNodePlatform.httpClient,
      Plugin.node,
      Agent.node,
      Artifact.node,
      AISDK.node,
      Automation.node,
      BlobStore.node,
      Provider.node,
      Model.node,
      ModelsDev.node,
      Command.node,
      InstructionDiscovery.node,
      Integration.node,
      Job.node,
      KV.node,
      Mcp.node,
      SessionInbox.node,
      Session.node,
      SharedCache.node,
      InstructionEntry.node,
      PersistentPty.node,
      LocationServiceMap.node,
      Permission.node,
      PluginHooks.node,
      Reference.node,
      Rpc.node,
      Skill.node,
      SkillDiscovery.node,
      Tool.node,
      Vcs.node,
      VideoGeneration.node,
      Watcher.node,
      WebSearch.node,
      Worktree.node,
      WorktreeStrategies.node,
    ]),
    [
      Location.node.replace(tempLocationLayer),
      Npm.node.replace(npmLayer),
      Config.node.replace(configLayer),
      Mcp.node.replace(emptyMcpLayer),
      Generate.node.replace(generate),
      Permission.node.replace(permission),
      offlineModels,
      ...replacements,
    ],
  ).pipe(Layer.provideMerge(configLayer))

export const PluginTestLayer = makePluginTestLayer()
