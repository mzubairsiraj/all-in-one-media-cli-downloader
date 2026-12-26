import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { parseQuality } from '../../src/cli/quality.js';
import {
    defaultQualityIndex,
    isStaleYtDlpVersion,
    qualityChoiceLabel,
    renderDoctor,
    renderFormats,
    renderInfo,
} from '../../src/cli/views.js';
import { MediaFormatOptionBuilder } from '../../src/core/media/media-format-option.builder.js';
import { YtDlpMediaSchema } from '../../src/infrastructure/yt-dlp/yt-dlp.schema.js';
import { MediaMapper } from '../../src/mappers/media.mapper.js';

const fixture = JSON.parse(
    readFileSync(new URL('../fixtures/yt-dlp-media.json', import.meta.url), 'utf8'),
) as unknown;
const info = MediaMapper.toMediaInfo(YtDlpMediaSchema.parse(fixture));
const options = MediaFormatOptionBuilder.build(info.formats);

describe('parseQuality', () => {
    it('parses best, heights and audio', () => {
        assert.deepEqual(parseQuality('best'), { kind: 'video', height: null });
        assert.deepEqual(parseQuality('1080'), { kind: 'video', height: 1080 });
        assert.deepEqual(parseQuality('720p'), { kind: 'video', height: 720 });
        assert.deepEqual(parseQuality('audio'), { kind: 'audio' });
    });

    it('rejects junk', () => {
        for (const bad of ['4k', '1080x', '0', '99999', '']) {
            assert.throws(() => parseQuality(bad), /Invalid quality/, bad);
        }
    });
});

describe('views', () => {
    it('picker label adds best audio size to video approx', () => {
        // 1080p video 50 MB + best audio 3 MB = ~53 MB.
        assert.equal(qualityChoiceLabel(options[0]!, info), '1080p (~53 MB)');
        assert.equal(qualityChoiceLabel(options[3]!, info), 'Audio Only (~3 MB)');
    });

    it('default picker index is highest at or below 1080p', () => {
        assert.equal(defaultQualityIndex(options), 0);
        const with4k = MediaFormatOptionBuilder.build([
            ...info.formats,
            { ...info.formats[0]!, id: '313', height: 2160, width: 3840 },
        ]);
        assert.equal(with4k[0]?.label, '2160p');
        assert.equal(defaultQualityIndex(with4k), 1); // 1080p
    });

    it('renders info and formats', () => {
        assert.match(renderInfo(info), /Test Video/);
        assert.match(renderInfo(info), /3:32/);
        const formats = renderFormats(info, options);
        assert.match(formats, /Quality options:/);
        assert.match(formats, /Audio Only/);
        assert.match(formats, /\[137\]/);
    });

    it('doctor renders hints and stale yt-dlp warning', () => {
        const missing = renderDoctor(
            {
                ready: false,
                dependencies: [
                    { name: 'yt-dlp', isAvailable: false, version: null },
                    { name: 'ffmpeg', isAvailable: true, version: '7.1' },
                ],
            },
            'win32',
        );
        assert.match(missing, /winget install yt-dlp\.yt-dlp/);
        assert.match(missing, /not ready/);

        const stale = renderDoctor(
            {
                ready: true,
                dependencies: [
                    { name: 'yt-dlp', isAvailable: true, version: '2024.01.01' },
                    { name: 'ffmpeg', isAvailable: true, version: '7.1' },
                ],
            },
            'linux',
            new Date('2026-12-27T00:00:00Z'),
        );
        assert.match(stale, /old/);
        assert.equal(isStaleYtDlpVersion('2026.12.01', new Date('2026-12-27T00:00:00Z')), false);
        assert.equal(isStaleYtDlpVersion('nightly', new Date()), false);
    });

    it('VERSION stays in sync with package.json', async () => {
        const { VERSION } = await import('../../src/version.js');
        const pkg = JSON.parse(
            readFileSync(new URL('../../package.json', import.meta.url), 'utf8'),
        ) as { version: string };
        assert.equal(VERSION, pkg.version);
        assert.equal(VERSION, '0.1.0');
    });
});
