import type { YtDlpFormat, YtDlpMedia } from '../infrastructure/yt-dlp/yt-dlp.schema.js';
import type { MediaFormat, MediaInfo } from '../types/media.types.js';

export class MediaMapper {
    static toMediaInfo(media: YtDlpMedia): MediaInfo {
        return {
            id: media.id,
            title: media.title || '',
            url: media.webpage_url || null,
            duration: media.duration ?? null,
            creator: media.uploader || media.channel || null,
            thumbnail: media.thumbnail || null,
            source: media.extractor || null,
            formats: media.formats.map((format) => MediaMapper.toMediaFormat(format)),
        };
    }

    static toMediaFormat(format: YtDlpFormat): MediaFormat {
        return {
            id: format.format_id,
            extension: format.ext ?? '',
            width: format.width ?? null,
            height: format.height ?? null,
            fps: format.fps ?? null,
            videoCodec: format.vcodec ?? '',
            audioCodec: format.acodec ?? '',
            fileSize: format.filesize ?? format.filesize_approx ?? null,
            audioBitrate: format.abr ?? null,
            totalBitrate: format.tbr ?? null,
        };
    }
}
