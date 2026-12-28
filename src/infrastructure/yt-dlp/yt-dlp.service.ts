import { buildDownloadPlan } from '../../core/download/download-plan.js';
import type { DownloadOptions, DownloadProgress } from '../../core/download/download.types.js';
import { CancelledError, DownloadError, mapYtDlpError } from '../../core/download/errors.js';
import { parseDownloadLine } from '../../core/download/progress.parser.js';
import type { DependencyStatus } from '../../types/dependency.types.js';
import type { ProcessRunnerLike } from '../../types/process.types.js';
import { YtDlpMediaSchema, type YtDlpMedia } from './yt-dlp.schema.js';

export interface DownloadHooks {
    onProgress?: (progress: DownloadProgress) => void;
    onPostprocess?: (status: string) => void;
    /** Every raw stdout/stderr line (for --verbose). */
    onRawLine?: (line: string) => void;
}

export interface DownloadOutcome {
    /** Final file path reported by yt-dlp, or null if it did not report one. */
    filePath: string | null;
}

export class YtDlpService {
    constructor(
        private readonly processRunner: ProcessRunnerLike,
        private readonly binaryPath: string = process.env.MEDIA_DL_YTDLP_PATH ?? 'yt-dlp',
    ) {}

    async getVersion(): Promise<string | null> {
        const result = await this.processRunner.run(this.binaryPath, ['--version']);
        if (!result.success || !result.stdout) {
            return null;
        }
        return result.stdout.trim() || null;
    }

    async isAvailable(): Promise<boolean> {
        return (await this.getVersion()) !== null;
    }

    async getMetaData(url: string, signal?: AbortSignal): Promise<YtDlpMedia> {
        if (signal?.aborted) {
            throw new CancelledError('Cancelled.');
        }
        const result = await this.processRunner.run(
            this.binaryPath,
            ['--ignore-config', '-J', '--no-playlist', '--', url],
            signal ? { signal } : {},
        );
        if (signal?.aborted) {
            throw new CancelledError('Cancelled.');
        }
        if (!result.success) {
            throw mapYtDlpError(result.stderr);
        }
        if (!result.stdout) {
            throw new DownloadError('No metadata was returned from the provided URL.');
        }

        let parsed: unknown;
        try {
            parsed = JSON.parse(result.stdout);
        } catch {
            throw new DownloadError('yt-dlp returned invalid JSON.');
        }

        const validated = YtDlpMediaSchema.safeParse(parsed);
        if (!validated.success) {
            throw new DownloadError('yt-dlp metadata does not match the expected structure.');
        }
        return validated.data;
    }

    async download(
        options: DownloadOptions,
        hooks: DownloadHooks = {},
        signal?: AbortSignal,
    ): Promise<DownloadOutcome> {
        const plan = buildDownloadPlan(options);
        let filePath: string | null = null;
        let sawAlreadyDownloaded = false;

        const result = await this.processRunner.runStreaming(this.binaryPath, plan.args, {
            ...(signal ? { signal } : {}),
            onStdoutLine: (line) => {
                hooks.onRawLine?.(line);
                if (/already been downloaded/i.test(line)) {
                    sawAlreadyDownloaded = true;
                }
                const event = parseDownloadLine(line);
                if (event?.type === 'progress') {
                    hooks.onProgress?.(event.progress);
                } else if (event?.type === 'postprocess') {
                    hooks.onPostprocess?.(event.status);
                } else if (event?.type === 'file') {
                    filePath = event.path;
                }
            },
            onStderrLine: (line) => hooks.onRawLine?.(line),
        });

        if (result.cancelled) {
            throw new CancelledError();
        }
        if (!result.success) {
            throw mapYtDlpError(result.stderrTail);
        }
        // With --no-overwrites yt-dlp exits 0 and prints "already been
        // downloaded" to stdout without an after_move line. That is not a
        // successful new download — surface it as the already-exists error.
        if (filePath === null && sawAlreadyDownloaded && !options.force) {
            throw mapYtDlpError('has already been downloaded');
        }
        return { filePath };
    }

    async check(): Promise<DependencyStatus> {
        const result = await this.processRunner.run(this.binaryPath, ['--version']);
        if (!result.success || !result.stdout) {
            return {
                name: 'yt-dlp',
                version: null,
                isAvailable: false,
                error: result.stderr.trim() || 'Failed to get yt-dlp version',
            };
        }
        return {
            name: 'yt-dlp',
            version: result.stdout.trim() || null,
            isAvailable: true,
        };
    }
}
