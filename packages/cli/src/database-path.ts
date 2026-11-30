import path from "node:path"
import { CANARYCODE_CHANNEL } from "./version"

export function databasePath(data: string) {
  const filename =
    process.env.CANARYCODE_DB ??
    (["latest", "dev", "beta", "next", "prod"].includes(CANARYCODE_CHANNEL) ||
    process.env.CANARYCODE_DISABLE_CHANNEL_DB === "1" ||
    process.env.CANARYCODE_DISABLE_CHANNEL_DB === "true"
      ? "canarycode.db"
      : `canarycode-${CANARYCODE_CHANNEL.replace(/[^a-zA-Z0-9._-]/g, "-")}.db`)
  return filename === ":memory:" ? filename : path.resolve(data, filename)
}
