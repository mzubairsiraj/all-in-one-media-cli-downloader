import { join } from 'node:path';

import type { DownloadOptions } from './download.types.js';
import { buildFormatSelector } from './format-selector.js';
import { FILE_PREFIX, POSTPROCESS_PREFIX, PROGRESS_PREFIX } from './progress.parser.js';

/** Title capped at 180 bytes; video id keeps names unique; Windows-safe on every OS. */
export const OUTPUT_TEMPLATE = '%(title).180B [%(id)s].%(ext)s';

export interface DownloadPlan {
    args: string[];
    outputTemplate: string;
}

/**
 * Pure translation of download options into the full yt-dlp argument array.
 * No shell, no arbitrary argument passthrough: every flag here is ours, and
 * the URL is passed last, after `--`, so it can never be read as a flag.
 */
export function buildDownloadPlan(options: DownloadOptions): DownloadPlan {
    // Escape % in the directory so a folder like "100% videos" is not parsed
    // as yt-dlp template syntax.
    const outputTemplate = join(options.outputDir.replace(/%/g, '%%'), OUTPUT_TEMPLATE);
    const args: string[] = [
        // Never load the user's yt-dlp.conf: it could inject --exec or change
        // output/format, defeating the no-passthrough security rule.
        '--ignore-config',
        '--no-playlist',
        '--newline',
        '--windows-filenames',
        options.force ? '--force-overwrites' : '--no-overwrites',
        '-f',
        buildFormatSelector(options.quality, options.container),
    ];

    if (options.quality.kind === 'audio') {
        args.push('-x', '--audio-format', options.audioFormat);
        if (options.audioFormat !== 'best') {
            // Best variable bitrate for lossy conversion targets.
            args.push('--audio-quality', '0');
        }
    } else {
        args.push('--merge-output-format', options.container);
    }

    if (options.progress) {
        args.push(
            '--progress-template',
            `download:${PROGRESS_PREFIX}%(progress._percent_str)s|%(progress._speed_str)s|` +
                `%(progress._eta_str)s|%(progress.downloaded_bytes)s|` +
                `%(progress.total_bytes)s|%(progress.total_bytes_estimate)s`,
            '--progress-template',
            `postprocess:${POSTPROCESS_PREFIX}%(progress.status)s`,
        );
    } else {
        args.push('--no-progress');
    }

    if (options.verbose) {
        args.push('--verbose');
    }

    args.push('-o', outputTemplate, '--print', `after_move:${FILE_PREFIX}%(filepath)s`);
    args.push('--', options.url);

    return { args, outputTemplate };
}
