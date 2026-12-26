import type {
    ProcessResult,
    ProcessRunnerLike,
    StreamingProcessResult,
    StreamingRunOptions,
} from '../../src/types/process.types.js';

export interface RecordedCall {
    command: string;
    args: string[];
    streaming: boolean;
}

export interface FakeStreamingScript {
    stdoutLines?: string[];
    stderrLines?: string[];
    code?: number | null;
    /** When true, wait until the AbortSignal fires, then report cancelled. */
    waitForAbort?: boolean;
}

type RunHandler = (command: string, args: string[]) => ProcessResult;
type StreamingHandler = (command: string, args: string[]) => FakeStreamingScript;

/**
 * Fake process runner for tests: records every call, never spawns a real
 * process, never touches the network.
 */
export class FakeProcessRunner implements ProcessRunnerLike {
    readonly calls: RecordedCall[] = [];
    private runHandler: RunHandler = () => ({
        stdout: '',
        stderr: 'no fake handler registered',
        code: 1,
        success: false,
    });
    private streamingHandler: StreamingHandler = () => ({ code: 0 });

    onRun(handler: RunHandler): this {
        this.runHandler = handler;
        return this;
    }

    onStreaming(handler: StreamingHandler): this {
        this.streamingHandler = handler;
        return this;
    }

    async run(command: string, args: string[] = []): Promise<ProcessResult> {
        this.calls.push({ command, args, streaming: false });
        return this.runHandler(command, args);
    }

    async runStreaming(
        command: string,
        args: string[],
        options: StreamingRunOptions = {},
    ): Promise<StreamingProcessResult> {
        this.calls.push({ command, args, streaming: true });
        const script = this.streamingHandler(command, args);

        if (script.waitForAbort) {
            await new Promise<void>((resolve) => {
                if (options.signal?.aborted) {
                    resolve();
                    return;
                }
                options.signal?.addEventListener('abort', () => resolve(), { once: true });
            });
            return { code: null, success: false, cancelled: true, stderrTail: '' };
        }

        for (const line of script.stdoutLines ?? []) {
            options.onStdoutLine?.(line);
        }
        const stderrLines = script.stderrLines ?? [];
        for (const line of stderrLines) {
            options.onStderrLine?.(line);
        }
        const code = script.code ?? 0;
        return {
            code,
            success: code === 0,
            cancelled: false,
            stderrTail: stderrLines.slice(-20).join('\n'),
        };
    }
}

export function okResult(stdout: string): ProcessResult {
    return { stdout, stderr: '', code: 0, success: true };
}

export function failResult(stderr: string, code = 1): ProcessResult {
    return { stdout: '', stderr, code, success: false };
}
