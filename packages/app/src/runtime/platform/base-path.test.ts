import { describe, expect, test } from "bun:test"
import { normalizeBasePath, stripBasePath, withBasePath } from "./base-path"

describe("normalizeBasePath", () => {
  test("is empty at the root", () => {
    expect(normalizeBasePath(undefined)).toBe("")
    expect(normalizeBasePath("/")).toBe("")
    expect(normalizeBasePath("")).toBe("")
  })

  test("has a leading slash and no trailing slash", () => {
    expect(normalizeBasePath("/canarycode/")).toBe("/canarycode")
    expect(normalizeBasePath("canarycode")).toBe("/canarycode")
    expect(normalizeBasePath("//a/b//")).toBe("/a/b")
  })
})

describe("withBasePath", () => {
  test("leaves paths alone at the root", () => {
    expect(withBasePath("/new-session?x=1", "")).toBe("/new-session?x=1")
  })

  test("prefixes paths with the base", () => {
    expect(withBasePath("/", "/canarycode")).toBe("/canarycode/")
    expect(withBasePath("/server/a/session/b#m", "/canarycode")).toBe("/canarycode/server/a/session/b#m")
  })
})

describe("stripBasePath", () => {
  test("leaves paths alone at the root", () => {
    expect(stripBasePath("/new-session", "")).toBe("/new-session")
  })

  test("removes the base", () => {
    expect(stripBasePath("/canarycode", "/canarycode")).toBe("/")
    expect(stripBasePath("/canarycode/", "/canarycode")).toBe("/")
    expect(stripBasePath("/canarycode?draftId=1", "/canarycode")).toBe("/?draftId=1")
    expect(stripBasePath("/canarycode/new-session#top", "/canarycode")).toBe("/new-session#top")
  })

  test("keeps paths outside the base", () => {
    expect(stripBasePath("/canarycode-other/x", "/canarycode")).toBe("/canarycode-other/x")
    expect(stripBasePath("/elsewhere", "/canarycode")).toBe("/elsewhere")
  })

  test("round-trips with withBasePath", () => {
    for (const path of ["/", "/new-session", "/server/a/session/b?q=1#h"])
      expect(stripBasePath(withBasePath(path, "/canarycode"), "/canarycode")).toBe(path)
  })
})
