export type ContainerFormat = 'mp4' | 'mkv' | 'webm';
export type AudioFormat = 'mp3' | 'm4a' | 'opus' | 'best';

export type QualitySelection =
    | {
          kind: 'video';
          /** Max height in pixels, or null for best available. */ height: number | null;
      }
    | { kind: 'audio' };

export interface DownloadOptions {
    url: string;
    quality: QualitySelection;
    container: ContainerFormat;
    audioFormat: AudioFormat;
    outputDir: string;
    /** Overwrite an existing file instead of refusing. */
    force: boolean;
    /** Show yt-dlp's raw output (debugging). */
    verbose: boolean;
    /** Emit machine-parseable progress lines. */
    progress: boolean;
}

export interface DownloadProgress {
    percent: number | null;
    speed: string | null;
    eta: string | null;
    downloadedBytes: number | null;
    totalBytes: number | null;
}

export type DownloadEvent =
    | { type: 'progress'; progress: DownloadProgress }
    | { type: 'postprocess'; status: string }
    | { type: 'file'; path: string };
