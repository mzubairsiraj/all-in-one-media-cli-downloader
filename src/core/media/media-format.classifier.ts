import type { MediaFormat, MediaFormatKind } from '../../types/media.types.js';

export class MediaFormatClassifier {
    static hasVideo(format: MediaFormat): boolean {
        return Boolean(format.videoCodec && format.videoCodec !== 'none');
    }

    static hasAudio(format: MediaFormat): boolean {
        return Boolean(format.audioCodec && format.audioCodec !== 'none');
    }

    static getKind(format: MediaFormat): MediaFormatKind {
        const hasVideo = MediaFormatClassifier.hasVideo(format);
        const hasAudio = MediaFormatClassifier.hasAudio(format);

        if (hasVideo && hasAudio) {
            return 'video-audio';
        }
        if (hasVideo) {
            return 'video-only';
        }
        if (hasAudio) {
            return 'audio-only';
        }
        return 'unknown';
    }

    static getResolution(format: MediaFormat): string {
        if (format.width && format.height) {
            return `${format.width}x${format.height}`;
        }
        if (format.width) {
            return `${format.width}x?`;
        }
        if (format.height) {
            return `?x${format.height}`;
        }
        return 'N/A';
    }

    static getLabel(format: MediaFormat): string {
        const kind = MediaFormatClassifier.getKind(format);
        const resolution = MediaFormatClassifier.getResolution(format);
        const extension = format.extension?.toUpperCase() || 'N/A';

        if (kind === 'audio-only') {
            return `${extension} | Audio Only`;
        }
        if (kind === 'video-only') {
            return `${extension} | ${resolution} | Video Only`;
        }
        if (kind === 'video-audio') {
            return `${extension} | ${resolution} | Video + Audio`;
        }
        return `${extension} | Unknown Format`;
    }
}
