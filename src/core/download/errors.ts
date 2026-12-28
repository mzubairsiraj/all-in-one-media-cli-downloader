import type { DependencyStatus } from '../../types/dependency.types.js';

/** Exit-code contract: 0 success, 1 download/user error, 2 missing dependency, 130 cancelled. */
export class MediaDlError extends Error {
    readonly exitCode: number;

    constructor(message: string, exitCode = 1) {
        super(message);
        this.name = new.target.name;
        this.exitCode = exitCode;
    }
}

export class InvalidUrlError extends MediaDlError {
    constructor(url: string) {
        super(
            `Invalid URL: ${url}\nProvide a full http(s) link, e.g. https://www.youtube.com/watch?v=...`,
            1,
        );
    }
}

export class MissingDependencyError extends MediaDlError {
    readonly missing: DependencyStatus[];

    constructor(missing: DependencyStatus[], platform: NodeJS.Platform = process.platform) {
        const lines = missing.map(
            (dependency) =>
                `  ✗ ${dependency.name} — install: ${installHint(dependency.name, platform)}`,
        );
        super(
            `Missing required ${missing.length === 1 ? 'dependency' : 'dependencies'}:\n${lines.join('\n')}\n` +
                'media-dl needs yt-dlp and FFmpeg on your PATH. Run `media-dl doctor` to re-check.',
            2,
        );
        this.missing = missing;
    }
}

export class DownloadError extends MediaDlError {
    constructor(message: string) {
        super(message, 1);
    }
}

export class CancelledError extends MediaDlError {
    constructor() {
        super(
            'Download cancelled. Any partial (.part) file was kept so re-running can resume.',
            130,
        );
    }
}

export function installHint(dependencyName: string, platform: NodeJS.Platform): string {
    if (platform === 'win32') {
        return dependencyName === 'yt-dlp'
            ? 'winget install yt-dlp.yt-dlp'
            : 'winget install Gyan.FFmpeg';
    }
    if (platform === 'darwin') {
        return dependencyName === 'yt-dlp' ? 'brew install yt-dlp' : 'brew install ffmpeg';
    }
    return dependencyName === 'yt-dlp'
        ? 'pipx install yt-dlp (or: sudo apt install yt-dlp)'
        : 'sudo apt install ffmpeg';
}

/**
 * Validates a user-supplied URL. Only http(s); embedded credentials are
 * rejected (media-dl never accepts passwords).
 */
export function validateUrl(rawUrl: string): string {
    let parsed: URL;
    try {
        parsed = new URL(rawUrl.trim());
    } catch {
        throw new InvalidUrlError(rawUrl);
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        throw new InvalidUrlError(rawUrl);
    }
    if (parsed.username || parsed.password) {
        throw new MediaDlError(
            'URLs with embedded credentials are not supported. Remove the username/password from the link.',
            1,
        );
    }
    return parsed.toString();
}

const ERROR_PATTERNS: { pattern: RegExp; message: string }[] = [
    {
        pattern: /private video|this video is private/i,
        message: 'This video is private, so it cannot be downloaded.',
    },
    {
        pattern: /sign in to confirm|age-restricted|login required|requires authentication/i,
        message:
            'This content requires sign-in or age verification. media-dl does not accept passwords or cookies, so it cannot download it.',
    },
    {
        pattern: /unsupported url/i,
        message: 'This site or URL is not supported by yt-dlp.',
    },
    {
        pattern: /video unavailable|this video is unavailable|removed by the uploader/i,
        message: 'This video is unavailable (removed, deleted, or region-locked).',
    },
    {
        pattern: /not made available in your country|geo.?restrict/i,
        message: 'This media is not available in your country (geo-restricted).',
    },
    {
        pattern: /winerror 32|being used by another process/i,
        message:
            'The output file is locked by another program. Close anything using it (player, sync client) and try again.',
    },
    {
        pattern: /requested format is not available/i,
        message:
            'The requested quality/format is not available for this media. Try a lower quality or a different container (e.g. --container mkv).',
    },
    {
        pattern: /already been downloaded|already exists/i,
        message:
            'The file already exists in the output folder. Re-run with --force to overwrite it.',
    },
    {
        pattern: /no space left on device/i,
        message: 'Not enough disk space to finish the download.',
    },
    {
        pattern: /permission denied/i,
        message:
            'Permission denied writing to the output folder. Choose a folder you can write to with -o.',
    },
    {
        pattern: /error merging|conversion failed|postprocessing/i,
        message:
            'FFmpeg could not merge/convert the downloaded streams. Try --container mkv, which accepts more codec combinations.',
    },
    {
        pattern: /http error 403/i,
        message:
            'The site refused the download (HTTP 403). Updating yt-dlp often fixes this: yt-dlp -U.',
    },
    {
        pattern: /http error 404/i,
        message: 'The media was not found (HTTP 404). Check the link.',
    },
    {
        pattern: /http error 429|too many requests/i,
        message: 'The site is rate-limiting requests (HTTP 429). Wait a while and try again.',
    },
    {
        pattern: /unable to download|connection|network|timed out|name resolution/i,
        message: 'Network problem while contacting the site. Check your connection and try again.',
    },
];

/** Maps yt-dlp stderr to a short, actionable message. Raw output stays behind --verbose. */
export function mapYtDlpError(stderr: string): DownloadError {
    for (const { pattern, message } of ERROR_PATTERNS) {
        if (pattern.test(stderr)) {
            return new DownloadError(message);
        }
    }
    const firstErrorLine = stderr
        .split('\n')
        .map((line) => line.trim())
        .find((line) => line.startsWith('ERROR:'));
    if (firstErrorLine) {
        return new DownloadError(
            `Download failed: ${firstErrorLine.replace(/^ERROR:\s*/, '')}\n` +
                'Tip: updating yt-dlp fixes many site changes (yt-dlp -U). Re-run with --verbose for full output.',
        );
    }
    return new DownloadError(
        'Download failed. Re-run with --verbose for full yt-dlp output, and make sure yt-dlp is up to date (yt-dlp -U).',
    );
}
