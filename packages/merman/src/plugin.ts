import { Plugin } from "@canarycode/plugin/tui"
import { createMermaidCodeBlockRenderer } from "./markdown.js"
import { resolveCanaryCodeDiagramPalette } from "./palette.js"

export default Plugin.define({
  id: "canarycode.merman",
  setup(context) {
    context.markdown.registerCodeBlockRenderer(
      "mermaid",
      createMermaidCodeBlockRenderer(context.renderer, () => ({
        colors: resolveCanaryCodeDiagramPalette(context.theme, context.themeMode),
      })),
    )
  },
})
