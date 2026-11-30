/** @jsxImportSource @opentui/solid */
import { testRender } from "@opentui/solid"
import { expect, test } from "bun:test"
import { Logo } from "../../src/component/logo"
import { ConfigProvider } from "../../src/config"
import { ThemeProvider } from "../../src/context/theme"
import { logo } from "../../src/logo"
import { emptyThemeSource } from "../fixture/fixture"
import { TestTuiContexts } from "../fixture/tui-environment"
import { createTuiResolvedConfig } from "../fixture/tui-runtime"

test.each([
  { width: 80, stacked: false },
  { width: 40, stacked: true },
])("renders the ASCII wordmark at $width columns", async ({ width, stacked }) => {
  const app = await testRender(
    () => (
      <TestTuiContexts>
        <ConfigProvider config={createTuiResolvedConfig()}>
          <ThemeProvider mode="dark" source={emptyThemeSource}>
            <Logo />
          </ThemeProvider>
        </ConfigProvider>
      </TestTuiContexts>
    ),
    { width, height: 20 },
  )

  try {
    app.renderer.start()
    await app.waitForFrame((frame) => frame.includes("___"))
    const frame = app.captureCharFrame()
    expect(frame).toContain(logo.left[0])
    expect(frame).toContain(logo.right[0])
    expect(frame).toContain("/_\\")
    expect(frame).toContain("\\|")
    expect(frame).toContain("| _ \\")
    expect(frame.split("\n").filter((line) => /[_\\/|]/.test(line))).toHaveLength(stacked ? 8 : 4)
  } finally {
    await app.renderer.destroy()
  }
})
