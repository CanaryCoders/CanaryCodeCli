export * as UsageLimits from "./usage-limits.js"

import { Schema } from "effect"
import { Model } from "./model.js"
import { Money } from "./money.js"
import { Provider } from "./provider.js"
import { NonNegativeInt, optional } from "./schema.js"

const Percent = Schema.Finite.check(Schema.isBetween({ minimum: 0, maximum: 100 }))
const Instant = Schema.Finite.annotate({ description: "Milliseconds since the Unix epoch" })

/** One window of the CanaryCode Go allowance. */
export interface Meter extends Schema.Schema.Type<typeof Meter> {}
export const Meter = Schema.Struct({
  /** How much of the window's allowance is used. */
  percent: Percent,
  /** Go refuses requests until the window resets. */
  limited: Schema.Boolean,
  resetsAt: Instant,
}).annotate({ identifier: "UsageLimits.Meter" })

/** The CanaryCode Go allowance of a workspace the member subscribes to Go in. */
export interface Go extends Schema.Schema.Type<typeof Go> {}
export const Go = Schema.Struct({
  rolling: Meter,
  weekly: Meter,
  monthly: Meter,
}).annotate({ identifier: "UsageLimits.Go" })

/** A model a budget covers, by the IDs CanaryCode knows it by. */
export interface BudgetModel extends Schema.Schema.Type<typeof BudgetModel> {}
export const BudgetModel = Schema.Struct({
  providerID: Provider.ID,
  modelID: Model.ID,
  name: Schema.String,
  /** What a per-model budget's member has spent on this model this month. */
  spent: Money.USD.pipe(optional),
}).annotate({ identifier: "UsageLimits.BudgetModel" })

/** A monthly spend limit the CanaryCode Console workspace sets on the member. */
export interface Budget extends Schema.Schema.Type<typeof Budget> {}
export const Budget = Schema.Struct({
  id: Schema.String,
  limit: Money.USD,
  /** The member's spend this month, or the pooled spend of a combined budget; per model, the most on one model. */
  spent: Money.USD,
  /** `each` limits every member separately; `combined` pools everyone's spend against one limit. */
  scope: Schema.Literals(["each", "combined"]),
  /** `set` counts spend across the budget's models; `model` limits each model separately. */
  per: Schema.Literals(["set", "model"]),
  /** `all` covers every model and billable service; `models` covers only `models`. */
  coverage: Schema.Literals(["all", "models"]),
  models: Schema.Array(BudgetModel),
  /** The vendors whose models the budget counts, by name; empty when it doesn't count by vendor. */
  vendors: Schema.Array(Schema.String),
  /** The input price per 1M tokens from which the budget counts a model, when it sets one. */
  inputPriceAtLeast: Money.USDPerMillionTokens.pipe(optional),
  /** The budget counts models picked one by one, rather than by vendor or price. */
  picked: Schema.Boolean,
  /** Everyone in the workspace pools spend against it, so reaching it pauses model use for all of them. */
  shared: Schema.Boolean,
  resetsAt: Instant,
}).annotate({ identifier: "UsageLimits.Budget" })

/** Usage during one UTC calendar period. */
export interface CanaryLLMPeriod extends Schema.Schema.Type<typeof CanaryLLMPeriod> {}
export const CanaryLLMPeriod = Schema.Struct({
  requests: NonNegativeInt,
  failed: NonNegativeInt,
  tokens: NonNegativeInt,
  cost: Money.USD,
}).annotate({ identifier: "UsageLimits.CanaryLLMPeriod" })

/** Requests and spend for one CanaryLLM model in each UTC calendar period. */
export interface CanaryLLMModel extends Schema.Schema.Type<typeof CanaryLLMModel> {}
export const CanaryLLMModel = Schema.Struct({
  provider: Schema.String,
  model: Schema.String,
  today: CanaryLLMPeriod,
  week: CanaryLLMPeriod,
  month: CanaryLLMPeriod,
}).annotate({ identifier: "UsageLimits.CanaryLLMModel" })

/** The usage recorded against a CanaryLLM API key, including other clients that use it. */
export interface CanaryLLM extends Schema.Schema.Type<typeof CanaryLLM> {}
export const CanaryLLM = Schema.Struct({
  usageURL: Schema.String,
  today: CanaryLLMPeriod,
  week: CanaryLLMPeriod,
  month: CanaryLLMPeriod,
  models: Schema.Array(CanaryLLMModel),
}).annotate({ identifier: "UsageLimits.CanaryLLM" })

/** The usage limits of the CanaryCode Console workspace a location is signed in to. */
export interface Info extends Schema.Schema.Type<typeof Info> {}
export const Info = Schema.Struct({
  workspace: Schema.Struct({
    id: Schema.String,
    name: Schema.String.pipe(optional),
    /** The member's usage page in CanaryCode Console. */
    usageURL: Schema.String,
  }).pipe(optional),
  go: Go.pipe(optional),
  canaryLLM: CanaryLLM.pipe(optional),
  budgets: Schema.Array(Budget),
}).annotate({ identifier: "UsageLimits.Info" })
