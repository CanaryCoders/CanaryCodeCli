import { expect, test } from "bun:test"
import { createAppFixture } from "./fixture/app"
import { tmpdir } from "./fixture/fixture"
import { directory, json } from "./fixture/tui-client"

const location = { directory, project: { id: "proj_test", directory, canonical: directory } }

test("shows today's CanaryLLM usage from /canaryusage", async () => {
  await using state = await tmpdir()
  await using setup = await createAppFixture({
    width: 100,
    height: 30,
    state: state.path,
    config: { animations: false },
    fetch: (url) => {
      if (url.pathname === "/api/experimental/usage/limits")
        return json({
          location,
          data: {
            budgets: [],
            canaryLLM: {
              usageURL: "https://canaryllm.example",
              total: { requests: 100, tokens: 10000, cost: 50 },
              today: { requests: 5, failed: 1, tokens: 2000, cost: 3.5 },
              models: [
                { provider: "moonshot", model: "kimi", requests: 3, failed: 1, tokens: 1200, cost: 2.5 },
                { provider: "openai", model: "gpt", requests: 2, failed: 0, tokens: 800, cost: 1 },
              ],
            },
          },
        })
      return undefined
    },
  })

  await setup.ready
  await setup.waitForFrame((frame) => frame.includes("Ask anything"))
  await setup.mockInput.typeText("/canaryusage")
  setup.mockInput.pressEnter()
  await setup.waitForFrame(
    (frame) =>
      frame.includes("CanaryLLM usage") &&
      frame.includes("$3.50 today") &&
      frame.includes("5 requests · 2K tokens · 1 failed") &&
      frame.includes("moonshot/kimi") &&
      frame.includes("3 req · 1.2K tok · $2.50") &&
      frame.includes("including other clients"),
  )
  expect(setup.captureCharFrame()).toContain("openai/gpt")
})
