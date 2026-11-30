import { expect, test } from "bun:test"
import { makeMemoryDriver } from "@canarycode/core/environment/index"
import { WorkspaceDriver } from "@canarycode/core/workspace/driver"
import { Effect } from "effect"
import { makeDurableObjectStorage } from "../../core/test/fixture/durable-object-storage"
import { CanaryCodeWorkerd } from "../src/workerd"
import { CanaryCodeWorkerd as CanaryCodeWorkerdEffect } from "../src/effect/workerd"

const authorization = { authorization: `Basic ${btoa("canarycode:secret")}` }
const info = (headers?: Record<string, string>) => new Request("http://canarycode.local/api/info", { headers })
const crossSite = (origin: string) => ({ "sec-fetch-site": "cross-site", "sec-fetch-mode": "cors", origin })
const link = (headers?: Record<string, string>) =>
  new Request("http://canarycode.local/api/experimental/machine/link", { headers: { upgrade: "websocket", ...headers } })

/**
 * Bun has no `WebSocketPair`; this stands in for workerd's while `f` runs, so an upgrade reaches `WorkerdMachineLink`.
 * `accepted` counts the sockets it accepted.
 */
async function withWebSocketPair<A>(f: () => Promise<A>) {
  const accepted: string[] = []
  const socket = {
    readyState: 1,
    binaryType: "blob",
    accept: () => void accepted.push("accept"),
    send: () => {},
    close: () => {},
    addEventListener: () => {},
    serializeAttachment: () => {},
    deserializeAttachment: () => null,
  }
  try {
    Object.assign(globalThis, {
      WebSocketPair: class {
        readonly 0 = socket
        readonly 1 = socket
      },
    })
    return { result: await f(), accepted }
  } finally {
    // SAFETY: only this helper adds the key, and Bun's global types do not declare it.
    delete (globalThis as { WebSocketPair?: unknown }).WebSocketPair
  }
}

function recordingDriver() {
  const memory = makeMemoryDriver()
  const calls: string[] = []
  const driver = WorkspaceDriver.make({
    create: (input) => Effect.sync(() => (calls.push(`create ${input.workspaceID}`), { binding: { ok: true } })),
    connect: () => Effect.succeed(memory),
    suspendForIdle: (input) => Effect.sync(() => void calls.push(`suspend ${input.workspaceID}`)),
    destroy: (input) => Effect.sync(() => void calls.push(`destroy ${input.workspaceID}`)),
  })
  return { driver, calls }
}

test("CanaryCodeWorkerd serves the API behind its password and site checks, and machine-link upgrades", async () => {
  await using canarycode = await CanaryCodeWorkerd.create({
    storage: makeDurableObjectStorage(),
    password: "secret",
    app: { version: "sdk-workerd" },
    config: { experimental: { machines: true } },
    models: { fetch: false },
  })

  expect((await canarycode.fetch(info())).status).toBe(401)
  const served = await canarycode.fetch(info(authorization))
  expect(served.status).toBe(200)
  expect(await served.json()).toMatchObject({ version: "sdk-workerd" })
  expect((await canarycode.fetch(info({ ...authorization, ...crossSite("https://evil.example") }))).status).toBe(403)
  // The in-process client carries the password itself.
  expect(await canarycode.server.info()).toMatchObject({ version: "sdk-workerd" })

  // `WorkerdMachineLink` answers the upgrade before the password is checked, as on Node.
  const upgraded = await withWebSocketPair(() => canarycode.fetch(link()))
  expect(upgraded.result.status).toBe(101)
  expect(upgraded.accepted).toEqual(["accept"])
  expect("WebSocketPair" in globalThis).toBe(false)

  await canarycode.alarm()
})

