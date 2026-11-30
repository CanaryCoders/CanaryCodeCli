import { describe, expect, test } from "bun:test"
import { consoleReturnWindow } from "./deep-link"

describe("Console return deep links", () => {
  test("reads the originating Desktop window", () => {
    expect(consoleReturnWindow("canarycode://console/authorized?window=window-a")).toBe("window-a")
    expect(consoleReturnWindow("canarycode://console/authorized?window=window%20b")).toBe("window b")
  })

  test("rejects unrelated and malformed links", () => {
    expect(consoleReturnWindow("canarycode://console/other?window=window-a")).toBeUndefined()
    expect(consoleReturnWindow("canarycode://other/authorized?window=window-a")).toBeUndefined()
    expect(consoleReturnWindow("https://console/authorized?window=window-a")).toBeUndefined()
    expect(consoleReturnWindow("not a url")).toBeUndefined()
    expect(consoleReturnWindow("canarycode://console/authorized")).toBeUndefined()
  })
})
