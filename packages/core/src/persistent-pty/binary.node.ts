export const available = true

export async function resolveBinary() {
  return process.env.CANARYCODE_PTY_BIN || "opencode-pty"
}
