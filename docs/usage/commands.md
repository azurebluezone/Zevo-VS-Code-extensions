# Commands

Open the VS Code Command Palette with `Ctrl+Shift+P` / `Cmd+Shift+P`.

| Command | Purpose |
|---|---|
| **Configure Server** | Set the required server URL and API key. URL is saved in User or Workspace Settings; key goes to SecretStorage. |
| **Test Server Connection** | Request the model list from the configured endpoint. |
| **Refresh Models** | Refresh the model list from the configured endpoint. |
| **Edit Custom Headers** | Add or remove custom HTTP headers in SecretStorage. |
| **Show Output Log** | Open extension diagnostics. |
| **Open Mission Working Directory** | Select a workspace folder and create local mission context files. Registration/MCP requests use the configured endpoint. |
| **Reset Extension State + Reconnect** | Clear extension caches and retry the configured endpoint. Does not manage server processes. |

Command IDs are listed in `package.json` under `contributes.commands`. The reset keybinding is `Ctrl+Shift+Alt+R` (Windows/Linux) or `Cmd+Shift+Alt+R` (macOS).
