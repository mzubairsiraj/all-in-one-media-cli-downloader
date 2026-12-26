import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { MediaFormatClassifier } from '../../src/core/media/media-format.classifier.js';
import type { MediaFormat } from '../../src/types/media.types.js';

function format(overrides: Partial<MediaFormat>): MediaFormat {
    return {
        id: '1',
        extension: 'mp4',
        width: 1920,
        height: 1080,
        fps: 30,
        videoCodec: 'avc1',
        audioCodec: 'mp4a',
        fileSize: null,
        audioBitrate: null,
        totalBitrate: null,
        ...overrides,
    };
}

describe('MediaFormatClassifier', () => {
    it('classifies video+audio, video-only, audio-only and unknown', () => {
        assert.equal(MediaFormatClassifier.getKind(format({})), 'video-audio');
        assert.equal(MediaFormatClassifier.getKind(format({ audioCodec: 'none' })), 'video-only');
        assert.equal(MediaFormatClassifier.getKind(format({ videoCodec: 'none' })), 'audio-only');
        assert.equal(
            MediaFormatClassifier.getKind(format({ videoCodec: 'none', audioCodec: 'none' })),
            'unknown',
        );
        assert.equal(
            MediaFormatClassifier.getKind(format({ videoCodec: '', audioCodec: '' })),
            'unknown',
        );
    });

    it('builds resolution strings with fallbacks', () => {
        assert.equal(MediaFormatClassifier.getResolution(format({})), '1920x1080');
        assert.equal(MediaFormatClassifier.getResolution(format({ height: null })), '1920x?');
        assert.equal(MediaFormatClassifier.getResolution(format({ width: null })), '?x1080');
        assert.equal(
            MediaFormatClassifier.getResolution(format({ width: null, height: null })),
            'N/A',
        );
    });

    it('builds labels', () => {
        assert.equal(MediaFormatClassifier.getLabel(format({})), 'MP4 | 1920x1080 | Video + Audio');
        assert.equal(
            MediaFormatClassifier.getLabel(format({ audioCodec: 'none' })),
            'MP4 | 1920x1080 | Video Only',
        );
        assert.equal(
            MediaFormatClassifier.getLabel(
                format({ videoCodec: 'none', extension: 'm4a', width: null, height: null }),
            ),
            'M4A | Audio Only',
        );
    });
});
