import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { buildMissionSystemMessage, buildSystemMessage } from '../contextBuilder';
import { MissionContext } from '../missionManager';

function makeContext(overrides?: Partial<MissionContext>): MissionContext {
    return {
        workspaceRoot: '/tmp/ws',
        ssot: '# SSOT\nproject: demo',
        syllabus: '# Syllabus\nrules here',
        memorySummary: '- [2026-08-05] agent: summary',
        mcpTools: '**Configured server MCP:**\n- `read_file` — Read a file',
        ...overrides,
    };
}

describe('contextBuilder — ZombieCoder workspace context', () => {
    test('system message identifies ZombieCoder and the configured backend role', () => {
        const message = buildMissionSystemMessage(makeContext());
        assert.ok(message.includes('ZombieCoder Dev Agent'));
        assert.ok(message.includes('Mission Barisal কেবল configured OpenAI-compatible inference backend'));
        assert.ok(!message.includes('Mission Barisal agent'));
    });

    test('shares only the workspace folder name with bounded project context', () => {
        const message = buildMissionSystemMessage(makeContext({ workspaceRoot: '/private/home/alice/project-x' }));
        assert.ok(message.includes('Workspace: project-x'));
        assert.ok(!message.includes('/private/home/alice'));
    });

    test('redacts absolute workspace paths from generated context files', () => {
        const message = buildMissionSystemMessage(makeContext({
            workspaceRoot: '/private/home/alice/project-x',
            ssot: 'Project root: /private/home/alice/project-x',
        }));
        assert.ok(message.includes('Workspace: project-x'));
        assert.ok(message.includes('Project root: project-x'));
        assert.ok(!message.includes('/private/home/alice'));
    });

    test('system message includes bounded extension-owned project context and MCP tools', () => {
        const message = buildMissionSystemMessage(makeContext());
        assert.ok(message.includes('## WORKSPACE CONTEXT'));
        assert.ok(message.includes('## SSOT'));
        assert.ok(message.includes('project: demo'));
        assert.ok(message.includes('## Syllabus'));
        assert.ok(message.includes('## Recent Memory'));
        assert.ok(message.includes('## Available MCP Tools'));
        assert.ok(message.includes('read_file'));
    });

    test('large local context sections are bounded', () => {
        const message = buildMissionSystemMessage(makeContext({ ssot: 'x'.repeat(20_000) }));
        assert.ok(message.includes('[Context truncated by ZombieCoder]'));
        assert.ok(message.length < 30_000);
    });

    test('buildSystemMessage returns undefined without a mission context', () => {
        assert.equal(buildSystemMessage(undefined), undefined);
    });

    test('buildSystemMessage wraps the message as a system role', () => {
        const msg = buildSystemMessage(makeContext());
        assert.ok(msg);
        assert.equal(msg?.role, 'system');
        assert.equal(typeof msg?.content, 'string');
        assert.ok(String(msg?.content).includes('ZombieCoder Dev Agent'));
    });

    test('custom persona is used when provided', () => {
        const msg = buildSystemMessage(makeContext(), { persona: 'Custom agent persona' });
        assert.ok(msg);
        assert.ok(String(msg?.content).includes('Custom agent persona'));
    });
});
