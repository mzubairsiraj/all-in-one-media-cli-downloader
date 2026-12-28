#!/usr/bin/env node
/**
 * Local CI gate (no GitHub Actions — quota exhausted). Run via `pnpm run ci:local`
 * (bare `pnpm ci` is pnpm's own clean-install builtin and would skip the gate).
 * Runs: install (frozen, no lifecycle scripts) -> typecheck -> typecheck:tests
 * -> lint -> format:check -> unit+integration tests -> build -> smoke tests.
 * Fail-fast. Set MEDIA_DL_CI_SKIP_INSTALL=1 when dependencies are already
 * installed (e.g. inside the sandbox, which has no network).
 * Set MEDIA_DL_PNPM to override the pnpm binary path.
 */
import { spawnSync } from 'node:child_process';

const isWindows = process.platform === 'win32';
const pnpm = process.env.MEDIA_DL_PNPM ?? (isWindows ? 'pnpm.cmd' : 'pnpm');

function run(label, args) {
    console.log(`\n=== CI: ${label} ===`);
    const result = spawnSync(pnpm, args, {
        stdio: 'inherit',
        // pnpm.cmd on Windows must go through a shell; args here are fixed.
        shell: isWindows && pnpm.endsWith('.cmd'),
    });
    if (result.error) {
        console.error(`CI step "${label}" could not start: ${result.error.message}`);
        process.exit(1);
    }
    if (result.status !== 0) {
        console.error(`CI step "${label}" failed with exit code ${result.status}.`);
        process.exit(result.status ?? 1);
    }
}

if (process.env.MEDIA_DL_CI_SKIP_INSTALL !== '1') {
    run('install', ['install', '--frozen-lockfile', '--ignore-scripts']);
}
run('typecheck', ['run', 'typecheck']);
run('typecheck:tests', ['run', 'typecheck:tests']);
run('lint', ['run', 'lint']);
run('format:check', ['run', 'format:check']);
run('test (unit + integration)', ['run', 'test']);
run('build', ['run', 'build']);
run('smoke tests', ['run', 'test:smoke']);

console.log('\nCI: all steps passed.');
