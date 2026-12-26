#!/usr/bin/env node

import { inquirerPrompts } from './cli/prompts.js';
import { runCli } from './cli/program.js';
import { DependencyChecker } from './infrastructure/dependency-checker/dependency-checker.service.js';
import { FfmpegService } from './infrastructure/ffmpeg/ffmpeg.service.js';
import { ProcessRunner } from './infrastructure/process-runner.js';
import { YtDlpService } from './infrastructure/yt-dlp/yt-dlp.service.js';
import { MediaAnalyzer } from './services/media-analyzer.service.js';
import { MediaDownloader } from './services/media-downloader.service.js';

const runner = new ProcessRunner();
const ytDlpService = new YtDlpService(runner);
const downloader = new MediaDownloader(
    new DependencyChecker(ytDlpService, new FfmpegService(runner)),
    new MediaAnalyzer(ytDlpService),
    ytDlpService,
);

const controller = new AbortController();
let sigintCount = 0;
process.on('SIGINT', () => {
    sigintCount += 1;
    if (sigintCount >= 2) {
        // Second Ctrl+C: stop waiting for graceful shutdown.
        process.exit(130);
    }
    controller.abort();
});

process.exitCode = await runCli(
    {
        downloader,
        prompts: inquirerPrompts,
        isTTY: Boolean(process.stdout.isTTY && process.stdin.isTTY),
        signal: controller.signal,
    },
    process.argv.slice(2),
);
