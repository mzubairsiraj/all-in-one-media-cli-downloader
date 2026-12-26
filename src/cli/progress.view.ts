import type { DownloadProgress } from '../core/download/download.types.js';

export function renderProgressLine(progress: DownloadProgress): string {
    const percent = progress.percent === null ? '  ?  ' : `${progress.percent.toFixed(1)}%`;
    const parts = [`Downloading… ${percent}`];
    if (progress.speed) {
        parts.push(progress.speed);
    }
    if (progress.eta) {
        parts.push(`ETA ${progress.eta}`);
    }
    return parts.join(' | ');
}
