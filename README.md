# ZombieCoder — Mission Barisal

A Visual Studio Code language-model provider that connects Copilot Chat to an OpenAI-compatible inference server configured by the user.

![Version](https://img.shields.io/badge/version-2.0.0-4f46e5)
![VS Code](https://img.shields.io/badge/VS%20Code-1.120%2B-2563eb)

## Features

- Stream chat completions and assemble tool-call deltas.
- Repair common malformed tool-call arguments and budget context safely.
- Read model metadata from the configured server and support image input where the model allows it.
- Optional standalone inline completions, when the configured server supports the OpenAI-compatible completions endpoint.
- Store credentials in VS Code SecretStorage.

## Requirements

- VS Code 1.120 or later.
- GitHub Copilot Chat enabled as the host for the language-model provider.
- An OpenAI-compatible inference server reachable from the extension host.

## Configure

1. Open **Settings** in VS Code and search for **ZombieCoder Mission Barisal**.
2. Set **Server URL** to the full `http://` or `https://` URL of your inference server. This setting is required; there is no built-in endpoint or automatic local-server fallback.
3. Set an API key if the server requires one. The key is held in VS Code SecretStorage.
4. In Copilot Chat, open the model picker, manage providers, and select **Mission Barisal**.

The extension uses only the configured `serverUrl` for model, chat, discovery, workspace registration, and MCP requests. If the server cannot be reached, the extension reports the connection error rather than trying a different host. Set the URL in User or Workspace settings; the Configure Server command can help enter it.

![Server settings in VS Code](assets/screenshot-settings.png)

## Settings

| Setting | Default | Description |
|---|---:|---|
| `serverUrl` | empty | Required HTTP(S) URL. No request is sent until configured. |
| `requestTimeout` | `300000` | Request timeout in milliseconds. |
| `defaultMaxTokens` | `262144` | Fallback model context size when the server provides none. |
| `defaultMaxOutputTokens` | `4096` | Fallback maximum output size. |
| `enableImageInput` | `true` | Allow image input for models that support it. |
| `enableToolCalling` | `true` | Allow Copilot tools to be sent to compatible models. |
| `parallelToolCalling` | `true` | Allow parallel tool calls. |
| `agentTemperature` | `0` | Fallback sampling temperature for tool-calling requests. |
| `verboseLogging` | `false` | Log request details; may include conversation content. |
| `extraModelOptions` | `{}` | Extra chat-completion parameters. |
| `perModelOptions` | `{}` | Per-model parameters, including wildcard model IDs. |
| `modelContextWindows` | `{}` | Per-model context-window overrides. |
| `enableInlineCompletion` | `false` | Enable experimental standalone inline completions. |

See [Configuration](docs/usage/configuration.md) for the full reference and [Troubleshooting](docs/troubleshooting/common-issues.md) for connection help.

## Development

```bash
npm install
npm test
npm run lint
npm run test-compile
npm run package
```

See [Build and package](docs/development/build.md) and [Testing](docs/development/testing.md).

## Project metadata

- Publisher: `zombiecoder`
- Version: `2.0.0`
- License: Proprietary — Local Freedom Protocol (see [LICENSE](LICENSE)).
- Maintainer: Sahon Srabon, Developer Zone.
