import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { describe, it } from 'node:test';

// Smoke tests against the built dist/. No network: every case fails or
// reports before any download/metadata call, via invalid URLs and
// MEDIA_DL_*_PATH overrides pointing at nonexistent binaries.
function run(args, env = {}) {
    return spawnSync(process.execPath, ['dist/index.js', ...args], {
        encoding: 'utf8',
        env: { ...process.env, ...env },
    });
}

const missingDeps = {
    MEDIA_DL_YTDLP_PATH: 'media-dl-no-such-yt-dlp',
    MEDIA_DL_FFMPEG_PATH: 'media-dl-no-such-ffmpeg',
};

describe('built CLI (dist/index.js)', () => {
    it('--help shows commands, flags and examples', () => {
        const result = run(['--help']);
        assert.equal(result.status, 0);
        assert.match(result.stdout, /media-dl/);
        assert.match(result.stdout, /doctor/);
        assert.match(result.stdout, /Examples:/);
    });

    it('--version prints 0.1.0', () => {
        const result = run(['--version']);
        assert.equal(result.status, 0);
        assert.match(result.stdout, /0\.1\.0/);
    });

    it('download --help shows download flags', () => {
        const result = run(['download', '--help']);
        assert.equal(result.status, 0);
        assert.match(result.stdout, /--quality/);
        assert.match(result.stdout, /--container/);
    });

    it('invalid URL exits 1 without touching the network', () => {
        const result = run(['not-a-url', '-y']);
        assert.equal(result.status, 1);
        assert.match(result.stderr, /Invalid URL/);
    });

    it('missing dependencies exit 2 with install hints', () => {
        const result = run(['https://example.com/v', '-y'], missingDeps);
        assert.equal(result.status, 2);
        assert.match(result.stderr, /Missing required dependencies/);
        assert.match(result.stderr, /yt-dlp/);
    });

    it('doctor reports missing dependencies and exits 2', () => {
        const result = run(['doctor'], missingDeps);
        assert.equal(result.status, 2);
        assert.match(result.stdout, /not ready/);
        assert.match(result.stdout, /Install:/);
    });

    it('flags-first download reaches the dependency gate (exit 2)', () => {
        const result = run(['-q', '720', '-y', 'https://example.com/v'], missingDeps);
        assert.equal(result.status, 2);
    });

    it('formats with missing dependencies exits 2', () => {
        const result = run(['formats', 'https://example.com/v'], missingDeps);
        assert.equal(result.status, 2);
        assert.match(result.stderr, /Missing required dependencies/);
    });

    it('info with invalid URL exits 1; unknown flag exits 1', () => {
        assert.equal(run(['info', 'nope']).status, 1);
        assert.equal(run(['https://example.com/v', '--bogus-flag']).status, 1);
    });
});
