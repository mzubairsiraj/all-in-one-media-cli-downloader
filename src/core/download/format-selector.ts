import type { ContainerFormat, QualitySelection } from './download.types.js';

/**
 * Builds a resilient yt-dlp format selector (never raw format IDs, which
 * differ per site and go stale). For a chosen height N the selector prefers
 * container-compatible streams so FFmpeg can merge without re-encoding,
 * then falls back to any streams at or below N, then to the best single file.
 */
export function buildFormatSelector(quality: QualitySelection, container: ContainerFormat): string {
    if (quality.kind === 'audio') {
        return 'ba/b';
    }

    if (quality.height !== null && (!Number.isInteger(quality.height) || quality.height <= 0)) {
        throw new Error(`Invalid video height: ${quality.height}`);
    }
    const heightFilter = quality.height === null ? '' : `[height<=${quality.height}]`;
    // With no height cap the capped single-file fallback would duplicate `/b`.
    const singleFileFallback = quality.height === null ? 'b' : `b${heightFilter}/b`;

    if (container === 'mp4') {
        return (
            `bv*${heightFilter}[ext=mp4]+ba[ext=m4a]/` +
            `bv*${heightFilter}+ba/` +
            `${singleFileFallback}`
        );
    }
    if (container === 'webm') {
        return (
            `bv*${heightFilter}[ext=webm]+ba[ext=webm]/` +
            `bv*${heightFilter}+ba/` +
            `${singleFileFallback}`
        );
    }
    // mkv accepts virtually any codec combination, so no ext preference needed.
    return `bv*${heightFilter}+ba/${singleFileFallback}`;
}
