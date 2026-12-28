import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { runCli, type CliDeps, type DownloaderLike } from '../../src/cli/program.js';
import type { Prompts } from '../../src/cli/prompts.js';
import type { DownloadOptions } from '../../src/core/download/download.types.js';
import { MissingDependencyError } from '../../src/core/download/errors.js';
import { YtDlpMediaSchema } from '../../src/infrastructure/yt-dlp/yt-dlp.schema.js';
import { MediaMapper } from '../../src/mappers/media.mapper.js';
import type { MediaInfo } from '../../src/types/media.types.js';

const fixture = JSON.parse(
    readFileSync(new URL('../fixtures/yt-dlp-media.json', import.meta.url), 'utf8'),
) as unknown;
const mediaInfo: MediaInfo = MediaMapper.toMediaInfo(YtDlpMediaSchema.parse(fixture));

class FakeDownloader implements DownloaderLike {
    downloads: DownloadOptions[] = [];
    ready = true;

    async checkDependencies() {
        return {
            ready: this.ready,
            dependencies: [
                {
                    name: 'yt-dlp',
                    isAvailable: this.ready,
                    version: this.ready ? '2026.12.01' : null,
                },
                { name: 'ffmpeg', isAvailable: true, version: '7.1' },
            ],
        };
    }

    async ensureDependencies() {
        const status = await this.checkDependencies();
        if (!status.ready) {
            throw new MissingDependencyError(
                status.dependencies.filter((d) => !d.isAvailable),
                'linux',
            );
        }
        return status;
    }

    async analyze(_url: string, _signal?: AbortSignal): Promise<MediaInfo> {
        await this.ensureDependencies();
        return mediaInfo;
    }

    async download(options: DownloadOptions) {
        await this.ensureDependencies();
        this.downloads.push(options);
        return {
            filePath: `${options.outputDir}/Test Video [testvid001].mp4`,
            outputDir: options.outputDir,
        };
    }
}

const noPrompts: Prompts = {
    askUrl: async () => {
        throw new Error('should not prompt');
    },
    chooseQuality: async () => {
        throw new Error('should not prompt');
    },
    confirm: async () => {
        throw new Error('should not prompt');
    },
};

function makeDeps(overrides: Partial<CliDeps> = {}): {
    deps: CliDeps;
    downloader: FakeDownloader;
    out: string[];
    err: string[];
} {
    const downloader = new FakeDownloader();
    const out: string[] = [];
    const err: string[] = [];
    return {
        downloader,
        out,
        err,
        deps: {
            downloader,
            prompts: noPrompts,
            isTTY: false,
            writeOut: (text) => out.push(text),
            writeErr: (text) => err.push(text),
            ...overrides,
        },
    };
}

