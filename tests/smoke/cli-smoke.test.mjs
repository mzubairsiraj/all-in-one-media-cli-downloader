import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { describe, it } from 'node:test';

// Phase 0 smoke: the built entry point runs. Full CLI smoke lands in Phase 3.
describe('built CLI entry point', () => {
    it('runs dist/index.js without crashing', () => {
        const output = execFileSync(process.execPath, ['dist/index.js'], { encoding: 'utf8' });
        assert.match(output, /media-dl/);
    });
});
