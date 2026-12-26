import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import type { DownloadOptions, DownloadProgress } from '../../src/core/download/download.types.js';
import {
    CancelledError,
    DownloadError,
    MissingDependencyError,
} from '../../src/core/download/errors.js';
import { DependencyChecker } from '../../src/infrastructure/dependency-checker/dependency-checker.service.js';
import { FfmpegService } from '../../src/infrastructure/ffmpeg/ffmpeg.service.js';
import { YtDlpService } from '../../src/infrastructure/yt-dlp/yt-dlp.service.js';
import { MediaAnalyzer } from '../../src/services/media-analyzer.service.js';
import { isInsideDirectory, MediaDownloader } from '../../src/services/media-downloader.service.js';
import {
    FakeProcessRunner,
    failResult,
    okResult,
    type FakeStreamingScript,
} from '../helpers/fake-process-runner.js';

function makeDownloader(
    streaming: FakeStreamingScript,
    versionsOk = true,
): { downloader: MediaDownloader; runner: FakeProcessRunner } {
    const runner = new FakeProcessRunner()
        .onRun((command) => {
            if (!versionsOk) {
                return failResult(`spawn ${command} ENOENT`);
            }
            return command === 'yt-dlp' ? okResult('2026.01.01') : okResult('ffmpeg version 7.1.1');
        })
        .onStreaming(() => streaming);
    const ytDlp = new YtDlpService(runner, 'yt-dlp');
    const downloader = new MediaDownloader(
        new DependencyChecker(ytDlp, new FfmpegService(runner, 'ffmpeg')),
        new MediaAnalyzer(ytDlp),
        ytDlp,
    );
    return { downloader, runner };
}

function options(outputDir: string): DownloadOptions {
    return {
        url: 'https://example.com/watch?v=1',
        quality: { kind: 'video', height: 1080 },
        container: 'mp4',
        audioFormat: 'mp3',
        outputDir,
        force: false,
        verbose: false,
        progress: true,
    };
}

describe('MediaDownloader (fake runner, zero network)', () => {
    it('streams progress, captures the final path, builds plan args', async () => {
        const outputDir = mkdtempSync(join(tmpdir(), 'media-dl-test-'));
        const filePath = join(outputDir, 'Test Video [testvid001].mp4');
        const { downloader, runner } = makeDownloader({
            stdoutLines: [
                'MEDIA_DL_PROGRESS: 10.0%|1.00MiB/s|00:09|1000|10000|NA',
                'MEDIA_DL_PROGRESS:100.0%|1.00MiB/s|00:00|10000|10000|NA',
                'MEDIA_DL_POSTPROCESS:started',
                `MEDIA_DL_FILE:${filePath}`,
            ],
            code: 0,
        });
        const progress: DownloadProgress[] = [];
        const phases: string[] = [];
        const result = await downloader.download(options(outputDir), {
            onProgress: (p) => progress.push(p),
            onPostprocess: (s) => phases.push(s),
        });

        assert.equal(result.filePath, filePath);
        assert.deepEqual(
            progress.map((p) => p.percent),
            [10, 100],
        );
        assert.deepEqual(phases, ['started']);

        const downloadCall = runner.calls.find((call) => call.streaming);
        assert.equal(downloadCall?.command, 'yt-dlp');
        assert.ok(downloadCall?.args.includes('--ignore-config'));
        assert.deepEqual(downloadCall?.args.slice(-2), ['--', 'https://example.com/watch?v=1']);
        // Dependency gate ran before the download.
        assert.ok(runner.calls.findIndex((c) => c.streaming) > 0);
    });

    it('missing dependency stops before any download attempt (exit 2)', async () => {
        const { downloader, runner } = makeDownloader({ code: 0 }, false);
        await assert.rejects(
            () => downloader.download(options('downloads')),
            (error: unknown) => error instanceof MissingDependencyError && error.exitCode === 2,
        );
        assert.ok(!runner.calls.some((call) => call.streaming));
    });

    it('cancellation forwards the AbortSignal and throws CancelledError (130)', async () => {
        const outputDir = mkdtempSync(join(tmpdir(), 'media-dl-test-'));
        const { downloader } = makeDownloader({ waitForAbort: true });
        const controller = new AbortController();
        const promise = downloader.download(options(outputDir), {}, controller.signal);
        setTimeout(() => controller.abort(), 10);
        await assert.rejects(
            promise,
            (error: unknown) => error instanceof CancelledError && error.exitCode === 130,
        );
    });

    it('maps yt-dlp stderr to a friendly DownloadError', async () => {
        const outputDir = mkdtempSync(join(tmpdir(), 'media-dl-test-'));
        const { downloader } = makeDownloader({
            stderrLines: ['ERROR: Private video. Sign in if you have been granted access'],
            code: 1,
        });
        await assert.rejects(
            () => downloader.download(options(outputDir)),
            (error: unknown) => error instanceof DownloadError && /private/i.test(error.message),
        );
    });

    it('already-downloaded (exit 0, no file line) is not reported as success', async () => {
        const outputDir = mkdtempSync(join(tmpdir(), 'media-dl-test-'));
        const { downloader } = makeDownloader({
            stdoutLines: ['[download] Test.mp4 has already been downloaded'],
            code: 0,
        });
        await assert.rejects(
            () => downloader.download(options(outputDir)),
            (error: unknown) =>
                error instanceof DownloadError && /already exists/i.test(error.message),
        );
    });

    it('rejects a reported file path outside the output folder', async () => {
        const outputDir = mkdtempSync(join(tmpdir(), 'media-dl-test-'));
        const { downloader } = makeDownloader({
            stdoutLines: [`MEDIA_DL_FILE:${join(tmpdir(), 'elsewhere', 'evil.mp4')}`],
            code: 0,
        });
        await assert.rejects(
            () => downloader.download(options(outputDir)),
            /outside the chosen output folder/,
        );
    });

    it('exit 0 without a file line falls back to reporting the output dir', async () => {
        const outputDir = mkdtempSync(join(tmpdir(), 'media-dl-test-'));
        const { downloader } = makeDownloader({ stdoutLines: [], code: 0 });
        const result = await downloader.download(options(outputDir));
        assert.equal(result.filePath, null);
        assert.equal(result.outputDir, outputDir);
    });
});

describe('isInsideDirectory', () => {
    it('accepts children, rejects siblings and prefix tricks', () => {
        assert.equal(isInsideDirectory(join('a', 'b', 'f.mp4'), 'a'), true);
        assert.equal(isInsideDirectory(join('a2', 'f.mp4'), 'a'), false);
        assert.equal(isInsideDirectory(join('a', '..', 'f.mp4'), 'a'), false);
    });
});

describe('MediaDownloader.analyze dependency gate', () => {
    it('missing dependency stops analysis before any metadata call', async () => {
        const { downloader, runner } = makeDownloader({ code: 0 }, false);
        await assert.rejects(
            () => downloader.analyze('https://example.com/watch?v=1'),
            (error: unknown) => error instanceof MissingDependencyError && error.exitCode === 2,
        );
        assert.ok(!runner.calls.some((call) => call.args.includes('-J')));
    });
});
