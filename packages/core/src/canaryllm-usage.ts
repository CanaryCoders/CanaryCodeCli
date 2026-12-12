export * as CanaryLLMUsage from "./canaryllm-usage.js"

import { Money } from "@canarycode/schema/money"
import { NonNegativeInt } from "@canarycode/schema/schema"
import type { UsageLimits } from "@canarycode/schema/usage-limits"
import { makeLocationNode } from "@canarycode/util/effect/app-node"
import { httpClient } from "@canarycode/util/effect/app-node-platform"
import { Context, Effect, Layer, Schema } from "effect"
import { HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http"
import { Config } from "./config.js"
import { foldSettings } from "./plugin/provider/configured.js"
import { Integration } from "./integration.js"

export interface Interface {
  readonly get: () => Effect.Effect<UsageLimits.CanaryLLM | null | undefined>
}

export class Service extends Context.Service<Service, Interface>()("@canarycode/CanaryLLMUsage") {}

const Period = { requests: 0, failed: 0, tokens: 0, cost: 0 }
const Aggregate = {
  provider: Schema.String,
  model: Schema.String,
  totalRequests: NonNegativeInt,
  failedRequests: NonNegativeInt,
  totalTokens: NonNegativeInt,
  cost: Schema.Finite,
}
const Daily = Schema.Struct({ date: Schema.String, ...Aggregate })
const Monthly = Schema.Struct({ year: NonNegativeInt, month: NonNegativeInt, ...Aggregate })
const Envelope = <A, I, R>(schema: Schema.Codec<A, I, R>) => Schema.Struct({ success: Schema.Literal(true), data: schema })

export const layer = Layer.effect(
  Service,
  Effect.gen(function* () {
    const integrations = yield* Integration.Service
    const config = yield* Config.Service

    const http = HttpClient.filterStatusOk(yield* HttpClient.HttpClient)
    const get = Effect.fn("CanaryLLMUsage.get")(function* () {
      const settings = foldSettings(yield* config.entries(), "canaryllm", undefined)
      const origin = (typeof settings?.baseURL === "string" ? settings.baseURL : process.env.CANARYLLM_BASE_URL) ??
        "https://canaryllm.canarycoders.es"
      const configured = typeof settings?.apiKey === "string" ? settings.apiKey : undefined
      const connection = yield* integrations.connection.active(Integration.ID.make("canaryllm"))
      const credential = connection
        ? yield* integrations.connection.resolve(connection).pipe(Effect.orElseSucceed(() => undefined))
        : undefined
      const key = connection
        ? credential?.type === "key"
          ? credential.key
          : undefined
        : configured ?? process.env.CANARYCODE_CANARYLLM_API_KEY ?? process.env.CANARYLLM_API_KEY
      if (!key) return null
      const root = origin.trim().replace(/\/+$/, "").replace(/\/v1$/i, "")
      const now = new Date()
      const day = now.toISOString().slice(0, 10)
      const monday = new Date(now)
      monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7))
      const week = monday.toISOString().slice(0, 10)
      const [daily, monthly] = yield* Effect.all([
        read(http, `${root}/api/llm/usage/daily`, key, Envelope(Schema.Array(Daily))),
        read(http, `${root}/api/llm/usage/monthly`, key, Envelope(Schema.Array(Monthly))),
      ], { concurrency: 2 })
      const rows = [
        ...daily.map((item) => ({
          ...item,
          periods: (["today", "week", "month"] as const).filter((period) =>
            period === "today"
              ? item.date === day
              : period === "week"
                ? item.date >= week
                // The daily endpoint covers the whole month during its first seven days.
                : now.getUTCDate() <= 7 && item.date.startsWith(day.slice(0, 8)),
          ),
        })),
        ...monthly
          .filter((item) => now.getUTCDate() > 7 && item.year === now.getUTCFullYear() && item.month === now.getUTCMonth() + 1)
          .map((item) => ({ ...item, periods: ["month"] as const })),
      ]
      const models = new Map<string, { provider: string; model: string; today: typeof Period; week: typeof Period; month: typeof Period }>()
      for (const item of rows) {
        const key = `${item.provider}/${item.model}`
        const model = models.get(key) ?? { provider: item.provider, model: item.model, today: { ...Period }, week: { ...Period }, month: { ...Period } }
        for (const period of item.periods) {
          model[period].requests += item.totalRequests
          model[period].failed += item.failedRequests
          model[period].tokens += item.totalTokens
          model[period].cost += item.cost
        }
        models.set(key, model)
      }
      const totals = [...models.values()].reduce((total, model) => ({
        today: sum(total.today, model.today),
        week: sum(total.week, model.week),
        month: sum(total.month, model.month),
      }), { today: { ...Period }, week: { ...Period }, month: { ...Period } })
      return {
        usageURL: root,
        today: money(totals.today),
        week: money(totals.week),
        month: money(totals.month),
        models: [...models.values()]
          .map((model) => ({ ...model, today: money(model.today), week: money(model.week), month: money(model.month) }))
          .toSorted((a, b) => b.today.cost - a.today.cost || b.week.cost - a.week.cost || b.month.cost - a.month.cost || a.model.localeCompare(b.model)),
      }
    })
    return Service.of({ get: () => get().pipe(Effect.catch(() => Effect.succeed(undefined))) })
  }),
)

export const node = makeLocationNode({
  service: Service,
  layer,
  deps: [Integration.node, Config.node, httpClient],
})

function sum(a: typeof Period, b: typeof Period) {
  return { requests: a.requests + b.requests, failed: a.failed + b.failed, tokens: a.tokens + b.tokens, cost: a.cost + b.cost }
}

function money(period: typeof Period) {
  return { ...period, cost: Money.USD.make(period.cost) }
}

function read<A, I, R>(http: HttpClient.HttpClient, url: string, key: string, schema: Schema.Codec<{ success: true; data: A }, I, R>) {
  return http.execute(
    HttpClientRequest.get(url).pipe(HttpClientRequest.acceptJson, HttpClientRequest.bearerToken(key)),
  ).pipe(
    Effect.flatMap(HttpClientResponse.schemaBodyJson(schema)),
    Effect.map((body) => body.data),
    Effect.scoped,
    Effect.timeout("15 seconds"),
  )
}