describe('CLI (fake downloader, no network)', () => {
    it('downloads with -q and -y, defaults mp4/downloads', async () => {
        const { deps, downloader, out } = makeDeps();
        const code = await runCli(deps, ['https://example.com/v', '-q', '720', '-y']);
        assert.equal(code, 0);
        assert.deepEqual(downloader.downloads[0]?.quality, { kind: 'video', height: 720 });
        assert.equal(downloader.downloads[0]?.container, 'mp4');
        assert.equal(downloader.downloads[0]?.outputDir, 'downloads');
        assert.match(out.join('\n'), /Saved:/);
    });

    it('--yes without quality defaults to best; --audio maps to mp3', async () => {
        const { deps, downloader } = makeDeps();
        assert.equal(await runCli(deps, ['https://example.com/v', '-y']), 0);
        assert.deepEqual(downloader.downloads[0]?.quality, { kind: 'video', height: null });

        const second = makeDeps();
        assert.equal(await runCli(second.deps, ['https://example.com/v', '--audio', '-y']), 0);
        assert.deepEqual(second.downloader.downloads[0]?.quality, { kind: 'audio' });
        assert.equal(second.downloader.downloads[0]?.audioFormat, 'mp3');
    });

    it('interactive flow: picker + confirm', async () => {
        const prompts: Prompts = {
            askUrl: async () => 'https://example.com/v',
            chooseQuality: async (labels, defaultIndex) => {
                assert.equal(labels[0], '1080p (~53 MB)');
                assert.equal(defaultIndex, 0);
                return 1; // 720p
            },
            confirm: async () => true,
        };
        const { deps, downloader } = makeDeps({ isTTY: true, prompts });
        const code = await runCli(deps, []);
        assert.equal(code, 0);
        assert.deepEqual(downloader.downloads[0]?.quality, { kind: 'video', height: 720 });
    });

    it('interactive decline cancels with 130 and downloads nothing', async () => {
        const prompts: Prompts = {
            askUrl: async () => 'https://example.com/v',
            chooseQuality: async () => 0,
            confirm: async () => false,
        };
        const { deps, downloader } = makeDeps({ isTTY: true, prompts });
        assert.equal(await runCli(deps, ['https://example.com/v']), 130);
        assert.equal(downloader.downloads.length, 0);
    });

    it('non-TTY without quality or URL fails fast with guidance', async () => {
        const { deps, err } = makeDeps();
        assert.equal(await runCli(deps, ['https://example.com/v']), 1);
        assert.match(err.join('\n'), /-q/);
        const second = makeDeps();
        assert.equal(await runCli(second.deps, ['-y']), 1);
        assert.match(second.err.join('\n'), /No URL/);
    });

    it('invalid URL and invalid flag combos are exit 1', async () => {
        const { deps, err } = makeDeps();
        assert.equal(await runCli(deps, ['not-a-url', '-y']), 1);
        assert.match(err.join('\n'), /Invalid URL/);

        const combo = makeDeps();
        assert.equal(
            await runCli(combo.deps, ['https://example.com/v', '--audio-format', 'mp3', '-y']),
            1,
        );
        assert.match(combo.err.join('\n'), /--audio-format only applies/);

        const badQuality = makeDeps();
        assert.equal(await runCli(badQuality.deps, ['https://example.com/v', '-q', '4k', '-y']), 1);
    });

    it('missing dependency is exit 2', async () => {
        const { deps, downloader, err } = makeDeps();
        downloader.ready = false;
        assert.equal(await runCli(deps, ['https://example.com/v', '-y']), 2);
        assert.match(err.join('\n'), /Missing required dependency/);
    });

    it('info, info --json, formats, doctor', async () => {
        const infoRun = makeDeps();
        assert.equal(await runCli(infoRun.deps, ['info', 'https://example.com/v']), 0);
        assert.match(infoRun.out.join('\n'), /Test Video/);

        const jsonRun = makeDeps();
        assert.equal(await runCli(jsonRun.deps, ['info', 'https://example.com/v', '--json']), 0);
        const parsed = JSON.parse(jsonRun.out.join('\n')) as MediaInfo;
        assert.equal(parsed.id, 'testvid001');

        const formatsRun = makeDeps();
        assert.equal(await runCli(formatsRun.deps, ['formats', 'https://example.com/v']), 0);
        assert.match(formatsRun.out.join('\n'), /Quality options:/);

        const doctorRun = makeDeps();
        assert.equal(await runCli(doctorRun.deps, ['doctor']), 0);
        assert.match(doctorRun.out.join('\n'), /System ready/);

        const doctorBad = makeDeps();
        doctorBad.downloader.ready = false;
        assert.equal(await runCli(doctorBad.deps, ['doctor']), 2);
        assert.match(doctorBad.out.join('\n'), /not ready/);
    });
});

describe('CLI routing and cancellation', () => {
    it('flags-first invocation routes to download', async () => {
        const { deps, downloader } = makeDeps();
        assert.equal(await runCli(deps, ['-q', '720', '-y', 'https://example.com/v']), 0);
        assert.deepEqual(downloader.downloads[0]?.quality, { kind: 'video', height: 720 });
        const second = makeDeps();
        assert.equal(await runCli(second.deps, ['-y', 'https://example.com/v']), 0);
    });

    it('excess arguments and unknown flags are exit 1', async () => {
        const { deps } = makeDeps();
        assert.equal(
            await runCli(deps, ['https://example.com/a', 'https://example.com/b', '-y']),
            1,
        );
        const second = makeDeps();
        assert.equal(await runCli(second.deps, ['doctor', 'extra']), 1);
        const third = makeDeps();
        assert.equal(await runCli(third.deps, ['--bogus', 'https://example.com/v']), 1);
    });

    it('--container with --audio is rejected', async () => {
        const { deps, err } = makeDeps();
        assert.equal(
            await runCli(deps, ['https://example.com/v', '--audio', '--container', 'mkv', '-y']),
            1,
        );
        assert.match(err.join('\n'), /--container only applies/);
    });

    it('cancel during analyze exits 130, not 0', async () => {
        const controller = new AbortController();
        const prompts: Prompts = {
            askUrl: async () => 'https://example.com/v',
            chooseQuality: async () => 0,
            confirm: async () => true,
        };
        const { deps, downloader } = makeDeps({ isTTY: true, prompts, signal: controller.signal });
        const originalAnalyze = downloader.analyze.bind(downloader);
        downloader.analyze = async (url: string) => {
            const info = await originalAnalyze(url);
            controller.abort(); // Ctrl+C lands while analyzing
            return info;
        };
        assert.equal(await runCli(deps, ['https://example.com/v']), 130);
        assert.equal(downloader.downloads.length, 0);
    });
});
