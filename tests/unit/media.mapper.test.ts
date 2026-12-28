import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { MediaMapper } from '../../src/mappers/media.mapper.js';
import { YtDlpMediaSchema } from '../../src/infrastructure/yt-dlp/yt-dlp.schema.js';

const fixture = JSON.parse(
    readFileSync(new URL('../fixtures/yt-dlp-media.json', import.meta.url), 'utf8'),
) as unknown;

describe('YtDlpMediaSchema + MediaMapper', () => {
    it('parses the committed fixture and maps it', () => {
        const parsed = YtDlpMediaSchema.parse(fixture);
        const info = MediaMapper.toMediaInfo(parsed);

        assert.equal(info.id, 'testvid001');
        assert.equal(info.duration, 212);
        assert.equal(info.creator, 'Test Channel');
        assert.equal(info.formats.length, 7);

        const hd = info.formats[0];
        assert.equal(hd?.fileSize, 52428800);
        assert.equal(hd?.totalBitrate, 2500.5);
        assert.equal(hd?.audioBitrate, null);
        assert.equal(info.formats[4]?.audioBitrate, 128);
    });

    it('unknown file size maps to null, never 0; approx size is used', () => {
        const info = MediaMapper.toMediaInfo(YtDlpMediaSchema.parse(fixture));
        assert.equal(info.formats[1]?.fileSize, 41943040); // filesize_approx
        assert.equal(info.formats[2]?.fileSize, null); // both missing
    });

    it('a real duration of 0 stays 0', () => {
        const info = MediaMapper.toMediaInfo(
            YtDlpMediaSchema.parse({ id: 'x', title: 't', duration: 0, formats: [] }),
        );
        assert.equal(info.duration, 0);
    });

    it('missing formats default to an empty list', () => {
        const info = MediaMapper.toMediaInfo(YtDlpMediaSchema.parse({ id: 'x', title: 't' }));
        assert.deepEqual(info.formats, []);
        assert.equal(info.url, null);
        assert.equal(info.creator, null);
    });
});
