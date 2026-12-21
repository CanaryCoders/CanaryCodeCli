export * as Token from "./token.js"

const CHARS_PER_TOKEN = 4

export const estimate = (input: string) => Math.max(0, Math.round(input.length / CHARS_PER_TOKEN))

export function inputWindow(limit: { readonly context: number; readonly input?: number }) {
  return limit.input && limit.context ? Math.min(limit.input, limit.context) : limit.input || limit.context
}

export const smallWindow = (window: number) => window > 0 && window <= 65_536
