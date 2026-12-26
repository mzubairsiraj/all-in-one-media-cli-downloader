import type { DependencyStatus } from '../../types/dependency.types.js';
import type { ProcessRunnerLike } from '../../types/process.types.js';
import { YtDlpMediaSchema, type YtDlpMedia } from './yt-dlp.schema.js';

export class YtDlpService {
    constructor(
        private readonly processRunner: ProcessRunnerLike,
        private readonly binaryPath: string = process.env.MEDIA_DL_YTDLP_PATH ?? 'yt-dlp',
    ) {}

    async getVersion(): Promise<string | null> {
        const result = await this.processRunner.run(this.binaryPath, ['--version']);
        if (!result.success || !result.stdout) {
            return null;
        }
        return result.stdout.trim() || null;
    }

    async isAvailable(): Promise<boolean> {
        return (await this.getVersion()) !== null;
    }

    async getMetaData(url: string): Promise<YtDlpMedia> {
        const result = await this.processRunner.run(this.binaryPath, [
            '-J',
            '--no-playlist',
            '--',
            url,
        ]);
        if (!result.success) {
            throw new Error(result.stderr || 'Failed to extract metadata from the provided URL.');
        }
        if (!result.stdout) {
            throw new Error('No metadata was returned from the provided URL.');
        }

        let parsed: unknown;
        try {
            parsed = JSON.parse(result.stdout);
        } catch {
            throw new Error('yt-dlp returned invalid JSON.');
        }

        const validated = YtDlpMediaSchema.safeParse(parsed);
        if (!validated.success) {
            throw new Error('yt-dlp metadata does not match the expected structure.');
        }
        return validated.data;
    }

    async check(): Promise<DependencyStatus> {
        const result = await this.processRunner.run(this.binaryPath, ['--version']);
        if (!result.success || !result.stdout) {
            return {
                name: 'yt-dlp',
                version: null,
                isAvailable: false,
                error: result.stderr.trim() || 'Failed to get yt-dlp version',
            };
        }
        return {
            name: 'yt-dlp',
            version: result.stdout.trim() || null,
            isAvailable: true,
        };
    }
}
