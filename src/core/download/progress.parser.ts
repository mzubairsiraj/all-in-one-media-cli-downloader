import type { DownloadEvent, DownloadProgress } from './download.types.js';

export const PROGRESS_PREFIX = 'MEDIA_DL_PROGRESS:';
export const POSTPROCESS_PREFIX = 'MEDIA_DL_POSTPROCESS:';
export const FILE_PREFIX = 'MEDIA_DL_FILE:';

function parseNumberOrNull(value: string | undefined): number | null {
    if (value === undefined) {
        return null;
    }
    const trimmed = value.trim();
    if (trimmed === '' || trimmed === 'NA' || trimmed === 'Unknown') {
        return null;
    }
    const parsed = Number(trimmed.replace(/%$/, ''));
    return Number.isFinite(parsed) ? parsed : null;
}

function parseTextOrNull(value: string | undefined): string | null {
    if (value === undefined) {
        return null;
    }
    const trimmed = value.trim();
    if (trimmed === '' || trimmed === 'NA' || trimmed.startsWith('Unknown')) {
        return null;
    }
    return trimmed;
}

/**
 * Parses one stdout line from yt-dlp. Returns null for anything that is not
 * one of our sentinel lines — unparseable output must never crash a download.
 */
export function parseDownloadLine(line: string): DownloadEvent | null {
    const trimmed = line.trim();

    if (trimmed.startsWith(FILE_PREFIX)) {
        const path = trimmed.slice(FILE_PREFIX.length).trim();
        return path ? { type: 'file', path } : null;
    }

    if (trimmed.startsWith(POSTPROCESS_PREFIX)) {
        const status = trimmed.slice(POSTPROCESS_PREFIX.length).trim();
        return { type: 'postprocess', status: status && status !== 'NA' ? status : 'started' };
    }

    if (trimmed.startsWith(PROGRESS_PREFIX)) {
        const fields = trimmed.slice(PROGRESS_PREFIX.length).split('|');
        const downloadedBytes = parseNumberOrNull(fields[3]);
        const totalBytes = parseNumberOrNull(fields[4]) ?? parseNumberOrNull(fields[5]);
        let percent = parseNumberOrNull(fields[0]);
        if (percent === null && downloadedBytes !== null && totalBytes) {
            percent = Math.min(100, (downloadedBytes / totalBytes) * 100);
        }
        const progress: DownloadProgress = {
            percent,
            speed: parseTextOrNull(fields[1]),
            eta: parseTextOrNull(fields[2]),
            downloadedBytes,
            totalBytes,
        };
        return { type: 'progress', progress };
    }

    return null;
}
