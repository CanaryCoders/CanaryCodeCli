import type { UsageLimitsInfo } from "@canarycode/client"
import type { UsageLimitsCanaryLLMPeriod } from "@canarycode/client"
import { TextAttributes } from "@opentui/core"
import { For } from "solid-js"
import { useTheme } from "../context/theme"
import { formatDollars } from "../util/usage-limits"
import { DIALOG_LIST_INSET } from "../ui/dialog"

const tokens = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 })

/** The gateway-wide usage included in `/usage`, including other clients of this API key. */
export function CanaryLLMUsage(props: { usage: NonNullable<UsageLimitsInfo["canaryLLM"]> }) {
  const theme = useTheme().surface("dialog")
  return (
    <box flexDirection="column" gap={1} paddingLeft={DIALOG_LIST_INSET} paddingRight={DIALOG_LIST_INSET} paddingBottom={1}>
      <text fg={theme.text.base} attributes={TextAttributes.BOLD}>
        CanaryLLM
      </text>
      <text fg={theme.text.base}>
        {formatDollars(props.usage.today.cost)} today · {formatDollars(props.usage.week.cost)} this week · {formatDollars(props.usage.month.cost)} this month
      </text>
      <Period period={props.usage.today} />
      <For each={props.usage.models}>
        {(model) => (
          <box flexDirection="column">
            <text fg={theme.text.base} wrapMode="none">
              {model.provider}/{model.model}
            </text>
            <text fg={theme.text.muted}>
              {formatDollars(model.today.cost)} today · {formatDollars(model.week.cost)} this week · {formatDollars(model.month.cost)} this month
            </text>
            <Period period={model.today} />
          </box>
        )}
      </For>
      <text fg={theme.text.muted}>All usage on this API key, including other clients. Ranges use UTC; weeks start Monday.</text>
    </box>
  )
}

function Period(props: { period: UsageLimitsCanaryLLMPeriod }) {
  const theme = useTheme().surface("dialog")
  return (
    <text fg={theme.text.muted}>
      Today: {props.period.requests} requests · {tokens.format(props.period.tokens)} tokens
      {props.period.failed > 0 ? ` · ${props.period.failed} failed` : ""}
    </text>
  )
}
