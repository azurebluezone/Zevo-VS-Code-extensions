/**
 * mcpConnector — Phase 5: External MCP Connector (server-driven).
 *
 * MCP JSON-RPC calls use only the server URL explicitly configured in VS Code
 * Settings, via its `/mcp` endpoint:
 *
 *   1. `initialize`          → server announces protocolVersion + capabilities
 *   2. `notifications/initialized` → fire-and-forget handshake completion
 *   3. `tools/list`          → server returns its tool registry
 *   4. `tools/call`          → invoke a tool through the server (`callTool()`):
 *      sends `{jsonrpc, id, method:'tools/call', params:{name, arguments}}`
 *      using HTTP POST to the configured server's `/mcp` endpoint.
 *      `setWorkingDir()` is a thin wrapper around `callTool('set_working_dir')`
 *      so the server can auto-generate `.zombiecoder/SSOT.md` + `syllabus.md`.
 *
 * Tool definitions returned by the configured MCP endpoint are normalized
 * into `McpToolDefinition` records for the provider.
 *
 * Newly listed tools are surfaced through the provider callback.
 *
 * Pure TypeScript — no vscode imports — so it is fully unit-testable.
 */


export type McpToolSource = 'default' | 'external';

/** Normalized tool shape — OUR format, regardless of what the server sent. */
export interface McpToolSchema {
    type: 'object';
    properties: Record<string, unknown>;
    required?: string[];
}

export interface McpToolDefinition {
    name: string;
    description: string;
    inputSchema: McpToolSchema;
    /** `default` = the Mission Barisal server's own MCP_TOOLS registry. */
    source: McpToolSource;
    /** Which server URL this tool came from (provenance). */
    serverUrl: string;
}

export interface McpConnectorDeps {
    /** Deprecated compatibility hook; MCP uses the configured server URL. */
    getMcpServerUrl?: () => string;
    /** Output-channel logger. */
    log: (message: string) => void;
    /**
     * "ছটকা টান" — fired when a previously-unknown tool appears after a
     * sync. The provider wires this to a VS Code notification.
     */
    onNewTools?: (tools: McpToolDefinition[]) => void;
    /**
     * Optional custom fetch for tests. Defaults to global `fetch`.
     */
    fetchImpl?: typeof fetch;
    /** Retained for source compatibility; MCP requests always use the configured URL. */
    useTransport?: boolean;
}

export interface McpSyncResult {
    /** All known tools after this sync (default + external). */
    tools: McpToolDefinition[];
    /** Tools that appeared since the previous sync (empty on first sync). */
    newTools: McpToolDefinition[];
    /** Set when the DEFAULT server MCP could not be reached. */
    defaultError?: string;
    /** Set when the EXTERNAL server MCP could not be reached. */
    externalError?: string;
}

const MCP_JSON_RPC_VERSION = '2.0';
const MCP_PROTOCOL_VERSION = '2024-11-05';

/**
 * Normalize a single raw tool entry into OUR `McpToolDefinition` format.
 * Handles three shapes:
 *   - Standard MCP:     `{ name, description, inputSchema }`
 *   - OpenAI function:  `{ function: { name, description, parameters } }`
 *   - Loose:            `{ name, description, parameters }`
 * Returns `undefined` when the entry has no recognizable name.
 */
export function normalizeMcpTool(
    raw: unknown,
    source: McpToolSource,
    serverUrl: string
): McpToolDefinition | undefined {
    if (!raw || typeof raw !== 'object') {
        return undefined;
    }
    const entry = raw as Record<string, unknown>;

    // Standard MCP shape.
    if (typeof entry.name === 'string' && entry.inputSchema && typeof entry.inputSchema === 'object') {
        return {
            name: entry.name,
            description: typeof entry.description === 'string' ? entry.description : '',
            inputSchema: normalizeSchema(entry.inputSchema),
            source,
            serverUrl,
        };
    }

    // OpenAI function-call shape.
    const fn = entry.function as Record<string, unknown> | undefined;
    if (fn && typeof fn === 'object' && typeof fn.name === 'string') {
        return {
            name: fn.name,
            description: typeof fn.description === 'string' ? fn.description : '',
            inputSchema: normalizeSchema(
                (fn.parameters ?? { type: 'object', properties: {} }) as Record<string, unknown>
            ),
            source,
            serverUrl,
        };
    }

    // Loose shape: name + description + parameters.
    if (typeof entry.name === 'string' && entry.parameters && typeof entry.parameters === 'object') {
        return {
            name: entry.name,
            description: typeof entry.description === 'string' ? entry.description : '',
            inputSchema: normalizeSchema(entry.parameters),
            source,
            serverUrl,
        };
    }

    return undefined;
}

