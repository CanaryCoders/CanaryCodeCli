export * as CodeModeApi from "./api.js"

import { makeGlobalNode } from "@canarycode/util/effect/app-node"
import { Context, Effect, Layer } from "effect"

export interface Interface {
  readonly fetch: (request: Request) => Effect.Effect<Response, Error>
}

/** Sends a Code Mode `canarycode://` request to this process's CanaryCode API. The server provides the real one. */
export class Service extends Context.Service<Service, Interface>()("@canarycode/CodeModeApi") {}

const failing = (message: string): Interface => ({ fetch: () => Effect.fail(new Error(message)) })

export const unavailable = failing("canarycode:// URLs are unavailable in this environment.")

export const disabled = failing(
  'canarycode:// URLs are off. In a local or dev build, enable them with CANARYCODE_FLAGS=canarycode_api or "experimental": { "canarycode_api": true }.',
)

export const node = makeGlobalNode({
  service: Service,
  layer: Layer.succeed(Service, unavailable),
  deps: [],
})

/**
 * The API path and query an `canarycode:///api/...` URL names, with `/api/session/current` naming the calling session.
 * Only that form is accepted: no host (which keeps `canarycode://<host>/` free for reaching another server later) and
 * nothing outside `/api/`.
 */
export function path(raw: string, sessionID: string) {
  const parsed = URL.parse(raw)
  if (!parsed || !raw.startsWith("canarycode:///") || !parsed.pathname.startsWith("/api/"))
    return Effect.fail(
      new TypeError(`Invalid canarycode URI "${raw}": use canarycode:///api/..., for example "canarycode:///api/session".`),
    )
  const pathname = parsed.pathname.replace(/^\/api\/session\/current(?=\/|$)/, `/api/session/${sessionID}`)
  return Effect.succeed(`${pathname}${parsed.search}`)
}
