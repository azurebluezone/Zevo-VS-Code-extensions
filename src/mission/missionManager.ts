/**
 * MissionManager — maintains extension-owned ZombieCoder workspace context.
 *
 * It creates local SSOT/syllabus/memory files, watches project changes, and
 * exposes bounded context to the request builder.
 */

import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import { SsotManager } from './ssotManager';
import { WorkspaceWatcher } from './workspaceWatcher';
import { FootprintScanner } from './footprintScanner';
import { MemoryManager } from './memoryManager';

export interface MissionContext {
    workspaceRoot: string;
    ssot: string;
    syllabus: string;
    memorySummary: string;
    /**
     * Plain-text list of tools returned by the configured MCP endpoint.
     * Injected into the system message so the model knows the available tools
     * instead of wandering.
     */
    mcpTools: string;
}

export interface MissionManagerDeps {
    /**
     * Resolve the current MCP tool summary. Provided by the gateway provider
     * so MissionManager stays decoupled from the McpConnector.
     */
    getMcpTools?: () => string;
}

export class MissionManager implements vscode.Disposable {
    private readonly ssot: SsotManager;
    private readonly watcher: WorkspaceWatcher;
    private readonly footprint: FootprintScanner;
    private readonly memory: MemoryManager;
    private readonly log: (message: string) => void;
    private readonly deps: MissionManagerDeps;
    private initialized = false;

    constructor(
        context: vscode.ExtensionContext,
        log: (message: string) => void,
        deps?: MissionManagerDeps
    ) {
        this.log = log;
        this.deps = deps ?? {};
        const workspaceRoot =
            vscode.workspace.workspaceFolders?.[0]?.uri.fsPath ?? context.extensionUri.fsPath;
        this.ssot = new SsotManager(workspaceRoot, log);
        this.watcher = new WorkspaceWatcher(this.ssot, log, () => {
            // New directory/file detected → refresh the workspace footprint so
            // the syllabus's "WORKSPACE FOOTPRINT" section stays current.
            try {
                const footprint = this.footprint.scan();
                this.footprint.updateSyllabus(footprint);
                this.log(
                    `Footprint updated after new files/dirs (${footprint.languages.length} language(s))`
                );
            } catch (error) {
                this.log(
                    `Footprint update failed: ${error instanceof Error ? error.message : String(error)}`
                );
            }
        });
        this.footprint = new FootprintScanner(workspaceRoot, log);
        this.memory = new MemoryManager(workspaceRoot, log);
    }

    public get workspaceRoot(): string {
        return this.ssot.rootDir;
    }
    /**
     * Create `.zombiecoder/` (SSOT + syllabus + memory) client-side. Runs once
     * per extension activation. No user permission prompt on first run.
     */
    public ensureMissionFiles(): void {
        if (this.initialized) {
            return;
        }
        this.initialized = true;

        try {
            this.memory.ensureDirs();
            const ssotContent = this.ssot.regenerate();
            const footprint = this.footprint.scan();
            this.footprint.updateSyllabus(footprint);
            this.watcher.start();

            this.log(
                `Mission files ensured: SSOT (${ssotContent.length} chars), ${footprint.languages.length} language(s) detected`
            );
        } catch (error) {
            this.log(
                `Mission init failed: ${error instanceof Error ? error.message : String(error)}`
            );
        }
    }

    /**
     * Resolve the workspace folder the user is CURRENTLY working in:
     * the folder of the active text editor (multi-root aware), falling back
     * to the primary workspace root. This makes chat context follow the
     * active project instead of always using folder[0].
     */
    private resolveActiveWorkspaceRoot(): string {
        const folders = vscode.workspace.workspaceFolders ?? [];
        if (folders.length <= 1) {
            return this.workspaceRoot;
        }
        const editor = vscode.window.activeTextEditor;
        if (editor) {
            const folder = vscode.workspace.getWorkspaceFolder(editor.document.uri);
            if (folder) {
                return folder.uri.fsPath;
            }
        }
        return this.workspaceRoot;
    }

