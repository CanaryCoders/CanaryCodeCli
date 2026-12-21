import type {
  ForkSessionResponse,
  LoadSessionResponse,
  NewSessionResponse,
  PromptResponse,
  ResumeSessionResponse,
} from "@agentclientprotocol/sdk"
import { Hash } from "@canarycode/util/hash"
import { describe, expect, test } from "bun:test"
import fs from "node:fs/promises"
import path from "node:path"
import { createAcpFixture, expectOk, initialize, toolCallStream } from "./subprocess"

const readable = "canarycode/readableDirectories"

// The first completion reads the file outside cwd; the follow-up completion ends the turn.
function readingModel(file: () => string) {
  return (request: unknown) => {
    if (JSON.stringify(request).includes('"role":"tool"')) return "done"
    return toolCallStream("call_read", "read", { path: file() })
  }
}

describe("acp additional directories subprocess", () => {
  test("tools read files in an additional directory without an external directory ask", async () => {
    const target = { file: "" }
    await using fixture = await createAcpFixture({ respond: readingModel(() => target.file) })
    // Keep the unresolved tmpdir spelling, which differs from the real path on macOS.
    const shared = path.join(fixture.root, "shared")
    target.file = path.join(shared, "notes.txt")
    await fs.mkdir(shared)
    await Bun.write(target.file, "shared root content\n")
    const acp = fixture.spawn()
    await initialize(acp)
    const session = expectOk(
      await acp.request<NewSessionResponse>("session/new", {
        cwd: fixture.home,
        additionalDirectories: [shared],
        mcpServers: [],
      }),
    )

    expect(session._meta?.[readable]).toEqual([shared])
    const result = expectOk(
      await acp.request<PromptResponse>("session/prompt", {
        sessionId: session.sessionId,
        prompt: [{ type: "text", text: "read the shared notes" }],
      }),
    )

    expect(result.stopReason).toBe("end_turn")
    expect(JSON.stringify(fixture.llm.requests.at(-1))).toContain("shared root content")
  }, 60_000)
})

test("all session methods acknowledge only additional directories readable without approval", async () => {
  await using fixture = await createAcpFixture()
  const config = Bun.file(path.join(fixture.root, "config", "canarycode.json"))
  await Bun.write(
    config,
    JSON.stringify({
      ...(await config.json()),
      permissions: [
        { action: "read", resource: "*", effect: "deny" },
        { action: "read", resource: "~/allowed/*", effect: "allow" },
        { action: "external_directory", resource: "~/allowed/external/*", effect: "deny" },
        { action: "read", resource: "internal/*", effect: "allow" },
        { action: "external_directory", resource: "~/workspace/internal/*", effect: "deny" },
        { action: "read", resource: "review/*", effect: "allow" },
        { action: "read", resource: "review/result.txt", effect: "ask" },
      ],
      policies: [{ action: "tool.use", resource: "read:*managed/result.json", effect: "deny" }],
    }),
  )
  const allowed = path.join(fixture.root, "allowed")
  const first = path.join(allowed, "first") + path.sep
  const second = path.join(allowed, "second")
  const rejected = [
    path.join(fixture.root, "denied"),
    path.join(allowed, "external"),
    path.join(allowed, "managed"),
    path.join(fixture.home, "review"),
    path.join(fixture.home, "internal"),
  ]
  const acp = fixture.spawn()
  await initialize(acp)
  const options = { cwd: fixture.home, mcpServers: [] }
  const session = expectOk(
    await acp.request<NewSessionResponse>("session/new", {
      ...options,
      additionalDirectories: [second, ...rejected, first],
    }),
  )
  expect(session._meta?.[readable]).toEqual([second, first])
  const params = { ...options, sessionId: session.sessionId }
  const loaded = expectOk(
    await acp.request<LoadSessionResponse>("session/load", { ...params, additionalDirectories: rejected }),
  )
  expect(loaded._meta?.[readable]).toEqual([])
  const resumed = expectOk(
    await acp.request<ResumeSessionResponse>("session/resume", { ...params, additionalDirectories: [first] }),
  )
  expect(resumed._meta?.[readable]).toEqual([first])
  expectOk(
    await acp.request<PromptResponse>("session/prompt", {
      sessionId: session.sessionId,
      prompt: [{ type: "text", text: "start the session" }],
    }),
  )
  const forked = expectOk(
    await acp.request<ForkSessionResponse>("session/fork", { ...params, additionalDirectories: [second, ...rejected] }),
  )
  expect(forked._meta?.[readable]).toEqual([second])
  const plain = expectOk(await acp.request<ResumeSessionResponse>("session/resume", params))
  expect(plain._meta?.[readable]).toBeUndefined()
}, 60_000)

