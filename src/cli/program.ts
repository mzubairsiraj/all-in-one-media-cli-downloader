import { Command, CommanderError, Option } from 'commander';
import ora from 'ora';

import type {
    AudioFormat,
    ContainerFormat,
    DownloadOptions,
    QualitySelection,
} from '../core/download/download.types.js';
import { CancelledError, MediaDlError, validateUrl } from '../core/download/errors.js';
import { MediaFormatOptionBuilder } from '../core/media/media-format-option.builder.js';
import type { DownloadHooks } from '../infrastructure/yt-dlp/yt-dlp.service.js';
import type { DownloadResult } from '../services/media-downloader.service.js';
import type { DependencyCheckerStatus } from '../types/dependency.types.js';
import type { MediaInfo } from '../types/media.types.js';
import { VERSION } from '../version.js';
import { renderProgressLine } from './progress.view.js';
import type { Prompts } from './prompts.js';
import { describeQuality, parseQuality } from './quality.js';
import {
    defaultQualityIndex,
    qualityChoiceLabel,
    renderDoctor,
    renderFormats,
    renderInfo,
} from './views.js';

/** The slice of MediaDownloader the CLI needs (fakeable in tests). */
export interface DownloaderLike {
    checkDependencies(): Promise<DependencyCheckerStatus>;
    ensureDependencies(): Promise<DependencyCheckerStatus>;
    analyze(url: string, signal?: AbortSignal): Promise<MediaInfo>;
    download(
        options: DownloadOptions,
        hooks?: DownloadHooks,
        signal?: AbortSignal,
    ): Promise<DownloadResult>;
}

export interface CliDeps {
    downloader: DownloaderLike;
    prompts: Prompts;
    isTTY: boolean;
    signal?: AbortSignal;
    writeOut?: (text: string) => void;
    writeErr?: (text: string) => void;
}

interface DownloadFlags {
    quality?: string;
    audio?: boolean;
    audioFormat?: AudioFormat;
    container: ContainerFormat;
    output: string;
    yes?: boolean;
    force?: boolean;
    verbose?: boolean;
    progress: boolean;
}

export function createProgram(deps: CliDeps): Command {
    const writeOut = deps.writeOut ?? ((text: string) => console.log(text));
    const writeErr = deps.writeErr ?? ((text: string) => console.error(text));
    let exitCode = 0;

    const program = new Command();
    program
        .name('media-dl')
        .description('Download media from any site yt-dlp supports, with FFmpeg merging.')
        .version(VERSION)
        .exitOverride()
        .addHelpText(
            'after',
            [
                '',
                'Examples:',
                '  media-dl https://www.youtube.com/watch?v=...            Interactive quality picker',
                '  media-dl <url> -q 1080 -y                               1080p MP4, no prompts',
                '  media-dl <url> --audio --audio-format mp3 -y            Audio only as MP3',
                '  media-dl <url> -q best --container mkv -o "D:\\Videos"   Best quality into a folder',
                '  media-dl info <url>                                     Show media info',
                '  media-dl formats <url>                                  List quality options',
                '  media-dl doctor                                         Check yt-dlp + FFmpeg',
                '',
                'Defaults: MP4 container, MP3 audio, ./downloads output, never overwrites (--force to allow).',
                'Run `media-dl download --help` for all download flags.',
            ].join('\n'),
        );

    const download = new Command('download');
    download
        .description('Download a single URL (default command)')
        .argument('[url]', 'media URL (http/https)')
        .option('-q, --quality <quality>', 'best, a height like 1080 or 720p, or audio')
        .option('-a, --audio', 'audio only')
        .addOption(
            new Option('--audio-format <format>', 'audio format for --audio').choices([
                'mp3',
                'm4a',
                'opus',
                'best',
            ]),
        )
        .addOption(
            new Option('--container <container>', 'video container')
                .choices(['mp4', 'mkv', 'webm'])
                .default('mp4'),
        )
        .option('-o, --output <dir>', 'output folder', 'downloads')
        .option('-y, --yes', 'never prompt (defaults: best quality)')
        .option('--force', 'overwrite an existing file')
        .option('--verbose', 'show raw yt-dlp output')
        .option('--no-progress', 'disable the progress line')
        .exitOverride()
        .action(async (url: string | undefined, flags: DownloadFlags) => {
            exitCode = await runDownload(
                deps,
                writeOut,
                writeErr,
                url,
                flags,
                download.getOptionValueSource('container') === 'cli',
            );
        });
    program.addCommand(download, { isDefault: true });

    program
        .command('info')
        .description('Show media info without downloading')
        .argument('<url>', 'media URL (http/https)')
        .option('--json', 'print machine-readable JSON')
        .exitOverride()
        .action(async (url: string, flags: { json?: boolean }) => {
            const info = await deps.downloader.analyze(validateUrl(url), deps.signal);
            writeOut(flags.json ? JSON.stringify(info, null, 2) : renderInfo(info));
            exitCode = 0;
        });

    program
        .command('formats')
        .description('List available quality options')
        .argument('<url>', 'media URL (http/https)')
        .exitOverride()
        .action(async (url: string) => {
            const info = await deps.downloader.analyze(validateUrl(url), deps.signal);
            writeOut(renderFormats(info, MediaFormatOptionBuilder.build(info.formats)));
            exitCode = 0;
        });

    program
        .command('doctor')
        .description('Check yt-dlp and FFmpeg are installed')
        .exitOverride()
        .action(async () => {
            const status = await deps.downloader.checkDependencies();
            writeOut(renderDoctor(status));
            exitCode = status.ready ? 0 : 2;
        });

    // Stash the exit code where runCli can read it after parsing.
    (program as Command & { mediaDlExitCode?: () => number }).mediaDlExitCode = () => exitCode;
    return program;
}

