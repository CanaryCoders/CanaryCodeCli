import type { UsageLimitsInfo } from "@canarycode/client"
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
        CanaryLLM · {formatDollars(props.usage.today.cost)} today
      </text>
      <text fg={theme.text.muted}>
        {props.usage.today.requests} requests · {tokens.format(props.usage.today.tokens)} tokens
        {props.usage.today.failed > 0 ? ` · ${props.usage.today.failed} failed` : ""}
      </text>
      <For each={props.usage.models}>
        {(model) => (
          <box flexDirection="row" justifyContent="space-between" gap={2}>
            <text fg={theme.text.base} wrapMode="none">
              {model.provider}/{model.model}
            </text>
            <text fg={theme.text.muted} wrapMode="none">
              {model.requests} req · {tokens.format(model.tokens)} tok · {formatDollars(model.cost)}
            </text>
          </box>
        )}
      </For>
      <text fg={theme.text.muted}>All usage on this API key, including other clients.</text>
    </box>
  )
}
