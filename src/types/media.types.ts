export type MediaFormatKind = 'video-audio' | 'video-only' | 'audio-only' | 'unknown';

export interface MediaFormat {
    id: string;
    extension: string;
    width: number | null;
    height: number | null;
    fps: number | null;
    videoCodec: string;
    audioCodec: string;
    /** Bytes, or null when yt-dlp does not report a size (never a fake 0). */
    fileSize: number | null;
    /** Audio bitrate in kbit/s, or null when unknown. */
    audioBitrate: number | null;
    /** Total bitrate in kbit/s, or null when unknown. */
    totalBitrate: number | null;
}

export interface MediaInfo {
    id: string;
    title: string;
    url: string | null;
    /** Seconds, or null when unknown. A real 0 stays 0. */
    duration: number | null;
    creator: string | null;
    thumbnail: string | null;
    source: string | null;
    formats: MediaFormat[];
}
