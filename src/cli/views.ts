import type { MediaFormatOption } from '../core/media/media-format-options.types.js';
import { MediaFormatClassifier } from '../core/media/media-format.classifier.js';
import { installHint } from '../core/download/errors.js';
import { formatBytes, formatDuration } from '../core/format.js';
import type { DependencyCheckerStatus } from '../types/dependency.types.js';
import type { MediaInfo } from '../types/media.types.js';

export function renderInfo(info: MediaInfo): string {
    const lines = [
        info.title || '(untitled)',
        `  ID:       ${info.id}`,
        `  Creator:  ${info.creator ?? 'unknown'}`,
        `  Duration: ${formatDuration(info.duration)}`,
        `  Source:   ${info.source ?? 'unknown'}`,
        `  URL:      ${info.url ?? 'unknown'}`,
        `  Formats:  ${info.formats.length} available`,
    ];
    return lines.join('\n');
}

/**
 * Picker label. For video options the grouped size is the video stream only,
 * so add the best audio stream size when known — the merged file includes both.
 */
export function qualityChoiceLabel(option: MediaFormatOption, info: MediaInfo): string {
    let size = option.approxFileSize;
    if (option.kind === 'video' && size !== null) {
        const audioSizes = info.formats
            .filter((format) => MediaFormatClassifier.getKind(format) === 'audio-only')
            .map((format) => format.fileSize)
            .filter((value): value is number => value !== null);
        if (audioSizes.length > 0) {
            size += Math.max(...audioSizes);
        }
    }
    const sizeText = size === null ? 'unknown size' : `~${formatBytes(size)}`;
    return `${option.label} (${sizeText})`;
}

/** Index of the default picker choice: highest video option at or below 1080p. */
export function defaultQualityIndex(options: MediaFormatOption[]): number {
    const atOrBelow1080 = options.findIndex(
        (option) => option.kind === 'video' && option.height !== null && option.height <= 1080,
    );
    if (atOrBelow1080 >= 0) {
        return atOrBelow1080;
    }
    const firstVideo = options.findIndex((option) => option.kind === 'video');
    return firstVideo >= 0 ? firstVideo : 0;
}

export function renderFormats(info: MediaInfo, options: MediaFormatOption[]): string {
    const lines: string[] = [
        `${info.title || '(untitled)'} — ${formatDuration(info.duration)}`,
        '',
    ];
    if (options.length === 0) {
        lines.push('No downloadable formats found.');
        return lines.join('\n');
    }
    lines.push('Quality options:');
    for (const option of options) {
        lines.push(`  ${qualityChoiceLabel(option, info)}`);
    }
    lines.push('', 'All formats:');
    for (const format of info.formats) {
        const bitrate =
            format.totalBitrate !== null
                ? `${Math.round(format.totalBitrate)} kbps`
                : format.audioBitrate !== null
                  ? `${Math.round(format.audioBitrate)} kbps audio`
                  : 'unknown bitrate';
        lines.push(
            `  [${format.id}] ${MediaFormatClassifier.getLabel(format)} | ${bitrate} | ${formatBytes(format.fileSize)}`,
        );
    }
    return lines.join('\n');
}

export function renderDoctor(
    status: DependencyCheckerStatus,
    platform: NodeJS.Platform = process.platform,
    now: Date = new Date(),
): string {
    const lines: string[] = ['media-dl doctor', ''];
    for (const dependency of status.dependencies) {
        if (dependency.isAvailable && dependency.version) {
            lines.push(`  ✓ ${dependency.name} ${dependency.version}`);
            if (dependency.name === 'yt-dlp' && isStaleYtDlpVersion(dependency.version, now)) {
                lines.push(
                    '    ⚠ This yt-dlp version is old. Sites change often — update it (yt-dlp -U) if downloads start failing.',
                );
            }
        } else {
            lines.push(`  ✗ ${dependency.name} — not found`);
            lines.push(`    Install: ${installHint(dependency.name, platform)}`);
        }
    }
    lines.push(
        '',
        status.ready
            ? 'System ready.'
            : 'System is not ready. Install the missing dependencies above, then run `media-dl doctor` again.',
    );
    return lines.join('\n');
}

/** yt-dlp versions are dates (YYYY.MM.DD); warn when older than ~6 months. */
export function isStaleYtDlpVersion(version: string, now: Date): boolean {
    const match = /^(\d{4})\.(\d{2})\.(\d{2})/.exec(version.trim());
    if (!match) {
        return false;
    }
    const released = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    const ageMs = now.getTime() - released;
    return ageMs > 180 * 24 * 60 * 60 * 1000;
}
