import { TextAttributes } from "@opentui/core"
import { For, Match, onMount, Switch } from "solid-js"
import { useData } from "../context/data"
import { useLocation } from "../context/location"
import { useTheme } from "../context/theme"
import { DialogHeader, DialogLayout } from "../ui/dialog"
import { formatDollars } from "../util/usage-limits"

const tokens = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 })

/** `/canaryusage`: today's gateway-wide usage, including other clients of this API key. */
export function DialogCanaryLLMUsage() {
  const data = useData()
  const location = useLocation()
  const theme = useTheme().surface("dialog")
  const ref = () => location.ref ?? data.location.default()
  const usage = () => data.location.usage.limits(ref())?.canaryLLM
  onMount(() => {
    data.location.usage.invalidate(ref())
    void data.location.usage.sync(ref()).catch(() => undefined)
  })
  return (
    <DialogLayout header={<DialogHeader title="CanaryLLM usage" />}>
      <Switch>
        <Match when={usage()}>
          {(info) => (
            <box flexDirection="column" gap={1}>
              <text fg={theme.text.base} attributes={TextAttributes.BOLD}>
                {formatDollars(info().today.cost)} today
              </text>
              <text fg={theme.text.muted}>
                {info().today.requests} requests · {tokens.format(info().today.tokens)} tokens
                {info().today.failed > 0 ? ` · ${info().today.failed} failed` : ""}
              </text>
              <For each={info().models}>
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
          )}
        </Match>
        <Match when={data.location.usage.limits(ref()) !== undefined && data.location.usage.limits(ref()) !== null && !usage()}>
          <text fg={theme.text.muted} wrapMode="word">
            CanaryLLM usage is unavailable. Check the gateway or connect it again with /connect.
          </text>
        </Match>
        <Match when={data.location.usage.limits(ref()) === null}>
          <text fg={theme.text.muted} wrapMode="word">
            Connect CanaryLLM or set CANARYLLM_API_KEY to see usage.
          </text>
        </Match>
        <Match when={true}>
          <text fg={theme.text.muted}>Loading…</text>
        </Match>
      </Switch>
    </DialogLayout>
  )
}
