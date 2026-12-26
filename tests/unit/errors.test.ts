import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
    CancelledError,
    InvalidUrlError,
    mapYtDlpError,
    MediaDlError,
    MissingDependencyError,
    validateUrl,
} from '../../src/core/download/errors.js';

describe('validateUrl', () => {
    it('accepts http(s) URLs', () => {
        assert.equal(validateUrl('https://example.com/v'), 'https://example.com/v');
        assert.equal(validateUrl(' http://example.com/v '), 'http://example.com/v');
    });

    it('rejects non-URLs, other schemes and flag-like input', () => {
        for (const bad of [
            'not a url',
            'ftp://example.com/f',
            '--exec=calc',
            'javascript:alert(1)',
        ]) {
            assert.throws(() => validateUrl(bad), InvalidUrlError, bad);
        }
    });

    it('rejects embedded credentials', () => {
        assert.throws(() => validateUrl('https://user:secret@example.com/v'), MediaDlError);
    });
});

describe('mapYtDlpError', () => {
    const cases: [string, RegExp][] = [
        ['ERROR: Private video. Sign in if you have been granted access', /private/i],
        ['ERROR: Sign in to confirm your age', /sign-in or age/i],
        ['ERROR: Unsupported URL: https://example.com', /not supported/i],
        ['ERROR: Video unavailable', /unavailable/i],
        ['ERROR: Requested format is not available', /not available/i],
        ['[download] file.mp4 has already been downloaded', /already exists/i],
        ['ERROR: No space left on device', /disk space/i],
        ['ERROR: HTTP Error 403: Forbidden', /403/],
        ['ERROR: Unable to download webpage: Connection reset', /Network problem/i],
        ['ERROR: Something completely new broke', /Something completely new broke/],
        ['', /--verbose/],
    ];
    for (const [stderr, expected] of cases) {
        it(`maps: ${stderr.slice(0, 50) || '(empty)'}`, () => {
            const error = mapYtDlpError(stderr);
            assert.match(error.message, expected);
            assert.equal(error.exitCode, 1);
        });
    }
});

describe('typed errors carry the exit-code contract', () => {
    it('missing dependency is exit 2 with per-OS install hints', () => {
        const error = new MissingDependencyError(
            [{ name: 'yt-dlp', isAvailable: false, version: null }],
            'win32',
        );
        assert.equal(error.exitCode, 2);
        assert.match(error.message, /winget install yt-dlp\.yt-dlp/);
        const mac = new MissingDependencyError(
            [{ name: 'ffmpeg', isAvailable: false, version: null }],
            'darwin',
        );
        assert.match(mac.message, /brew install ffmpeg/);
    });

    it('cancelled is exit 130', () => {
        assert.equal(new CancelledError().exitCode, 130);
    });
});
