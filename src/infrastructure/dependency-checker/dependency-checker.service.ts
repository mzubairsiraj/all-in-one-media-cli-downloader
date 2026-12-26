import type { DependencyCheckerStatus } from '../../types/dependency.types.js';
import type { FfmpegService } from '../ffmpeg/ffmpeg.service.js';
import type { YtDlpService } from '../yt-dlp/yt-dlp.service.js';

export class DependencyChecker {
    constructor(
        private readonly ytDlpService: YtDlpService,
        private readonly ffmpegService: FfmpegService,
    ) {}

    async checkAll(): Promise<DependencyCheckerStatus> {
        const dependencies = await Promise.all([
            this.ytDlpService.check(),
            this.ffmpegService.check(),
        ]);
        return {
            ready: dependencies.every(
                (dependency) => dependency.isAvailable && Boolean(dependency.version),
            ),
            dependencies,
        };
    }
}
