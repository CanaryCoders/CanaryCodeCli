import { expect, test } from "bun:test"
import { mkdir } from "node:fs/promises"
import { join } from "node:path"
import { tmpdir } from "../../core/test/fixture/tmpdir"
import { CanaryCode, Session } from "../src"

test("Promise host uses the embedded router", async () => {
  await using directory = await tmpdir("canarycode-promise-sdk-")
  const config = join(directory.path, "config")
  await mkdir(config)
  const canarycode = await CanaryCode.create({
    events: { persist: true },
    config: { directory: config, project: false, content: "{}" },
  })

  try {
    const location = { directory: directory.path }
    const session = await canarycode.sessions.create({ location })
    const selected = await canarycode.sessions.get({ sessionID: session.id })
    const page = await canarycode.sessions.list({ directory: directory.path })
    const events = Array.fromAsync(canarycode.experimental.session.log({ sessionID: session.id }))

    expect(selected.id).toBe(session.id)
    expect(page.data.some((item) => item.id === session.id)).toBe(true)
    expect((await events).some((event) => event.type === "session.created")).toBe(true)

    const missingSessionID = Session.ID.create()
    const missing = await canarycode.sessions.get({ sessionID: missingSessionID }).catch((error: unknown) => error)
    expect(missing).toMatchObject({ _tag: "SessionNotFoundError", sessionID: missingSessionID })
  } finally {
    await canarycode.close()
    await canarycode.close()
  }
})

test("Promise event streams support cancellation", async () => {
  await using directory = await tmpdir("canarycode-promise-stream-")
  const config = join(directory.path, "config")
  await mkdir(config)
  {
    await using canarycode = await CanaryCode.create({ config: { directory: config, project: false, content: "{}" } })
    const controller = new AbortController()
    const events = canarycode.events.subscribe({ signal: controller.signal })[Symbol.asyncIterator]()
    expect(await events.next()).toMatchObject({ value: { type: "server.connected" }, done: false })
    const pending = events.next()
    controller.abort()
    // A caller abort ends only this subscriber; client tests pin closing the shared transport after the last one.
    expect(await pending).toEqual({ done: true, value: undefined })
    await events.return?.()
  }
})

test("closing cancels active Promise event streams", async () => {
  await using directory = await tmpdir("canarycode-promise-stream-close-")
  const config = join(directory.path, "config")
  await mkdir(config)
  const canarycode = await CanaryCode.create({ config: { directory: config, project: false, content: "{}" } })
  const events = canarycode.events.subscribe()[Symbol.asyncIterator]()
  expect(await events.next()).toMatchObject({ value: { type: "server.connected" }, done: false })
  // Closing rejects the read before close resolves, so the handler has to be attached first.
  const pending = events.next().catch((error: unknown) => error)

  await canarycode.close()
  const error = await pending
  expect(error).toMatchObject({ name: "ClientError", reason: "Transport" })
})
