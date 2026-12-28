import assert from 'node:assert/strict';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { buildDownloadPlan, OUTPUT_TEMPLATE } from '../../src/core/download/download-plan.js';
import type { DownloadOptions } from '../../src/core/download/download.types.js';

const base: DownloadOptions = {
    url: 'https://example.com/watch?v=1',
    quality: { kind: 'video', height: 1080 },
    container: 'mp4',
    audioFormat: 'mp3',
    outputDir: 'downloads',
    force: false,
    verbose: false,
    progress: true,
};

describe('buildDownloadPlan (golden)', () => {
    it('builds the full video argument array, URL last after --', () => {
        const plan = buildDownloadPlan(base);
        assert.deepEqual(plan.args, [
            '--ignore-config',
            '--no-playlist',
            '--newline',
            '--windows-filenames',
            '--no-overwrites',
            '-f',
            'bv*[height<=1080][ext=mp4]+ba[ext=m4a]/bv*[height<=1080]+ba/b[height<=1080]/b',
            '--merge-output-format',
            'mp4',
            '--progress-template',
            'download:MEDIA_DL_PROGRESS:%(progress._percent_str)s|%(progress._speed_str)s|%(progress._eta_str)s|%(progress.downloaded_bytes)s|%(progress.total_bytes)s|%(progress.total_bytes_estimate)s',
            '--progress-template',
            'postprocess:MEDIA_DL_POSTPROCESS:%(progress.status)s',
            '-o',
            join('downloads', OUTPUT_TEMPLATE),
            '--print',
            'after_move:MEDIA_DL_FILE:%(filepath)s',
            '--',
            'https://example.com/watch?v=1',
        ]);
    });

    it('audio plan extracts and converts at best VBR', () => {
        const plan = buildDownloadPlan({ ...base, quality: { kind: 'audio' } });
        assert.ok(plan.args.includes('-x'));
        assert.deepEqual(plan.args.slice(plan.args.indexOf('--audio-format')), [
            '--audio-format',
            'mp3',
            '--audio-quality',
            '0',
            '--progress-template',
            plan.args[plan.args.indexOf('--progress-template') + 1],
            '--progress-template',
            'postprocess:MEDIA_DL_POSTPROCESS:%(progress.status)s',
            '-o',
            join('downloads', OUTPUT_TEMPLATE),
            '--print',
            'after_move:MEDIA_DL_FILE:%(filepath)s',
            '--',
            base.url,
        ]);
        assert.ok(!plan.args.includes('--merge-output-format'));
    });

    it('audio-format best skips conversion quality flags', () => {
        const plan = buildDownloadPlan({
            ...base,
            quality: { kind: 'audio' },
            audioFormat: 'best',
        });
        assert.ok(!plan.args.includes('--audio-quality'));
    });

    it('force, verbose, no-progress and custom output variants', () => {
        const plan = buildDownloadPlan({
            ...base,
            force: true,
            verbose: true,
            progress: false,
            outputDir: join('some dir', 'out'),
            container: 'mkv',
        });
        assert.ok(plan.args.includes('--force-overwrites'));
        assert.ok(!plan.args.includes('--no-overwrites'));
        assert.ok(plan.args.includes('--verbose'));
        assert.ok(plan.args.includes('--no-progress'));
        assert.ok(!plan.args.includes('--progress-template'));
        assert.equal(plan.outputTemplate, join('some dir', 'out', OUTPUT_TEMPLATE));
        assert.equal(plan.args[plan.args.indexOf('--merge-output-format') + 1], 'mkv');
    });

    it('never emits arbitrary passthrough or shell constructs', () => {
        const plan = buildDownloadPlan(base);
        assert.ok(!plan.args.some((arg) => arg === '--exec' || arg.includes(';')));
    });
});

describe('buildDownloadPlan hardening', () => {
    it('escapes % in the output directory', () => {
        const plan = buildDownloadPlan({ ...base, outputDir: '100% videos' });
        assert.equal(plan.outputTemplate, join('100%% videos', OUTPUT_TEMPLATE));
    });
});
