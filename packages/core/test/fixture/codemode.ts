import { CodeModeTool } from "@canarycode/core/codemode/tool"
import { AppNodeBuilder } from "@canarycode/core/effect/app-node-builder"
import { Environments } from "@canarycode/core/environment/environments"
import { Environment } from "@canarycode/core/environment/index"
import { FileAccess } from "@canarycode/core/file-access"
import { FileMutation } from "@canarycode/core/file-mutation"
import { FileWrite } from "@canarycode/core/file-write"
import { Flag } from "@canarycode/core/flag"
import { Formatter } from "@canarycode/core/formatter"
import { Location } from "@canarycode/core/location"
import { Machines } from "@canarycode/core/machine/machines"
import { Permission } from "@canarycode/core/permission"
import { AbsolutePath } from "@canarycode/core/schema"
import { LayerNode } from "@canarycode/util/effect/layer-node"
import { Effect, Layer } from "effect"
import { permissionLayer } from "../lib/permission"
import { type EnvironmentFilesTransform, hostEnvironmentLayer, transformEnvironmentFiles } from "./environment"
import { location } from "./location"

export interface CodeModeServiceOptions {
  readonly environment?: Layer.Layer<Environment.Service>
  readonly machines?: ReadonlyArray<Environment.Interface>
  readonly flags?: boolean
}

/** What a session at `directory` gives Code Mode with `full_codemode`: its Location and file services on the host. */
export const codeModeServices = (
  directory: string,
  permission: Partial<Permission.Interface> = { assert: () => Effect.void },
  formatter: Formatter.Interface["file"] = () => Effect.succeed(false),
  files?: EnvironmentFilesTransform,
  options?: CodeModeServiceOptions,
) => {
  const peers = options?.machines ?? []
  const peer = (id: Environment.ID) => peers.find((item) => item.id === id)
  const find = (id: Environment.ID) => {
    const found = peer(id)
    return found ? Effect.succeed(found) : Effect.fail(new Machines.NotFound({ machine: id }))
  }
  const enabled = options?.flags ?? peers.length > 0
  return Effect.runSync(
    CodeModeTool.services.pipe(
      Effect.provide(
        AppNodeBuilder.build(
          LayerNode.group([Environment.node, FileAccess.node, FileMutation.node, FileWrite.node, Location.node]),
          [
            Environment.node.replace(
              options?.environment ?? (files ? transformEnvironmentFiles(files) : hostEnvironmentLayer),
            ),
            Location.node.replace(
              Layer.succeed(
                Location.Service,
                Location.Service.of(location({ directory: AbsolutePath.make(directory) })),
              ),
            ),
            Formatter.node.replace(Layer.mock(Formatter.Service, { file: formatter })),
            Flag.node.replace(
              Layer.mock(Flag.Service, {
                enabled: () => Effect.succeed(enabled),
                current: () => Flag.resolve({ entries: [], channel: "release" }),
              }),
            ),
            Environments.node.replace(
              Layer.mock(Environments.Service, {
                get: (id) => {
                  const found = peer(id)
                  return Effect.succeed(found ?? Environment.unavailable(id, new Machines.NotFound({ machine: id })))
                },
                lookup: find,
                has: (id) => Effect.succeed(id === Environment.localID || peer(id) !== undefined),
                availability: (id) => {
                  const found = peer(id)
                  return Effect.succeed(
                    found && !found.available
                      ? { _tag: "Unavailable" as const, error: new Error(`Machine "${id}" is offline`) }
                      : { _tag: "Ready" as const },
                  )
                },
              }),
            ),
            Permission.node.replace(permissionLayer(permission)),
          ],
        ),
      ),
    ),
  )
}