test("additional directories override project read denies only under the granted path", async () => {
  const paths: string[] = []
  let index = 0
  await using fixture = await createAcpFixture({
    respond: (request) => {
      if (!JSON.stringify(request).includes('"tools":')) return "title"
      const file = paths.shift()
      return file ? toolCallStream("read_" + index++, "read", { path: file }) : "done"
    },
  })
  const shared = path.join(fixture.root, "results")
  await Bun.write(
    path.join(fixture.home, "canarycode.json"),
    JSON.stringify({
      permissions: [
        { action: "read", resource: "*", effect: "deny" },
        { action: "external_directory", resource: "*", effect: "deny" },
      ],
    }),
  )
  const allowed = path.join(shared, "nested", "result")
  const denied = path.join(fixture.home, "result")
  await Bun.write(allowed, "allowed content")
  await Bun.write(denied, "private content")
  const alias = path.join(fixture.root, "spill")
  await fs.symlink(shared, alias, "junction")
  const example = path.join(shared, "nested", ".env.example")
  await Bun.write(example, "public example")
  paths.push(path.join(alias, "nested", "result"), allowed, denied, example)
  const acp = fixture.spawn()
  await initialize(acp)
  const session = expectOk(
    await acp.request<NewSessionResponse>("session/new", {
      cwd: fixture.home,
      additionalDirectories: [alias],
      mcpServers: [],
    }),
  )
  expect(session._meta?.[readable]).toEqual([alias])
  expectOk(
    await acp.request("session/prompt", {
      sessionId: session.sessionId,
      prompt: [{ type: "text", text: "read both results" }],
    }),
  )
  const last = JSON.stringify(
    fixture.llm.requests.findLast((request) => JSON.stringify(request).includes('"role":"tool"')),
  )
  expect(last.match(/allowed content/g)).toHaveLength(2)
  expect(last).toContain("Permission denied")
  expect(last).not.toContain("private content")
  expect(last).toContain("public example")
  expect(last.match(/"role":"tool"/g)).toHaveLength(4)

  for (const file of [path.join(alias, ".env"), path.join(shared, "nested", ".env.local")]) {
    await Bun.write(file, "private environment")
    paths.push(file)
    const prompt = acp.request<PromptResponse>("session/prompt", {
      sessionId: session.sessionId,
      prompt: [{ type: "text", text: "read an environment file" }],
    })
    const ask = await acp.waitForMessage(
      (message) => message.method === "session/request_permission",
      "environment file permission",
    )
    expect(JSON.stringify(ask.params)).toContain(JSON.stringify(file))
    await acp.respond(ask.id, { outcome: { outcome: "selected", optionId: "reject" } })
    expectOk(await prompt)
  }
  expect(JSON.stringify(fixture.llm.requests)).not.toContain("private environment")
}, 60_000)

function readingPaths(paths: string[]) {
  return (request: unknown) => {
    if (!JSON.stringify(request).includes('"tools":')) return "title"
    const file = paths.shift()
    return file ? toolCallStream("read_" + paths.length, "read", { path: file }) : "done"
  }
}

async function readResults(fixture: Awaited<ReturnType<typeof createAcpFixture>>, shared: string, expected: string[]) {
  const acp = fixture.spawn()
  await initialize(acp)
  const session = expectOk(
    await acp.request<NewSessionResponse>("session/new", {
      cwd: fixture.home,
      additionalDirectories: [shared],
      mcpServers: [],
    }),
  )
  expect(session._meta?.[readable]).toEqual(expected)
  expectOk(
    await acp.request("session/prompt", {
      sessionId: session.sessionId,
      prompt: [{ type: "text", text: "read the results" }],
    }),
  )
  return JSON.stringify(fixture.llm.requests.findLast((request) => JSON.stringify(request).includes('"role":"tool"')))
}

test("additional directories preserve user rule order inside and outside the grant", async () => {
  const paths: string[] = []
  await using fixture = await createAcpFixture({ respond: readingPaths(paths) })
  const shared = path.join(fixture.root, "Developer", "results")
  const config = Bun.file(path.join(fixture.root, "config", "canarycode.json"))
  await Bun.write(
    config,
    JSON.stringify({
      ...(await config.json()),
      permissions: [
        { action: "external_directory", resource: "*", effect: "deny" },
        { action: "external_directory", resource: "~/Developer/*", effect: "allow" },
        { action: "external_directory", resource: "~/Developer/results/blocked/*", effect: "deny" },
        { action: "read", resource: "*", effect: "allow" },
        { action: "read", resource: "*.env", effect: "deny" },
        { action: "read", resource: "*.private", effect: "deny" },
      ],
    }),
  )
  const outside = path.join(fixture.root, "Developer", "other", "x")
  await Bun.write(outside, "allowed outside grant")
  paths.push(outside)
  for (const name of [".env", "nested/key.private", "blocked/file", "result.txt"]) {
    const file = path.join(shared, name)
    await Bun.write(file, name === "result.txt" ? "visible result" : "private result")
    paths.push(file)
  }
  const last = await readResults(fixture, shared, [shared])
  expect(last).toContain("allowed outside grant")
  expect(last.match(/Permission denied/g)).toHaveLength(3)
  expect(last).not.toContain("private result")
  expect(last).toContain("visible result")
}, 60_000)

test("personal overlay denies survive a grant and agent rules follow the general rules", async () => {
  const paths: string[] = []
  await using fixture = await createAcpFixture({ respond: readingPaths(paths) })
  const shared = path.join(fixture.root, "results")
  const config = Bun.file(path.join(fixture.root, "config", "canarycode.json"))
  await Bun.write(
    config,
    JSON.stringify({
      ...(await config.json()),
      experimental: { project_overlay: true },
      default_agent: "build",
      agents: { build: { permissions: [{ action: "read", resource: "*public.txt", effect: "allow" }] } },
    }),
  )
  const id = Hash.fast("directory:" + (await fs.realpath(fixture.home)))
  await Bun.write(
    path.join(fixture.root, "config", "project", id, "canarycode.json"),
    JSON.stringify({
      permissions: [{ action: "read", resource: "*.txt", effect: "deny" }],
    }),
  )
  for (const name of ["private.txt", "public.txt"]) {
    const file = path.join(shared, name)
    await Bun.write(file, name === "public.txt" ? "agent exception" : "overlay secret")
    paths.push(file)
  }
  const last = await readResults(fixture, shared, [])
  expect(last.match(/Permission denied/g)).toHaveLength(1)
  expect(last).not.toContain("overlay secret")
  expect(last).toContain("agent exception")
}, 60_000)
