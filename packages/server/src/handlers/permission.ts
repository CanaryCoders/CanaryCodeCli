import { Agent } from "@canarycode/core/agent"
import { Environment } from "@canarycode/core/environment/index"
import { EnvironmentPath } from "@canarycode/core/environment/path"
import { FileAccess } from "@canarycode/core/file-access"
import { Instance } from "@canarycode/core/instance/service"
import { Location } from "@canarycode/core/location"
import { Permission } from "@canarycode/core/permission"
import { PermissionSaved } from "@canarycode/core/permission/saved"
import { Session } from "@canarycode/core/session"
import { SessionCwd } from "@canarycode/core/session/cwd"
import { Effect } from "effect"
import { HttpApiBuilder, HttpApiSchema } from "effect/http-api"
import { Api } from "../api"
import { ConflictError, PermissionNotFoundError, PermissionSavedNotFoundError } from "@canarycode/protocol/errors"
import { locationErrors, response, sessionInfo } from "../location"
import { missingSession } from "./session-error"

function missingRequest(id: Permission.ID) {
  return new PermissionNotFoundError({ requestID: id, message: `Permission request not found: ${id}` })
}

export const PermissionHandler = HttpApiBuilder.group(Api, "server.permission", (handlers) =>
  Effect.gen(function* () {
    const instances = yield* Instance.Service
    const sessions = yield* Session.Service
    const requireOwnedRequest = Effect.fnUntraced(function* (
      sessionID: Permission.Request["sessionID"],
      requestID: Permission.ID,
    ) {
      const permission = yield* Permission.Service
      const request = yield* permission.get(requestID)
      if (!request || request.sessionID !== sessionID) return yield* missingRequest(requestID)
      return { permission, request }
    })

    return handlers
      .handle(
        "permission.request.list",
        Effect.fn(function* () {
          const permission = yield* Permission.Service
          return yield* response(permission.list())
        }),
      )
      .handle(
        "session.permission.readable",
        Effect.fn(function* (ctx) {
          const sessionID = ctx.params.sessionID
          const session = yield* sessionInfo(sessions, sessionID)
          const agents = yield* Agent.Service
          const agent = yield* agents.resolve(session.agent)
          if (!agent) return { data: [] }
          const access = yield* FileAccess.Service
          const permission = yield* Permission.Service
          const input = { sessionID, agent: agent.id }
          const readable = Effect.fnUntraced(function* (path: string) {
            const target = yield* access.resolve({ path, kind: "file" }).pipe(Effect.orElseSucceed(() => undefined))
            if (!target) return false
            // Additional directories need both grants even when the file is inside the working directory.
            const rules = target.environment.path
            const directory = rules.join(rules.dirname(target.absolute), "*")
            const resource =
              target.externalDirectory?.resource ??
              (target.machine ? EnvironmentPath.format(target.machine, directory) : directory)
            if (!(yield* permission.allows({ ...input, action: "external_directory", resources: [resource] })))
              return false
            return yield* permission.allows({ ...input, action: "read", resources: [target.resource] })
          })
          const data = yield* Effect.filter(ctx.payload.paths, readable, { concurrency: 4 }).pipe(
            Effect.provideService(Environment.CurrentWorkingDirectory, yield* SessionCwd.current(sessionID)),
            Effect.catchTag("Session.NotFoundError", missingSession),
          )
          return { data }
        }),
      )
      .handle(
        "session.permission.create",
        Effect.fn(function* (ctx) {
          const permission = yield* Permission.Service
          return {
            data: yield* permission
              .ask({
                id: ctx.payload.id,
                sessionID: ctx.params.sessionID,
                action: ctx.payload.action,
                resources: ctx.payload.resources,
                save: ctx.payload.save,
                metadata: ctx.payload.metadata,
                source: ctx.payload.source,
                agent: ctx.payload.agent,
              })
              .pipe(Effect.catchTag("Session.NotFoundError", missingSession)),
          }
        }),
      )
      .handle(
        "session.permission.list",
        Effect.fn(function* (ctx) {
          const session = yield* sessionInfo(sessions, ctx.params.sessionID)
          const requests = yield* Permission.Service.use((permission) =>
            permission.forSession(ctx.params.sessionID),
          ).pipe(instances.provide(session), locationErrors)
          return { data: requests }
        }),
      )
      .handle(
        "session.permission.get",
        Effect.fn(function* (ctx) {
          const owned = yield* requireOwnedRequest(ctx.params.sessionID, ctx.params.requestID)
          return { data: owned.request }
        }),
      )
      .handle(
        "session.permission.reply",
        Effect.fn(function* (ctx) {
          const owned = yield* requireOwnedRequest(ctx.params.sessionID, ctx.params.requestID)
          yield* owned.permission
            .reply({ requestID: ctx.params.requestID, reply: ctx.payload.decision, message: ctx.payload.message })
            .pipe(Effect.catchTag("Permission.NotFoundError", () => missingRequest(ctx.params.requestID)))
          return HttpApiSchema.NoContent.make()
        }),
      )
      .handle(
        "permission.saved.list",
        Effect.fn(function* (ctx) {
          const location = yield* Location.Service
          const saved = yield* PermissionSaved.Service
          return {
            data: yield* saved.list({
              projectID: ctx.query.projectID ?? location.project.id,
            }),
          }
        }),
      )
      .handle(
        "permission.saved.update",
        Effect.fn(function* (ctx) {
          const saved = yield* PermissionSaved.Service
          return {
            data: yield* saved
              .update({ id: ctx.params.id, action: ctx.payload.action, resource: ctx.payload.resource })
              .pipe(
                Effect.catchTags({
                  "PermissionSaved.NotFoundError": (error) =>
                    new PermissionSavedNotFoundError({
                      id: error.id,
                      message: `Saved permission not found: ${error.id}`,
                    }),
                  "PermissionSaved.ConflictError": (error) =>
                    new ConflictError({
                      resource: error.id,
                      message: `A saved permission already allows ${error.action} for ${error.resource}`,
                    }),
                }),
              ),
          }
        }),
      )
      .handle(
        "permission.saved.remove",
        Effect.fn(function* (ctx) {
          const saved = yield* PermissionSaved.Service
          yield* saved.remove(ctx.params.id)
          return HttpApiSchema.NoContent.make()
        }),
      )
  }),
)
