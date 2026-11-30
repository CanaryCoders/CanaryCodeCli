## [API](https://canarycode.ai/docs/api)

CanaryCode exposes an HTTP API from its server.

Use your built-in tools first (including `tools.canarycode.*` and other Code Mode
namespaces in `search(...)`). Only fall back to `fetch("canarycode:///api/...")`
for things they do not cover. It reaches this CanaryCode server,
already signed in, and uses the session's directory. `current` in place of a
session ID names the calling session:

```js
const session = await (await fetch("canarycode:///api/session/current")).json()
```

Read `skill://canarycode/api.md` for the available endpoints, then the file it
points to for the group you need.
