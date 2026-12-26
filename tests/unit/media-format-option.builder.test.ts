import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { MediaFormatOptionBuilder } from '../../src/core/media/media-format-option.builder.js';
import { MediaMapper } from '../../src/mappers/media.mapper.js';
import { YtDlpMediaSchema } from '../../src/infrastructure/yt-dlp/yt-dlp.schema.js';

const fixture = JSON.parse(
    readFileSync(new URL('../fixtures/yt-dlp-media.json', import.meta.url), 'utf8'),
) as unknown;
const formats = MediaMapper.toMediaInfo(YtDlpMediaSchema.parse(fixture)).formats;

describe('MediaFormatOptionBuilder', () => {
    it('groups video by height descending and appends Audio Only', () => {
        const options = MediaFormatOptionBuilder.build(formats);
        assert.deepEqual(
            options.map((option) => option.label),
            ['1080p', '720p', '360p', 'Audio Only'],
        );
        assert.equal(options[0]?.formats.length, 2);
        assert.equal(options[0]?.approxFileSize, 52428800);
        assert.equal(options[1]?.approxFileSize, null);
        const audio = options[3];
        assert.equal(audio?.kind, 'audio');
        assert.equal(audio?.height, null);
        assert.equal(audio?.formats.length, 2);
    });

    it('returns no audio option when there is no audio-only format', () => {
        const videoOnly = formats.filter((format) => format.audioCodec === 'none');
        const options = MediaFormatOptionBuilder.build(videoOnly);
        assert.ok(options.every((option) => option.kind === 'video'));
    });

    it('handles an empty format list', () => {
        assert.deepEqual(MediaFormatOptionBuilder.build([]), []);
    });
});
