import { describe, expect, test } from "bun:test"
import path from "path"
import { Global } from "@canarycode/util/global"
import { Logging } from "@canarycode/util/observability/logging"

describe("Logging", () => {
  test("uses a local-specific log file for local installs", () => {
    expect(Logging.file(true, "local")).toBe(path.join(Global.Path.log, "canarycode-local.log"))
  })

  test("keeps non-local installs on the default log file", () => {
    expect(Logging.file(false, "next")).toBe(path.join(Global.Path.log, "canarycode.log"))
  })
})
