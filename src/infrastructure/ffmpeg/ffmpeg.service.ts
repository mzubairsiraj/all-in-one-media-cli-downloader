import type { DependencyStatus } from '../../types/dependency.types.js';
import type { ProcessRunnerLike } from '../../types/process.types.js';

export class FfmpegService {
    constructor(
        private readonly processRunner: ProcessRunnerLike,
        private readonly binaryPath: string = process.env.MEDIA_DL_FFMPEG_PATH ?? 'ffmpeg',
    ) {}

    async getVersion(): Promise<string | null> {
        const result = await this.processRunner.run(this.binaryPath, ['-version']);
        if (!result.success || !result.stdout) {
            return null;
        }
        return FfmpegService.normalizeVersion(result.stdout);
    }

    async isAvailable(): Promise<boolean> {
        return (await this.getVersion()) !== null;
    }

    async check(): Promise<DependencyStatus> {
        const result = await this.processRunner.run(this.binaryPath, ['-version']);
        if (!result.success || !result.stdout) {
            return {
                name: 'ffmpeg',
                version: null,
                isAvailable: false,
                error: result.stderr.trim() || 'Failed to get FFmpeg version',
            };
        }
        const version = FfmpegService.normalizeVersion(result.stdout);
        if (version === null) {
            return {
                name: 'ffmpeg',
                version: null,
                isAvailable: false,
                error: 'Could not parse FFmpeg version output',
            };
        }
        return { name: 'ffmpeg', version, isAvailable: true };
    }

    static normalizeVersion(output: string): string | null {
        const match = /^ffmpeg\s+version\s+([^\s-]+)/im.exec(output);
        return match?.[1] ?? null;
    }
}
