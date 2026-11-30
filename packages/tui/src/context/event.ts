import type { CanaryCodeEvent } from "@canarycode/client"
import { useClient } from "./client"

type EventMetadata = {
  directory: string | undefined
}
type CanaryCodeEventMap = { [Type in CanaryCodeEvent["type"]]: Extract<CanaryCodeEvent, { type: Type }> }

export function useEvent() {
  const client = useClient()

  function subscribe(handler: (event: CanaryCodeEvent, metadata: EventMetadata) => void) {
    return client.event.listen(({ details }) => {
      if (details.type === "server.connected") return
      handler(details, { directory: details.location?.directory })
    })
  }

  function on<T extends CanaryCodeEvent["type"]>(
    type: T,
    handler: (event: CanaryCodeEventMap[T], metadata: EventMetadata) => void,
  ) {
    return client.event.on(type, (event) => {
      handler(event, { directory: event.location?.directory })
    })
  }

  return {
    subscribe,
    on,
  }
}
