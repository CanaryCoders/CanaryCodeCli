import type { CanaryCodeEvent } from "@canarycode/client"
import type { SelectedEvent, SubscribeOptions } from "@canarycode/client/promise/api"

// Space events go only to event stream subscribers of their space, never to plugins.
type EventType = Exclude<CanaryCodeEvent["type"], "server.connected" | `experimental.space.${string}`>

export interface EventDomain {
  readonly subscribe: <Type extends EventType = EventType>(
    options?: SubscribeOptions<Type>,
  ) => AsyncIterable<SelectedEvent<CanaryCodeEvent, Type>>
}
