import { expect, test } from "bun:test"
import { Env } from "../src/env"

test("session environment omits server credentials", () => {
  const previousPassword = process.env.CANARYCODE_PASSWORD
  const previousLegacyPassword = process.env.CANARYCODE_SERVER_PASSWORD
  const previousValue = process.env.CANARYCODE_SESSION_ENV_TEST
  process.env.CANARYCODE_PASSWORD = "password"
  process.env.CANARYCODE_SERVER_PASSWORD = "legacy"
  process.env.CANARYCODE_SESSION_ENV_TEST = "included"

  const environment = Env.session()

  if (previousPassword === undefined) delete process.env.CANARYCODE_PASSWORD
  else process.env.CANARYCODE_PASSWORD = previousPassword
  if (previousLegacyPassword === undefined) delete process.env.CANARYCODE_SERVER_PASSWORD
  else process.env.CANARYCODE_SERVER_PASSWORD = previousLegacyPassword
  if (previousValue === undefined) delete process.env.CANARYCODE_SESSION_ENV_TEST
  else process.env.CANARYCODE_SESSION_ENV_TEST = previousValue

  expect(environment.CANARYCODE_PASSWORD).toBeUndefined()
  expect(environment.CANARYCODE_SERVER_PASSWORD).toBeUndefined()
  expect(environment.CANARYCODE_SESSION_ENV_TEST).toBe("included")
})
