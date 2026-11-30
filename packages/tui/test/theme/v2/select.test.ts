import { expect, test } from "bun:test"
import { selectTheme, selectThemeMode, supportsThemeMode, themeModes } from "@canarycode/theme/tui"
import { getCanaryCodeClassicTheme } from "../../../src/theme"

test("selects complete light and dark themes independently", () => {
  const light = selectTheme(getCanaryCodeClassicTheme(), "light")
  const dark = selectTheme(getCanaryCodeClassicTheme(), "dark")
  expect(selectTheme(getCanaryCodeClassicTheme())).toEqual(light)
  expect(light.hue).toEqual(getCanaryCodeClassicTheme().light.hue)
  expect(dark.text).toEqual(getCanaryCodeClassicTheme().base.text)
  expect(dark.hue).toEqual(getCanaryCodeClassicTheme().dark.hue)
  expect(selectThemeMode(getCanaryCodeClassicTheme(), "dark")).toEqual({ theme: dark, mode: "dark" })
})

test("selects the available mode when the requested mode is missing", () => {
  const lightOnly = { base: getCanaryCodeClassicTheme().base, light: getCanaryCodeClassicTheme().light } as const
  const darkOnly = { base: getCanaryCodeClassicTheme().base, dark: getCanaryCodeClassicTheme().dark } as const

  expect(themeModes(lightOnly)).toEqual(["light"])
  expect(themeModes(darkOnly)).toEqual(["dark"])
  expect(supportsThemeMode(lightOnly, "light")).toBeTrue()
  expect(supportsThemeMode(lightOnly, "dark")).toBeFalse()
  expect(selectThemeMode(lightOnly, "dark")).toEqual({ theme: selectTheme(getCanaryCodeClassicTheme(), "light"), mode: "light" })
  expect(selectThemeMode(darkOnly, "light")).toEqual({ theme: selectTheme(getCanaryCodeClassicTheme(), "dark"), mode: "dark" })
})
