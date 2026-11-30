# Current project status

**Status date:** 2026-11-30  
**Extension version:** 2.0.0

## Completed so far

- Initialized Git in this checkout. The first snapshot is commit `ffbe065` (`Initialize repository with configured-endpoint-only routing`).
- Changed the extension to require an explicit `http://` or `https://` value in `zombiecoder.mission-barisal.serverUrl`. Empty/invalid values do not select a guessed endpoint.
- Removed automatic transport selection and endpoint fallback behavior. HTTP redirects are not followed, so requests are not silently redirected to another host.
- Routed model/chat, metadata discovery, workspace registration and MCP calls through the configured server URL. MCP uses that server's `/mcp` endpoint, with no separate MCP URL.
- Aligned manifest and lockfile version at `2.0.0`; added the repository metadata supplied for this project and reordered settings.
- Reworked configuration, transport, provider-chain and server-contract documentation. Removed unused local diagrams/screenshots and redundant icon sizes; retained the manifest icon.
- Replaced missing model display/model-info modules with `src/models/modelDisplay.ts` and `src/models/modelInfoBuilder.ts`.
- Created VSIX package `zombiecoder-mission-barisal-2.0.0.vsix` (about 203 KB).

## Verification

The last completed full validation before the most recent small model/MCP review edits passed:

- `npm test`: 437 tests passed, 0 failed.
- `npm run test-compile`: passed.
- `npm run lint`: passed.
- `npm run esbuild`: passed.
- `npm run package`: passed, with 76 files included.
- `npm audit --omit=dev`: 0 production dependency vulnerabilities.

The complete development dependency audit still reports 2 moderate findings in `@vscode/vsce` / `minimatch`; removing them requires a major `@vscode/vsce` downgrade per npm's advisory. Re-run validation after the final in-progress edits.

## Push status and next steps

The GitHub remote is `https://github.com/azurebluezone/Zevo-VS-Code-extensions.git`. Push the current reviewed changes to branch `main`; then re-run tests, type-check, lint, build and packaging against the pushed tree. A successful local package does not by itself verify Marketplace publication or end-to-end connectivity to a user's server.
