import { expect, test } from "bun:test"
import { Effect, Schema } from "effect"
import path from "node:path"
import { serve } from "../../../core/test/mcp/fixture/http"
import { createAcpFixture, expectOk, initialize, newSession, toolCallStream } from "./subprocess"

const decode = Schema.decodeUnknownSync(
  Schema.Struct({
    messages: Schema.Array(Schema.Unknown),
    tools: Schema.optionalKey(
      Schema.Array(
        Schema.Struct({
          function: Schema.Struct({ name: Schema.String, parameters: Schema.Unknown }),
        }),
      ),
    ),
  }),
)

test(
  "session context exposes an MCP schema only after the model loads it",
  () =>
    Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          const server = yield* serve({ era: "modern" })
          server.state.added.push(...Array.from({ length: 80 }, (_, i) => "lookup_" + i))
          yield* Effect.promise(async () => {
            const steps: ReturnType<typeof decode>[] = []
            await using fixture = await createAcpFixture({
              respond(request) {
                const step = decode(request)
                if (!step.tools?.length) return "title"
                steps.push(step)
                if (steps.length === 1) return toolCallStream("early", "records_echo", { text: "early" })
                if (steps.length === 2) return toolCallStream("load", "load_tool", { query: "records_echo" })
                if (steps.length === 3) return toolCallStream("echo", "records_echo", { text: "loaded result" })
                return "done"
              },
            })
            const file = Bun.file(path.join(fixture.root, "config", "canarycode.json"))
            const config = await file.json()
            config.providers.test.models["test-model"].limit = { context: 16_384, output: 2_048 }
            config.mcp = { records: { type: "remote", url: server.url, oauth: false, codemode: false } }
            config.permissions = [{ action: "records_*", resource: "*", effect: "allow" }]
            await Bun.write(file, JSON.stringify(config))
            const acp = fixture.spawn()
            await initialize(acp)
            const session = await newSession(acp, fixture.home)
            expectOk(
              await acp.request("session/prompt", {
                sessionId: session.sessionId,
                prompt: [{ type: "text", text: "Echo a record" }],
              }),
            )
            const echo = (step: number) => steps[step].tools?.find((tool) => tool.function.name === "records_echo")
            expect(echo(0)).toBeUndefined()
            expect(echo(1)).toBeUndefined()
            expect(JSON.stringify(steps[1].messages.at(-1))).toContain("Load it first with load_tool records_echo")
            expect(echo(2)?.function.parameters).toMatchObject({ properties: { text: { type: "string" } } })
            expect(JSON.stringify(steps[3].messages.at(-1))).toContain("loaded result")
            expect(server.seen.calls).toEqual(["echo"])
          })
        }),
      ),
    ),
  60_000,
)
