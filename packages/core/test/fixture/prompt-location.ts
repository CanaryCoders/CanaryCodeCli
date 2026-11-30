import type { FileSystem } from "@canarycode/core/filesystem"
import { Bus } from "@canarycode/core/bus"
import { Image } from "@canarycode/core/image"
import { LocationServiceMap } from "@canarycode/core/location-service-map"
import { makeLocationServiceMap } from "./location-service-map"
import type { LocationServices } from "@canarycode/core/location-services"
import { Plugin } from "@canarycode/core/plugin"
import { PluginHooks } from "@canarycode/core/plugin/hooks"
import { Skill } from "@canarycode/core/skill"
import type { Location } from "@canarycode/schema/location"
import { makeGlobalNode } from "@canarycode/util/effect/app-node"
import { LayerNode } from "@canarycode/util/effect/layer-node"
import { Effect, Layer } from "effect"

// Plain-prompt unit fixtures use virtual directories.
export const promptLocationNode = makeGlobalNode({
  service: LocationServiceMap.Service,
  layer: Layer.effect(
    LocationServiceMap.Service,
    Effect.gen(function* () {
      const bus = yield* Bus.Service
      return yield* makeLocationServiceMap(
        (_ref: Location.Ref) =>
          LayerNode.compile(LayerNode.group([PluginHooks.node, Image.node, Skill.node, Plugin.node]), {
            replacements: [
              Bus.node.replace(Layer.succeed(Bus.Service, bus)),
              Plugin.node.replace(Layer.mock(Plugin.Service, { awaitActivation: Effect.void })),
            ],
          }) as unknown as Layer.Layer<LocationServices, FileSystem.DirectoryNotFoundError>,
      )
    }),
  ),
  deps: [Bus.node],
})
