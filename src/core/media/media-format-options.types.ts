import type { MediaFormat } from '../../types/media.types.js';

export type MediaFormatOptionKind = 'video' | 'audio';

export interface MediaFormatOption {
    kind: MediaFormatOptionKind;
    label: string;
    /** Video height in pixels; null for the audio-only option. */
    height: number | null;
    formats: MediaFormat[];
    /** Largest known file size among the grouped formats, or null if unknown. */
    approxFileSize: number | null;
}
