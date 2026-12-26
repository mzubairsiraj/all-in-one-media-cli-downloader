import type { MediaFormat } from '../../types/media.types.js';
import type { MediaFormatOption } from './media-format-options.types.js';
import { MediaFormatClassifier } from './media-format.classifier.js';

export class MediaFormatOptionBuilder {
    static build(formats: MediaFormat[]): MediaFormatOption[] {
        const videoOptions = MediaFormatOptionBuilder.buildVideoOptions(formats);
        const audioOption = MediaFormatOptionBuilder.buildAudioOption(formats);

        return audioOption ? [...videoOptions, audioOption] : videoOptions;
    }

    static buildVideoOptions(formats: MediaFormat[]): MediaFormatOption[] {
        const groupedByHeight = new Map<number, MediaFormat[]>();

        for (const format of formats) {
            if (!MediaFormatClassifier.hasVideo(format)) {
                continue;
            }
            if (!format.height) {
                continue;
            }

            const existing = groupedByHeight.get(format.height) ?? [];
            existing.push(format);
            groupedByHeight.set(format.height, existing);
        }

        return [...groupedByHeight.entries()]
            .sort(([heightA], [heightB]) => heightB - heightA)
            .map(([height, groupedFormats]) => ({
                kind: 'video' as const,
                height,
                label: `${height}p`,
                formats: groupedFormats,
                approxFileSize: MediaFormatOptionBuilder.largestKnownSize(groupedFormats),
            }));
    }

    static buildAudioOption(formats: MediaFormat[]): MediaFormatOption | null {
        const audioFormats = formats.filter(
            (format) => MediaFormatClassifier.getKind(format) === 'audio-only',
        );

        if (audioFormats.length === 0) {
            return null;
        }

        return {
            kind: 'audio',
            height: null,
            label: 'Audio Only',
            formats: audioFormats,
            approxFileSize: MediaFormatOptionBuilder.largestKnownSize(audioFormats),
        };
    }

    private static largestKnownSize(formats: MediaFormat[]): number | null {
        let largest: number | null = null;
        for (const format of formats) {
            if (format.fileSize !== null && (largest === null || format.fileSize > largest)) {
                largest = format.fileSize;
            }
        }
        return largest;
    }
}
