import { expect, test } from "bun:test"
import { isCollidingDevShortcut, resolveIdentity } from "./identity"

test.each([
  {
    channel: "dev",
    packaged: true,
    appName: "CanaryCode Dev",
    appID: "ai.canarycode.desktop.dev",
    appUserModelID: "ai.canarycode.desktop.dev",
  },
  {
    channel: "beta",
    packaged: true,
    appName: "CanaryCode Beta",
    appID: "ai.canarycode.desktop.beta",
    appUserModelID: "ai.canarycode.desktop.beta",
  },
  {
    channel: "prod",
    packaged: true,
    appName: "CanaryCode",
    appID: "ai.canarycode.desktop",
    appUserModelID: "ai.canarycode.desktop",
  },
  {
    channel: "local",
    packaged: false,
    appName: "CanaryCode Dev",
    appID: "ai.canarycode.desktop.dev",
    appUserModelID: "ai.canarycode.desktop.local",
  },
  {
    channel: "dev",
    packaged: false,
    appName: "CanaryCode Dev",
    appID: "ai.canarycode.desktop.dev",
    appUserModelID: "ai.canarycode.desktop.local",
  },
] as const)(
  "identity for $channel (packaged=$packaged) isolates unpackaged AUMID from installed channels",
  ({ channel, packaged, appName, appID, appUserModelID }) => {
    expect(resolveIdentity(channel, packaged)).toEqual({ appName, appID, appUserModelID })
  },
)

const installedExe = "C:\\Users\\user\\AppData\\Local\\Programs\\ai.canarycode.desktop.dev\\CanaryCode Dev.exe"

const devElectron = "D:\\repo\\node_modules\\electron\\dist\\electron.exe"

test.each([
  {
    name: "unpackaged Electron.lnk claiming the installed dev AUMID",
    shortcut: { appUserModelId: "ai.canarycode.desktop.dev", target: devElectron },
    expected: true,
  },
  {
    name: "case-insensitive AUMID match",
    shortcut: { appUserModelId: "AI.CanaryCode.Desktop.Dev", target: devElectron },
    expected: true,
  },
  {
    name: "unpackaged Electron.lnk with the isolated local AUMID",
    shortcut: { appUserModelId: "ai.canarycode.desktop.local", target: devElectron },
    expected: false,
  },
  {
    name: "unrelated app shortcut",
    shortcut: { appUserModelId: "com.example.other", target: devElectron },
    expected: false,
  },
  {
    name: "shortcut without an AUMID",
    shortcut: { target: devElectron },
    expected: false,
  },
  {
    name: "shortcut targeting the installed executable itself",
    shortcut: { appUserModelId: "ai.canarycode.desktop.dev", target: installedExe.toLowerCase() },
    expected: false,
  },
])("isCollidingDevShortcut returns $expected for $name", ({ shortcut, expected }) => {
  expect(isCollidingDevShortcut(shortcut, "ai.canarycode.desktop.dev", installedExe)).toBe(expected)
})
