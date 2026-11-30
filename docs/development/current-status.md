# Current project status

**Status date:** 2026-11-30  
**Extension version:** 2.0.0  
**Branch:** `main`  
**Remote:** `https://github.com/azurebluezone/Zevo-VS-Code-extensions.git`

## Completed

- Initialized Git and pushed the project to the remote `main` branch. Latest implementation commit: `170ccd7732504da30bd704752d4808b56c205286` (`Require explicitly configured server endpoint`). The remote branch was verified to point at this commit.
- The extension requires an explicit `http://` or `https://` value in `zombiecoder.mission-barisal.serverUrl`; an empty/invalid value does not select a guessed endpoint.
- Removed automatic endpoint/transport fallback. HTTP redirects are not followed. Model/chat, metadata discovery, workspace registration and MCP calls use the configured server URL; MCP uses that server's `/mcp` endpoint, with no separate MCP URL.
- Aligned `package.json` and `package-lock.json` version at `2.0.0`; added the supplied repository URL and standardized documentation.
- Removed unused local diagrams/screenshots and redundant icon sizes; retained the manifest icon and the documentation needed for setup, development and troubleshooting.
- Added `src/models/modelDisplay.ts` and `src/models/modelInfoBuilder.ts` for the model modules imported by the provider.

## Verification completed on this checkout

- `npm test`: **437 passed, 0 failed**.
- `npm run test-compile`: passed.
- `npm run lint`: passed.
- `npm run esbuild`: passed.
- `npm run package`: passed; produced `zombiecoder-mission-barisal-2.0.0.vsix` (77 files, about 204 KB).
- `npm audit --omit=dev`: **0 production dependency vulnerabilities**.
- The full development-dependency audit still reports **2 moderate findings** involving `@vscode/vsce` / `minimatch`. npm's suggested fix requires a major downgrade of `@vscode/vsce`; no forced downgrade was applied.
- `git diff --check`: passed; local tree is clean after pushing.

## Remaining scope

Local verification and remote push are complete. Marketplace publication and end-to-end connectivity against a user's configured inference server were not performed in this environment.
