import type { YtDlpService } from '../infrastructure/yt-dlp/yt-dlp.service.js';
import { MediaMapper } from '../mappers/media.mapper.js';
import type { MediaInfo } from '../types/media.types.js';

export class MediaAnalyzer {
    constructor(private readonly ytDlpService: YtDlpService) {}

    async analyze(url: string, signal?: AbortSignal): Promise<MediaInfo> {
        const media = await this.ytDlpService.getMetaData(url, signal);
        return MediaMapper.toMediaInfo(media);
    }
}
