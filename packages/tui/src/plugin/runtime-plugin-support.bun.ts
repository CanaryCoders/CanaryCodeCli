import { ensurePluginRuntime, provides } from "@canarycode/plugin/runtime"
import { Plugin, PluginContextProvider, usePlugin } from "@canarycode/plugin/tui"
import { ensureRuntimePluginSupport } from "@opentui/solid/runtime-plugin-support/configure"

ensurePluginRuntime()
ensureRuntimePluginSupport({
  additional: {
    "@canarycode/plugin/tui": { Plugin, PluginContextProvider, usePlugin },
  },
  preserve: provides,
})
