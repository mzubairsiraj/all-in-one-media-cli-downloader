import { mkdir } from 'node:fs/promises';
import { resolve, sep } from 'node:path';

import type { DownloadOptions } from '../core/download/download.types.js';
import { DownloadError, MissingDependencyError, validateUrl } from '../core/download/errors.js';
import type { DependencyChecker } from '../infrastructure/dependency-checker/dependency-checker.service.js';
import type { DownloadHooks, YtDlpService } from '../infrastructure/yt-dlp/yt-dlp.service.js';
import type { DependencyCheckerStatus } from '../types/dependency.types.js';
import type { MediaInfo } from '../types/media.types.js';
import type { MediaAnalyzer } from './media-analyzer.service.js';

export interface DownloadResult {
    /** Final saved path, or null when yt-dlp did not report one (see outputDir). */
    filePath: string | null;
    outputDir: string;
}

/**
 * Orchestrates a download: dependency gate first (before any network call),
 * then output-folder creation, then the streaming yt-dlp download.
 */
export class MediaDownloader {
    constructor(
        private readonly dependencyChecker: DependencyChecker,
        private readonly analyzer: MediaAnalyzer,
        private readonly ytDlpService: YtDlpService,
    ) {}

    async checkDependencies(): Promise<DependencyCheckerStatus> {
        return this.dependencyChecker.checkAll();
    }

    /** Throws MissingDependencyError (exit 2) listing anything unavailable. */
    async ensureDependencies(): Promise<DependencyCheckerStatus> {
        const status = await this.dependencyChecker.checkAll();
        const missing = status.dependencies.filter(
            (dependency) => !dependency.isAvailable || !dependency.version,
        );
        if (missing.length > 0) {
            throw new MissingDependencyError(missing);
        }
        return status;
    }

    async analyze(url: string, signal?: AbortSignal): Promise<MediaInfo> {
        const validated = validateUrl(url);
        // Dependency gate before any network call, analysis included.
        await this.ensureDependencies();
        return this.analyzer.analyze(validated, signal);
    }

    async download(
        options: DownloadOptions,
        hooks: DownloadHooks = {},
        signal?: AbortSignal,
    ): Promise<DownloadResult> {
        const url = validateUrl(options.url);
        await this.ensureDependencies();
        try {
            await mkdir(options.outputDir, { recursive: true });
        } catch (error: unknown) {
            const detail = error instanceof Error ? error.message : String(error);
            throw new DownloadError(
                `Could not create the output folder "${options.outputDir}": ${detail}`,
            );
        }

        const outcome = await this.ytDlpService.download({ ...options, url }, hooks, signal);

        if (outcome.filePath !== null && !isInsideDirectory(outcome.filePath, options.outputDir)) {
            throw new DownloadError(
                `yt-dlp reported a file outside the chosen output folder: ${outcome.filePath}`,
            );
        }
        return { filePath: outcome.filePath, outputDir: options.outputDir };
    }
}

export function isInsideDirectory(filePath: string, directory: string): boolean {
    const resolvedFile = resolve(filePath);
    const resolvedDir = resolve(directory);
    const [file, dir] =
        process.platform === 'win32'
            ? [resolvedFile.toLowerCase(), resolvedDir.toLowerCase()]
            : [resolvedFile, resolvedDir];
    if (file === dir) {
        return false;
    }
    // Root directories already end with the separator ("/", "C:\\").
    return file.startsWith(dir.endsWith(sep) ? dir : dir + sep);
}
