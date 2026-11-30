export * as CanaryCodeWorkerd from "./workerd"

import { Effect, Layer } from "effect"
import type { Config, Scope } from "effect"
import { EffectSdk } from "../internal/effect"
import { WorkerdProfile } from "../internal/workerd"
import { CanaryCode } from "./canarycode"

export type Configuration = WorkerdProfile.Configuration
export type ImageLimits = WorkerdProfile.ImageLimits
export type ImageResizerInput = WorkerdProfile.ImageResizerInput
export type ImageResizerOutput = WorkerdProfile.ImageResizerOutput
export type ImageResizer = WorkerdProfile.ImageResizer

export interface CreateOptions<R = never> extends WorkerdProfile.Options {
  readonly log?: CanaryCode.CreateOptions["log"]
  readonly plugins?: CanaryCode.CreateOptions["plugins"]
  readonly workspaceProviders?: CanaryCode.CreateOptions["workspaceProviders"]
  readonly instances?: CanaryCode.CreateOptions<R>["instances"]
}

/**
 * The Durable Object's WebSocket Hibernation methods, for an object created with `state`: plain functions, not
 * effects, because the object's methods call them directly, in order and without awaiting anything first.
 *
 * With `state`, create at most one live instance per `ctx`, for example once inside `ctx.blockConcurrencyWhile` in the
 * Durable Object's constructor: a second leaves the machine links the first holds alone.
 */
export type Hibernation = WorkerdProfile.Hibernation

export type Interface = CanaryCode.Interface &
  Hibernation & {
    /**
     * Serves a request from outside the Durable Object, as `ServerWorkerd.create`'s handler does: `/api/*` and the
     * `/api/event` stream behind `password` and the cross-site and CORS checks, and machine-link WebSocket upgrades.
     * A Promise, because the Durable Object's `fetch()` method returns one.
     */
    readonly fetch: (request: Request) => Promise<Response>
    /** Suspends any workspaces past their idle threshold; run from the Durable Object's `alarm()` method. */
    readonly alarm: Effect.Effect<void>
  }

export const create = <R = never>(
  options: CreateOptions<R>,
): Effect.Effect<Interface, Config.ConfigError | Error, Scope.Scope | R> =>
  Effect.suspend(() => {
    const profile = WorkerdProfile.make(options)
    return EffectSdk.createWithHost(
      {
        log: options.log,
        plugins: options.plugins,
        workspaceProviders: options.workspaceProviders,
        instances: options.instances,
      },
      { profile },
    ).pipe(
      Effect.map((created) => ({
        ...created.sdk,
        ...profile.hibernation,
        fetch: created.host.handler,
        alarm: Effect.asVoid(created.sdk.workspace.suspendIdle()),
      })),
    )
  })

export const layer = <R = never>(
  options: CreateOptions<R>,
): Layer.Layer<CanaryCode.Service, Config.ConfigError | Error, Exclude<R, Scope.Scope>> =>
  Layer.effect(CanaryCode.Service, create(options))

export type Requirements = Scope.Scope
