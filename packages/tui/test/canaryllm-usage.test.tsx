import { expect, test } from "bun:test"
import { createAppFixture } from "./fixture/app"
import { tmpdir } from "./fixture/fixture"
import { directory, json } from "./fixture/tui-client"

const location = { directory, project: { id: "proj_test", directory, canonical: directory } }

test.each([100, 60])("shows CanaryLLM usage time ranges from /usage at %s columns", async (width) => {
  await using state = await tmpdir()
  await using setup = await createAppFixture({
    width,
    height: 40,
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
              today: { requests: 5, failed: 1, tokens: 2000, cost: 3.5 },
              week: { requests: 25, failed: 1, tokens: 10000, cost: 17.5 },
              month: { requests: 100, failed: 2, tokens: 50000, cost: 200 },
              models: [
                {
                  provider: "moonshot",
                  model: "kimi",
                  today: { requests: 3, failed: 1, tokens: 1200, cost: 2.5 },
                  week: { requests: 20, failed: 1, tokens: 8000, cost: 12.5 },
                  month: { requests: 95, failed: 2, tokens: 49000, cost: 199 },
                },
                {
                  provider: "openai",
                  model: "gpt",
                  today: { requests: 2, failed: 0, tokens: 800, cost: 1 },
                  week: { requests: 5, failed: 0, tokens: 2000, cost: 5 },
                  month: { requests: 5, failed: 0, tokens: 1000, cost: 1 },
                },
              ],
            },
          },
        })
      return undefined
    },
  })

  await setup.ready
  await setup.waitForFrame((frame) => frame.includes("Ask anything"))
  await setup.mockInput.typeText("/usage")
  setup.mockInput.pressEnter()
  await setup.waitForFrame(
    (frame) =>
      frame.includes("Usage") &&
      frame.includes("CanaryLLM") &&
      frame.includes("$3.50 today · $17.50 this week · $200 this month") &&
      frame.includes("Today: 5 requests · 2K tokens · 1 failed") &&
      frame.includes("moonshot/kimi") &&
      frame.includes("$2.50 today · $12.50 this week · $199 this month") &&
      frame.includes("Today: 3 requests · 1.2K tokens · 1 failed") &&
      frame.includes("Ranges use UTC; weeks start Monday"),
  )
  expect(setup.captureCharFrame()).toContain("openai/gpt")
})