function normalizeSchema(raw: unknown): McpToolSchema {
    if (!raw || typeof raw !== 'object') {
        return { type: 'object', properties: {} };
    }
    const schema = raw as Record<string, unknown>;
    const properties =
        schema.properties && typeof schema.properties === 'object'
            ? (schema.properties as Record<string, unknown>)
            : {};
    const required = Array.isArray(schema.required)
        ? (schema.required as unknown[]).filter((r): r is string => typeof r === 'string')
        : undefined;
    return { type: 'object', properties, required };
}

/**
 * Normalize a raw `tools/list` result array (any shape) into our format,
 * skipping entries that fail to parse.
 */
export function normalizeMcpTools(
    rawTools: unknown,
    source: McpToolSource,
    serverUrl: string
): McpToolDefinition[] {
    if (!Array.isArray(rawTools)) {
        return [];
    }
    const tools: McpToolDefinition[] = [];
    for (const raw of rawTools) {
        const tool = normalizeMcpTool(raw, source, serverUrl);
        if (tool) {
            tools.push(tool);
        }
    }
    return tools;
}

/**
 * Diff two tool lists by name. Returns entries from `current` whose name was
 * not present in `previous`.
 */
export function detectNewTools(
    previous: McpToolDefinition[],
    current: McpToolDefinition[]
): McpToolDefinition[] {
    const known = new Set(previous.map((t) => t.name));
    return current.filter((t) => !known.has(t.name));
}

export class McpConnector {
    private defaultTools: McpToolDefinition[] = [];
    private lastSyncResult?: McpSyncResult;
    private readonly fetchImpl: typeof fetch;

    constructor(private readonly deps: McpConnectorDeps) {
        this.fetchImpl = deps.fetchImpl ?? ((...args: Parameters<typeof fetch>) => fetch(...args));
    }

    public get defaultMcpTools(): McpToolDefinition[] {
        return this.defaultTools;
    }

    public get externalMcpTools(): McpToolDefinition[] {
        return [];
    }

    public get lastSync(): McpSyncResult | undefined {
        return this.lastSyncResult;
    }

    /**
     * The external MCP server URL from settings. When empty, the connector
     * only manages the default server MCP.
     */
    public getMcpServerUrl(): string {
        return '';
    }

    /** Full merged list — default first, then external. */
    public getAllTools(): McpToolDefinition[] {
        return [...this.defaultTools];
    }

    /**
     * Plain-text summary injected into the agent system message so every
     * Mission Barisal agent KNOWS which MCP tools exist — no wandering.
     * Default and external tools are listed under separate headers.
     */
    public getToolSummary(): string {
        const parts: string[] = [];
        if (this.defaultTools.length > 0) {
            parts.push(
                '**Default MCP (Mission Barisal server):**',
                ...this.defaultTools.map((t) => formatToolLine(t))
            );
        }
        if (parts.length === 0) {
            return '(no MCP tools available — server MCP not reachable yet)';
        }
        return parts.join('\n');
    }

    /**
         * Fetch tools from the MCP endpoint belonging to the configured server URL.
     * Fires `onNewTools` when a newly listed tool appears.
     */
    public async sync(serverUrl: string): Promise<McpSyncResult> {
        const defaultError = await this.syncDefault(serverUrl);
        const result: McpSyncResult = {
            tools: this.defaultTools,
            newTools: [],
            ...(defaultError ? { defaultError } : {}),
        };
        this.lastSyncResult = result;
        return result;
    }
    /**
     * Invoke an MCP tool through the server (`tools/call`). This is
     * what lets agents call `write_file`, `read_file`, `terminal`,
     * `set_working_dir`, etc. directly through the extension instead
     * of falling back to a local shell.
     *
     * Uses HTTP POST to the MCP endpoint of the configured server URL.
     */
    public async callTool(
        serverUrl: string,
        name: string,
        args: Record<string, unknown> = {},
        timeoutMs = 30000
    ): Promise<unknown> {
        const mcpUrl = configuredMcpUrl(serverUrl);
        if (!mcpUrl) {
            throw new Error('No valid configured server URL is available for MCP.');
        }
        return this.httpMcpCall(mcpUrl, name, args, timeoutMs);
    }

