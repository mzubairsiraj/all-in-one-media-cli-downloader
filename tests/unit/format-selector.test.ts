import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { buildFormatSelector } from '../../src/core/download/format-selector.js';

describe('buildFormatSelector (golden)', () => {
    it('mp4 prefers mp4+m4a streams at or below the chosen height', () => {
        assert.equal(
            buildFormatSelector({ kind: 'video', height: 1080 }, 'mp4'),
            'bv*[height<=1080][ext=mp4]+ba[ext=m4a]/bv*[height<=1080]+ba/b[height<=1080]/b',
        );
        assert.equal(
            buildFormatSelector({ kind: 'video', height: 360 }, 'mp4'),
            'bv*[height<=360][ext=mp4]+ba[ext=m4a]/bv*[height<=360]+ba/b[height<=360]/b',
        );
    });

    it('best quality drops the height filter', () => {
        assert.equal(
            buildFormatSelector({ kind: 'video', height: null }, 'mp4'),
            'bv*[ext=mp4]+ba[ext=m4a]/bv*+ba/b',
        );
        assert.equal(buildFormatSelector({ kind: 'video', height: null }, 'mkv'), 'bv*+ba/b');
    });

    it('webm prefers webm streams; mkv takes anything', () => {
        assert.equal(
            buildFormatSelector({ kind: 'video', height: 720 }, 'webm'),
            'bv*[height<=720][ext=webm]+ba[ext=webm]/bv*[height<=720]+ba/b[height<=720]/b',
        );
        assert.equal(
            buildFormatSelector({ kind: 'video', height: 2160 }, 'mkv'),
            'bv*[height<=2160]+ba/b[height<=2160]/b',
        );
    });

    it('audio picks best audio with a combined-file fallback', () => {
        assert.equal(buildFormatSelector({ kind: 'audio' }, 'mp4'), 'ba/b');
        assert.equal(buildFormatSelector({ kind: 'audio' }, 'mkv'), 'ba/b');
    });
});
