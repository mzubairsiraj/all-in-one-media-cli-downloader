import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { ProcessRunner } from '../../src/infrastructure/process-runner.js';

// Direct tests of the real streaming runner, spawning local Node scripts only
// (no network, no yt-dlp). The fake runner cannot prove this layer.
describe('ProcessRunner.runStreaming (real local child)', () => {
    const runner = new ProcessRunner();

    it('splits lines across chunks, handles CRLF and a partial final line', async () => {
        const lines: string[] = [];
        const result = await runner.runStreaming(
            process.execPath,
            [
                '-e',
                "process.stdout.write('one\\r\\ntw'); setTimeout(() => { process.stdout.write('o\\nthree'); }, 20);",
            ],
            { onStdoutLine: (line) => lines.push(line) },
        );
        assert.equal(result.success, true);
        assert.deepEqual(lines, ['one', 'two', 'three']);
    });

    it('keeps multi-byte UTF-8 intact across chunk boundaries', async () => {
        const lines: string[] = [];
        // Write an Urdu word one byte at a time to force split characters.
        const script =
            "const b = Buffer.from('ویڈیو.mp4\\n', 'utf8'); let i = 0;" +
            'const t = setInterval(() => { if (i >= b.length) { clearInterval(t); return; }' +
            ' process.stdout.write(b.subarray(i, i + 1)); i += 1; }, 2);';
        const result = await runner.runStreaming(process.execPath, ['-e', script], {
            onStdoutLine: (line) => lines.push(line),
        });
        assert.equal(result.success, true);
        assert.deepEqual(lines, ['ویڈیو.mp4']);
    });

    it('missing binary resolves as failure with the error in stderrTail (no throw)', async () => {
        const result = await runner.runStreaming('media-dl-definitely-not-a-binary-xyz', []);
        assert.equal(result.success, false);
        assert.equal(result.code, null);
        assert.match(result.stderrTail, /ENOENT/);
    });

    it('pre-aborted signal never spawns and reports cancelled', async () => {
        const controller = new AbortController();
        controller.abort();
        const result = await runner.runStreaming('media-dl-definitely-not-a-binary-xyz', [], {
            signal: controller.signal,
        });
        assert.equal(result.cancelled, true);
        assert.equal(result.success, false);
        assert.equal(result.stderrTail, ''); // proves nothing was spawned
    });

    it('abort stops a long-running child and reports cancelled', async () => {
        const controller = new AbortController();
        const promise = runner.runStreaming(
            process.execPath,
            ['-e', 'setInterval(() => {}, 1000);'],
            { signal: controller.signal },
        );
        setTimeout(() => controller.abort(), 50);
        const result = await promise;
        assert.equal(result.cancelled, true);
        assert.equal(result.success, false);
    });

    it('bounds the stderr tail to the last 20 lines', async () => {
        const result = await runner.runStreaming(process.execPath, [
            '-e',
            "for (let i = 1; i <= 30; i++) console.error('line ' + i); process.exit(1);",
        ]);
        assert.equal(result.success, false);
        const tailLines = result.stderrTail.split('\n');
        assert.equal(tailLines.length, 20);
        assert.equal(tailLines[0], 'line 11');
        assert.equal(tailLines[19], 'line 30');
    });
});
