export interface ProcessResult {
    stdout: string;
    stderr: string;
    code: number | null;
    success: boolean;
}

export interface RunOptions {
    signal?: AbortSignal;
}

export interface StreamingRunOptions {
    signal?: AbortSignal;
    onStdoutLine?: (line: string) => void;
    onStderrLine?: (line: string) => void;
}

export interface StreamingProcessResult {
    code: number | null;
    success: boolean;
    /** True when the run was stopped via the AbortSignal. */
    cancelled: boolean;
    /** Last stderr lines, kept for error mapping (bounded). */
    stderrTail: string;
}

/**
 * Narrow runner interface services depend on, so tests can inject a fake
 * process runner and never touch the network or real yt-dlp/FFmpeg binaries.
 */
export interface ProcessRunnerLike {
    run(command: string, args?: string[], options?: RunOptions): Promise<ProcessResult>;
    runStreaming(
        command: string,
        args: string[],
        options?: StreamingRunOptions,
    ): Promise<StreamingProcessResult>;
}
