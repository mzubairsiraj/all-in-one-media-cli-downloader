import type { QualitySelection } from '../core/download/download.types.js';
import { MediaDlError } from '../core/download/errors.js';

/** Parses -q values: "best", "1080", "720p", "audio". */
export function parseQuality(raw: string): QualitySelection {
    const value = raw.trim().toLowerCase();
    if (value === 'audio') {
        return { kind: 'audio' };
    }
    if (value === 'best') {
        return { kind: 'video', height: null };
    }
    const match = /^(\d{3,4})p?$/.exec(value);
    if (match?.[1]) {
        const height = Number(match[1]);
        if (height >= 144 && height <= 4320) {
            return { kind: 'video', height };
        }
    }
    throw new MediaDlError(
        `Invalid quality "${raw}". Use best, a height like 1080 or 720p, or audio.`,
        1,
    );
}

export function describeQuality(quality: QualitySelection): string {
    if (quality.kind === 'audio') {
        return 'Audio Only';
    }
    return quality.height === null ? 'Best available' : `${quality.height}p`;
}
