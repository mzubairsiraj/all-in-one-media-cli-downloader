import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { parseDownloadLine } from '../../src/core/download/progress.parser.js';

describe('parseDownloadLine', () => {
    it('parses a full progress line', () => {
        const event = parseDownloadLine(
            'MEDIA_DL_PROGRESS: 45.3%|1.23MiB/s|00:42|4750000|10485760|NA',
        );
        assert.deepEqual(event, {
            type: 'progress',
            progress: {
                percent: 45.3,
                speed: '1.23MiB/s',
                eta: '00:42',
                downloadedBytes: 4750000,
                totalBytes: 10485760,
            },
        });
    });

    it('handles NA fields and falls back to the size estimate', () => {
        const event = parseDownloadLine('MEDIA_DL_PROGRESS:NA|NA|NA|1000|NA|4000');
        assert.equal(event?.type, 'progress');
        if (event?.type === 'progress') {
            assert.equal(event.progress.percent, 25); // derived from bytes
            assert.equal(event.progress.speed, null);
            assert.equal(event.progress.eta, null);
            assert.equal(event.progress.totalBytes, 4000);
        }
    });

    it('parses postprocess and final-file lines, including paths with spaces', () => {
        assert.deepEqual(parseDownloadLine('MEDIA_DL_POSTPROCESS:started'), {
            type: 'postprocess',
            status: 'started',
        });
        assert.deepEqual(parseDownloadLine('MEDIA_DL_FILE:C:\\My Videos\\Test [abc].mp4'), {
            type: 'file',
            path: 'C:\\My Videos\\Test [abc].mp4',
        });
    });

    it('returns null for unrelated or malformed lines instead of crashing', () => {
        assert.equal(parseDownloadLine('[download] Destination: file.mp4'), null);
        assert.equal(parseDownloadLine(''), null);
        assert.equal(parseDownloadLine('MEDIA_DL_FILE:'), null);
        const weird = parseDownloadLine('MEDIA_DL_PROGRESS:garbage');
        assert.equal(weird?.type, 'progress');
    });
});