test("Effect CanaryCodeWorkerd serves fetch behind its password, CORS origins, and workspaceProviders", async () => {
  const { driver, calls } = recordingDriver()
  await Effect.runPromise(
    Effect.gen(function* () {
      const canarycode = yield* CanaryCodeWorkerdEffect.create({
        storage: makeDurableObjectStorage(),
        password: "secret",
        cors: ["https://app.example"],
        config: { experimental: { machines: true } },
        models: { fetch: false },
        workspaceProviders: { sandbox: driver },
      })
      const fetch = (request: Request) => Effect.promise(() => canarycode.fetch(request))
      expect((yield* fetch(info())).status).toBe(401)
      const allowed = yield* fetch(info({ ...authorization, ...crossSite("https://app.example") }))
      expect(allowed.status).toBe(200)
      expect(allowed.headers.get("access-control-allow-origin")).toBe("https://app.example")
      expect((yield* fetch(info({ ...authorization, ...crossSite("https://evil.example") }))).status).toBe(403)
      // Cross-site machine-link upgrades pass from an allowed origin, as on Node, and get the routes' 403 otherwise.
      const upgrades = yield* Effect.promise(() =>
        withWebSocketPair(async () => {
          const site = (origin: string) => ({ ...crossSite(origin), "sec-fetch-mode": "websocket" })
          return [
            (await canarycode.fetch(link(site("https://app.example")))).status,
            (await canarycode.fetch(link(site("https://evil.example")))).status,
          ]
        }),
      )
      expect(upgrades.result).toEqual([101, 403])
      expect(upgrades.accepted).toEqual(["accept"])
      expect((yield* canarycode.server.info()).version).toBeString()
      expect(typeof canarycode.webSocketMessage).toBe("function")

      const created = yield* canarycode.workspace.create({ provider: "sandbox" })
      expect((yield* canarycode.workspace.provision({ workspaceID: created })).id).toBe(created)
      const attached = yield* canarycode.workspace.attach({
        provider: "sandbox",
        binding: { url: "wss://sandbox.example" },
      })
      expect(yield* canarycode.workspace.suspendIdle()).toEqual([])
      yield* canarycode.alarm
      expect(yield* canarycode.workspace.destroy({ workspaceID: attached })).toMatchObject({ destroyed: true })
      expect(calls).toEqual([`create ${created}`, `destroy ${attached}`])
    }).pipe(Effect.scoped),
  )
})

test("CanaryCodeWorkerd with state accepts machine links for hibernation and closes on wake what it cannot resume", async () => {
  const closed: string[] = []
  const socket = (name: string) => {
    const made = {
      readyState: 1,
      send: () => {},
      close: (code: number) => {
        made.readyState = 3
        closed.push(`${name} ${code}`)
      },
      serializeAttachment: () => {},
      deserializeAttachment: () => null,
    }
    return made
  }
  const tags: string[][] = []
  // Cut during its handshake before the object hibernated, so nothing was saved to resume it from.
  const handshaking = socket("handshaking")
  await using canarycode = await CanaryCodeWorkerd.create({
    storage: makeDurableObjectStorage(),
    state: {
      acceptWebSocket: (_socket, accepted = []) => void tags.push(accepted),
      getWebSockets: () => [handshaking],
    },
    config: { experimental: { machines: true } },
    models: { fetch: false },
  })
  expect(closed).toEqual(["handshaking 1008"])

  const upgraded = await withWebSocketPair(() => canarycode.fetch(link()))
  expect(upgraded.result.status).toBe(101)
  // `ctx.acceptWebSocket` takes the socket, not `accept()`.
  expect(upgraded.accepted).toEqual([])
  expect(tags).toEqual([["canarycode-machine-link"]])

  // A message for a socket no link holds closes it.
  canarycode.webSocketMessage(socket("stranger"), new ArrayBuffer(32))
  // A peer's close is answered, as workerd leaves that to the object for a hibernatable socket.
  const closing = socket("closing")
  closing.readyState = 2
  canarycode.webSocketClose(closing, 4000, "", true)
  expect(closed).toEqual(["handshaking 1008", "stranger 1008", "closing 4000"])
})
