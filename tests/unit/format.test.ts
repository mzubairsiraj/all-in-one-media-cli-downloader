import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { formatBytes, formatDuration } from '../../src/core/format.js';

describe('formatBytes / formatDuration', () => {
    it('formats sizes', () => {
        assert.equal(formatBytes(null), 'unknown size');
        assert.equal(formatBytes(512), '512 B');
        assert.equal(formatBytes(1536), '1.5 KB');
        assert.equal(formatBytes(52_428_800), '50 MB');
        assert.equal(formatBytes(2_147_483_648), '2 GB');
    });

    it('formats durations', () => {
        assert.equal(formatDuration(null), 'unknown duration');
        assert.equal(formatDuration(0), '0:00');
        assert.equal(formatDuration(212), '3:32');
        assert.equal(formatDuration(3725), '1:02:05');
    });
});
