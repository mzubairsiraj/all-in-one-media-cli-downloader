import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { DependencyChecker } from '../../src/infrastructure/dependency-checker/dependency-checker.service.js';
import { FfmpegService } from '../../src/infrastructure/ffmpeg/ffmpeg.service.js';
import { YtDlpService } from '../../src/infrastructure/yt-dlp/yt-dlp.service.js';
import { FakeProcessRunner, failResult, okResult } from '../helpers/fake-process-runner.js';

function checker(runner: FakeProcessRunner): DependencyChecker {
    return new DependencyChecker(
        new YtDlpService(runner, 'yt-dlp'),
        new FfmpegService(runner, 'ffmpeg'),
    );
}

describe('DependencyChecker (fake runner, no network)', () => {
    it('reports ready with normalized versions', async () => {
        const runner = new FakeProcessRunner().onRun((command) =>
            command === 'yt-dlp'
                ? okResult('2026.01.01')
                : okResult('ffmpeg version 7.1.1 Copyright (c) the FFmpeg developers'),
        );
        const result = await checker(runner).checkAll();
        assert.equal(result.ready, true);
        assert.deepEqual(
            result.dependencies.map((d) => [d.name, d.version]),
            [
                ['yt-dlp', '2026.01.01'],
                ['ffmpeg', '7.1.1'],
            ],
        );
    });

    it('reports not ready when a binary is missing', async () => {
        const runner = new FakeProcessRunner().onRun((command) =>
            command === 'yt-dlp'
                ? failResult('spawn yt-dlp ENOENT')
                : okResult('ffmpeg version 7.1'),
        );
        const result = await checker(runner).checkAll();
        assert.equal(result.ready, false);
        assert.equal(result.dependencies[0]?.isAvailable, false);
        assert.equal(result.dependencies[0]?.version, null);
    });

    it('ffmpeg version contract is null (never empty string) when unparseable', async () => {
        const runner = new FakeProcessRunner().onRun(() => okResult('something else entirely'));
        const service = new FfmpegService(runner, 'ffmpeg');
        assert.equal(await service.getVersion(), null);
        assert.equal(await service.isAvailable(), false);
        const status = await service.check();
        assert.equal(status.isAvailable, false);
        assert.equal(status.version, null);
    });
});

describe('YtDlpService.getMetaData (fake runner)', () => {
    it('passes the URL after -- so it can never be read as a flag', async () => {
        const runner = new FakeProcessRunner().onRun(() =>
            okResult(JSON.stringify({ id: 'x', title: 't', formats: [] })),
        );
        const service = new YtDlpService(runner, 'yt-dlp');
        await service.getMetaData('https://example.com/v');
        assert.deepEqual(runner.calls[0]?.args, [
            '--ignore-config',
            '-J',
            '--no-playlist',
            '--',
            'https://example.com/v',
        ]);
    });

    it('rejects invalid JSON and schema mismatches', async () => {
        const badJson = new YtDlpService(
            new FakeProcessRunner().onRun(() => okResult('not json')),
            'yt-dlp',
        );
        await assert.rejects(() => badJson.getMetaData('https://example.com'), /invalid JSON/);
        const badShape = new YtDlpService(
            new FakeProcessRunner().onRun(() => okResult(JSON.stringify({ nope: true }))),
            'yt-dlp',
        );
        await assert.rejects(
            () => badShape.getMetaData('https://example.com'),
            /expected structure/,
        );
    });
});