async function runDownload(
    deps: CliDeps,
    writeOut: (text: string) => void,
    writeErr: (text: string) => void,
    urlArg: string | undefined,
    flags: DownloadFlags,
    containerExplicit = false,
): Promise<number> {
    let url = urlArg;
    if (!url) {
        if (flags.yes || !deps.isTTY) {
            throw new MediaDlError(
                'No URL provided. Usage: media-dl <url> [-q 1080] [-y]\nRun `media-dl --help` for all options.',
                1,
            );
        }
        url = await deps.prompts.askUrl();
    }
    const validatedUrl = validateUrl(url);

    let quality: QualitySelection | null = null;
    if (flags.quality !== undefined) {
        quality = parseQuality(flags.quality);
    }
    if (flags.audio) {
        if (quality !== null && quality.kind === 'video') {
            throw new MediaDlError('Use either --audio or --quality <height>, not both.', 1);
        }
        quality = { kind: 'audio' };
    }
    if (containerExplicit && quality?.kind === 'audio') {
        throw new MediaDlError('--container only applies to video downloads, not --audio.', 1);
    }
    if (flags.audioFormat !== undefined && quality?.kind !== 'audio') {
        throw new MediaDlError('--audio-format only applies with --audio (or -q audio).', 1);
    }

    if (quality === null) {
        if (flags.yes) {
            quality = { kind: 'video', height: null };
        } else if (!deps.isTTY) {
            throw new MediaDlError(
                'No quality chosen and this is not an interactive terminal.\n' +
                    'Pass -q <best|1080|720p|audio> or -y to accept the best-quality default.',
                1,
            );
        } else {
            quality = await pickQualityInteractively(deps, validatedUrl, flags);
            if (quality === null) {
                writeOut('Cancelled.');
                return 130;
            }
        }
    }

    if (deps.signal?.aborted) {
        throw new CancelledError('Cancelled.');
    }

    const showProgress = deps.isTTY && flags.progress && !flags.verbose;
    let progressShown = false;
    const hooks: DownloadHooks = {
        onProgress: (progress) => {
            if (showProgress) {
                process.stdout.write(`\r${renderProgressLine(progress)}   `);
                progressShown = true;
            }
        },
        onPostprocess: () => {
            if (showProgress) {
                process.stdout.write('\rMerging / converting with FFmpeg…   \n');
                progressShown = false;
            }
        },
        onRawLine: (line) => {
            if (flags.verbose) {
                writeErr(line);
            }
        },
    };

    try {
        const result = await deps.downloader.download(
            {
                url: validatedUrl,
                quality,
                container: flags.container,
                audioFormat: flags.audioFormat ?? 'mp3',
                outputDir: flags.output,
                force: flags.force ?? false,
                verbose: flags.verbose ?? false,
                progress: showProgress,
            },
            hooks,
            deps.signal,
        );
        if (progressShown) {
            process.stdout.write('\n');
        }
        if (result.filePath) {
            writeOut(`✓ Saved: ${result.filePath}`);
        } else {
            writeOut(`✓ Downloaded to: ${result.outputDir}`);
        }
        return 0;
    } catch (error) {
        if (progressShown) {
            process.stdout.write('\n');
        }
        throw error;
    }
}

async function pickQualityInteractively(
    deps: CliDeps,
    url: string,
    flags: DownloadFlags,
): Promise<QualitySelection | null> {
    const spinner = deps.isTTY ? ora('Checking dependencies and analyzing media…').start() : null;
    let info: MediaInfo;
    try {
        info = await deps.downloader.analyze(url, deps.signal);
    } finally {
        spinner?.stop();
    }

    const options = MediaFormatOptionBuilder.build(info.formats);
    if (options.length === 0) {
        throw new MediaDlError('No downloadable formats were found for this URL.', 1);
    }

    console.log(`\n${info.title || '(untitled)'}`);
    const labels = options.map((option) => qualityChoiceLabel(option, info));
    const chosenIndex = await deps.prompts.chooseQuality(labels, defaultQualityIndex(options));
    const chosen = options[chosenIndex];
    if (!chosen) {
        throw new MediaDlError('Invalid quality selection.', 1);
    }
    const quality: QualitySelection =
        chosen.kind === 'audio' ? { kind: 'audio' } : { kind: 'video', height: chosen.height };

    const confirmed = await deps.prompts.confirm(
        `Download ${describeQuality(quality)} to "${flags.output}"?`,
    );
    return confirmed ? quality : null;
}

/**
 * Parses argv, runs the command, prints friendly errors, returns the exit
 * code (0 success, 1 error, 2 missing dependency, 130 cancelled).
 */
export async function runCli(deps: CliDeps, argv: string[]): Promise<number> {
    const writeErr = deps.writeErr ?? ((text: string) => console.error(text));
    const program = createProgram(deps);
    try {
        await program.parseAsync(argv, { from: 'user' });
        if (deps.signal?.aborted) {
            return 130;
        }
        const getter = (program as Command & { mediaDlExitCode?: () => number }).mediaDlExitCode;
        return getter ? getter() : 0;
    } catch (error) {
        if (error instanceof CommanderError) {
            // Help/version are success; usage errors are exit 1. Commander
            // has already printed the relevant text.
            return error.exitCode === 0 ? 0 : 1;
        }
        if (error instanceof MediaDlError) {
            writeErr(`Error: ${error.message}`);
            return error.exitCode;
        }
        const message = error instanceof Error ? error.message : String(error);
        writeErr(`Error: ${message}`);
        return 1;
    }
}
