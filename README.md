# CanaryCode

CanaryCode is a terminal coding agent built on [OpenCode](https://opencode.ai). It includes the OpenCode terminal interface, local background server, and support for multiple model providers, with built-in [CanaryLLM](https://canaryllm.canarycoders.es) integration.

Use CanaryCode to explore a codebase, edit files, run commands, and work through development tasks from your terminal. It supports custom agents and commands, skills, MCP servers, LSP, plugins, session history, and noninteractive prompts.

This is an independent fork maintained by CanaryCoders. It is not affiliated with the OpenCode team.

## Install

### macOS and Linux

Download and extract a prebuilt archive from the [latest GitHub release](https://github.com/CanaryCoders/CanaryCodeCli/releases/latest):

```bash
# macOS on Apple Silicon
curl -fsSLO https://github.com/CanaryCoders/CanaryCodeCli/releases/latest/download/canarycode-cli-darwin-arm64.tar.gz
tar -xzf canarycode-cli-darwin-arm64.tar.gz

# Linux on x64
curl -fsSLO https://github.com/CanaryCoders/CanaryCodeCli/releases/latest/download/canarycode-cli-linux-x64.tar.gz
tar -xzf canarycode-cli-linux-x64.tar.gz

# Linux on ARM64
curl -fsSLO https://github.com/CanaryCoders/CanaryCodeCli/releases/latest/download/canarycode-cli-linux-arm64.tar.gz
tar -xzf canarycode-cli-linux-arm64.tar.gz

install -m 755 bin/canarycode-cli ~/.local/bin/canarycode-cli
```

The release archive contains a self-contained `bin/canarycode-cli` executable. Bun and Node.js are not required to run it. Make sure `~/.local/bin` is on your `PATH`.

The command was called `canarycode` before v0.7.0. If you installed an older release this way, remove the old copy with `rm ~/.local/bin/canarycode`.

### From source

Install [Bun](https://bun.sh), then run:

```bash
git clone https://github.com/CanaryCoders/CanaryCodeCli.git
cd CanaryCodeCli
bun install
bun run dev
```

The default branch is `main`.

## CanaryLLM

CanaryLLM provides access to models from multiple providers through one API. Request an API key at [canaryllm.canarycoders.es](https://canaryllm.canarycoders.es).

Set the key before starting CanaryCode:

```bash
export CANARYLLM_API_KEY=clk...
canarycode-cli
```

You can also configure the `canaryllm` integration from within CanaryCode. `CANARYLLM_BASE_URL` overrides the default gateway URL.

The `/usage` command shows request and spend totals for the configured CanaryLLM key, including daily, weekly, and monthly model usage. Other OpenCode-compatible providers remain available alongside CanaryLLM.

## Use

Start the interactive terminal interface in a project directory:

```bash
canarycode-cli
```

Run one prompt without opening the interface:

```bash
canarycode-cli run "Explain the authentication flow"
```

Pass output from another command as context:

```bash
git diff | canarycode-cli run "Review these changes"
```

Inside the terminal interface:

- Use `/model` to choose a provider and model.
- Use `/agents` to choose an agent, or press `Tab` to switch between the primary agents.
- Use `/usage` to inspect CanaryLLM usage.
- Use `/help` to see the available commands and keybindings.

The `build` agent can edit files and run commands. The read-only `plan` agent is intended for investigation and planning. Use `/init` to create project instructions for the agent.

## Configuration

CanaryCode uses OpenCode-compatible configuration. Project configuration lives in `canarycode.json` or `opencode.json`; global configuration lives under `~/.config/canarycode/`.

Project instructions can be provided in `AGENTS.md`. Configuration can define providers, agents, commands, permissions, formatters, MCP servers, and plugins. Environment variables can be referenced in configuration with `{env:VARIABLE_NAME}`.

See the [OpenCode documentation](https://opencode.ai/docs) for the shared configuration and provider options. CanaryCode-specific behavior is documented here.

## Development

The repository is a Bun workspace. The CLI and terminal interface live in `packages/cli` and `packages/tui`.

```bash
bun install
bun run dev             # run the CLI from this checkout
bun run dev:live        # connect to the running CanaryCode service
bun run check           # lint and type-check
```

Run tests from the relevant package directory, not the repository root:

```bash
cd packages/cli
bun test
```

Releases are built from the `main` branch with the `fork-release` GitHub Actions workflow. The workflow currently publishes macOS ARM64 and Linux x64 archives.

## License

CanaryCode is available under the [MIT License](LICENSE), like the OpenCode project it is based on.
