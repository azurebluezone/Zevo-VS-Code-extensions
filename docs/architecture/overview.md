# Architecture overview

The extension registers a VS Code language-model provider. Model listing, chat, model metadata probes, workspace registration and MCP requests all use the user-configured `zombiecoder.mission-barisal.serverUrl` endpoint.

```text
VS Code / Copilot Chat
        │
        ▼
Language-model provider → request conversion / token budget → HTTP(S) client
        │
        └── only the endpoint configured in VS Code Settings
```

## Main modules

| Module | Responsibility |
|---|---|
| `src/extension.ts` | Activation and VS Code provider/command registration. |
| `src/provider/` | Provider lifecycle, configuration, model catalog, secrets and request handling. |
| `src/api/` | OpenAI-compatible model, chat and completion requests. |
| `src/chat/` | Message conversion, token budgeting, streaming and tool-call repair. |
| `src/mission/` | Workspace context, MCP HTTP calls, memory and evidence/prompt helpers. |
| `src/status/` | Status bar and connection information. |
| `src/commands/` | Configure, refresh, reset and workspace commands. |

An empty/invalid URL does not select a fallback server. See [Server URL routing](transports.md).