    /** Assemble the context block injected as the clean system message. */
    public getMissionContext(): MissionContext {
        // Multi-root aware: use the ACTIVE editor's folder so context follows
        // whichever project the user is actually working on.
        const activeRoot = this.resolveActiveWorkspaceRoot();

        let syllabus = '';
        try {
            const syllabusPath = path.join(
                activeRoot,
                '.zombiecoder',
                'agents',
                'syllabus.md'
            );
            if (fs.existsSync(syllabusPath)) {
                syllabus = fs.readFileSync(syllabusPath, 'utf8');
            }
        } catch {
            syllabus = '';
        }

        let ssot = '';
        try {
            const ssotPath = path.join(activeRoot, '.zombiecoder', 'SSOT.md');
            if (fs.existsSync(ssotPath)) {
                ssot = fs.readFileSync(ssotPath, 'utf8');
            }
        } catch {
            ssot = '';
        }

        let memorySummary = '(no session memory yet)';
        try {
            const memPath = path.join(
                activeRoot,
                '.zombiecoder',
                'agents',
                'memory.json'
            );
            if (fs.existsSync(memPath)) {
                const parsed = JSON.parse(fs.readFileSync(memPath, 'utf8')) as {
                    entries?: Array<{ timestamp?: string; agent?: string; summary?: string }>;
                };
                const entries = Array.isArray(parsed.entries) ? parsed.entries : [];
                if (entries.length > 0) {
                    memorySummary = entries
                        .slice(-3)
                        .map(
                            (entry) =>
                                `- [${entry.timestamp ?? ''}] ${entry.agent ?? ''}: ${entry.summary ?? ''}`
                        )
                        .join('\n');
                }
            }
        } catch {
            memorySummary = '(no session memory yet)';
        }

        return {
            workspaceRoot: activeRoot,
            ssot,
            syllabus,
            memorySummary,
            mcpTools: this.deps.getMcpTools?.() ?? '(MCP tools not synced yet)',
        };
    }

    /**
     * Append a memory entry after a successful chat request.
     * This ensures memory.json is populated even when the model can't call tools.
     */
    public appendMemoryEntry(agent: string, summary: string): void {
        try {
            const activeRoot = this.resolveActiveWorkspaceRoot();
            const memPath = path.join(
                activeRoot,
                '.zombiecoder',
                'agents',
                'memory.json'
            );

            // Read existing memory or create default
            let memory: Record<string, unknown> = {
                current_session: { id: null, started_at: null, message_count: 0, summary: null },
                recent_context: [],
                session_index: { last_accessed: null, total_sessions: 0, total_archived: 0 },
                entries: [],
            };

            if (fs.existsSync(memPath)) {
                try {
                    const raw = fs.readFileSync(memPath, 'utf8');
                    const parsed = JSON.parse(raw) as Record<string, unknown>;
                    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
                        memory = { ...memory, ...parsed };
                    }
                } catch {
                    // fall back to defaults
                }
            }

            const entries = Array.isArray(memory.entries) ? memory.entries : [];
            entries.push({
                timestamp: new Date().toISOString(),
                agent,
                summary,
            });

            // Keep only last 50 entries to prevent file bloat
            memory.entries = entries.slice(-50);

            // Update session index
            const sessionIndex = memory.session_index as Record<string, unknown>;
            if (sessionIndex) {
                sessionIndex.last_accessed = new Date().toISOString();
                sessionIndex.total_sessions = ((sessionIndex.total_sessions as number) || 0) + 1;
            }

            fs.mkdirSync(path.dirname(memPath), { recursive: true });
            fs.writeFileSync(memPath, JSON.stringify(memory, null, 2), 'utf8');
        } catch (error) {
            this.log(
                `Memory append failed: ${error instanceof Error ? error.message : String(error)}`
            );
        }
    }

    public dispose(): void {
        this.watcher.dispose();
    }
}