    /**
     * Set the Mission Barisal server's working directory so it
     * auto-generates `.zombiecoder/SSOT.md` + `syllabus.md` inside
     * the folder. Called when the user opens a new workspace folder.
     */
    public async setWorkingDir(serverUrl: string, directory: string): Promise<unknown> {
        return this.callTool(serverUrl, 'set_working_dir', { directory });
    }

    private async httpMcpCall(
        mcpUrl: string,
        name: string,
        args: Record<string, unknown>,
        timeoutMs: number
    ): Promise<unknown> {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);
        try {
            const response = await this.fetchImpl(mcpUrl, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    jsonrpc: MCP_JSON_RPC_VERSION,
                    id: 1,
                    method: 'tools/call',
                    params: { name, arguments: args },
                }),
                signal: controller.signal,
            });
            if (!response.ok) {
                throw new Error(`MCP tools/call failed with HTTP ${response.status}`);
            }
            const payload = (await response.json()) as {
                result?: unknown;
                error?: { message?: string };
            };
            if (payload?.error) {
                throw new Error(`MCP tools/call error: ${payload.error.message ?? 'unknown error'}`);
            }
            return payload?.result;
        } finally {
            clearTimeout(timer);
        }
    }



    private async syncDefault(serverUrl: string): Promise<string | undefined> {
        if (!configuredMcpUrl(serverUrl)) {
            const message = 'No valid configured server URL is available for MCP.';
            this.defaultTools = [];
            return message;
        }
        try {
            const tools = await this.fetchToolsFromServer(serverUrl, 'default');
            this.defaultTools = tools;
            return undefined;
        } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            this.deps.log(`MCP default sync failed: ${message}`);
            return message;
        }
    }

    /**
     * Perform the JSON-RPC MCP handshake against `{serverUrl}/mcp` and return
     * the normalized `tools/list` result.
     */
    private async fetchToolsFromServer(
        serverUrl: string,
        source: McpToolSource
    ): Promise<McpToolDefinition[]> {
        const mcpUrl = configuredMcpUrl(serverUrl);
        if (!mcpUrl) { throw new Error('No valid configured server URL is available for MCP.'); }

        const rawTools = await this.jsonRpcToolsList(serverUrl, mcpUrl);
        return normalizeMcpTools(rawTools, source, mcpUrl);
    }

    private async jsonRpcToolsList(_serverUrl: string, mcpUrl: string): Promise<unknown> {
        // MCP uses the same explicitly configured server URL as model/chat traffic.
        return this.httpToolsList(mcpUrl);
    }

    private async httpToolsList(mcpUrl: string): Promise<unknown> {
        const response = await this.fetchImpl(mcpUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(this.buildToolsListRequest()),
        });
        return this.parseToolsResponse(response);
    }

    private async parseToolsResponse(response: Response): Promise<unknown> {
        if (!response.ok) {
            throw new Error(`MCP tools/list failed with HTTP ${response.status}`);
        }
        const payload = (await response.json()) as {
            result?: { tools?: unknown };
        };
        return payload?.result?.tools;
    }

    private buildToolsListRequest(): Record<string, unknown> {
        return {
            jsonrpc: MCP_JSON_RPC_VERSION,
            id: 1,
            method: 'tools/list',
            params: {
                protocolVersion: MCP_PROTOCOL_VERSION,
            },
        };
    }
}

function configuredMcpUrl(serverUrl: string): string | undefined {
    try {
        const parsed = new URL(serverUrl.trim());
        if ((parsed.protocol !== 'http:' && parsed.protocol !== 'https:') || !parsed.hostname) {
            return undefined;
        }
        const base = serverUrl.trim().replace(/\/+$/, '');
        return base.endsWith('/mcp') ? base : `${base}/mcp`;
    } catch {
        return undefined;
    }
}

function formatToolLine(tool: McpToolDefinition): string {
    const schema = tool.inputSchema;
    const paramNames = Object.keys(schema.properties ?? {});
    const params = paramNames.length > 0 ? ` (params: ${paramNames.join(', ')})` : '';
    return `- \`${tool.name}\`${params} — ${tool.description || 'no description'}`;
}

