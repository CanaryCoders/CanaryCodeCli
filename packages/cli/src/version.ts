import { Option, Schema } from "effect"

declare const CANARYCODE_VERSION: string
declare const CANARYCODE_CHANNEL: string
declare const CANARYCODE_ARTIFACT: string
declare const CANARYCODE_RELEASE_HIGHLIGHTS: string

const version = typeof CANARYCODE_VERSION === "string" ? CANARYCODE_VERSION : "local"
const channel = typeof CANARYCODE_CHANNEL === "string" ? CANARYCODE_CHANNEL : "local"
const artifact = typeof CANARYCODE_ARTIFACT === "string" ? CANARYCODE_ARTIFACT : "cli"
// Stable release builds embed the release notes' Highlights; every other build has none.
const highlights =
  typeof CANARYCODE_RELEASE_HIGHLIGHTS === "string"
    ? Option.getOrElse(
        Schema.decodeUnknownOption(
          Schema.fromJsonString(Schema.Array(Schema.Struct({ title: Schema.String, body: Schema.String }))),
        )(CANARYCODE_RELEASE_HIGHLIGHTS),
        () => [],
      )
    : []

export {
  version as CANARYCODE_VERSION,
  channel as CANARYCODE_CHANNEL,
  artifact as CANARYCODE_ARTIFACT,
  highlights as CANARYCODE_HIGHLIGHTS,
}
export const CANARYCODE_LOCAL = channel === "local"
