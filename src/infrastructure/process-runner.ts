import { spawn } from 'node:child_process';
import { StringDecoder } from 'node:string_decoder';

import { execa } from 'execa';

import type {
    ProcessResult,
    ProcessRunnerLike,
    RunOptions,
    StreamingProcessResult,
    StreamingRunOptions,
} from '../types/process.types.js';

const STDERR_TAIL_LINES = 20;
const KILL_GRACE_MS = 3000;

/**
 * Process execution. Args are always passed as an array — never a shell.
 * `run` buffers short commands (version checks, metadata); `runStreaming`
 * delivers stdout/stderr line by line for downloads and supports
 * cancellation (SIGINT, grace period, then SIGTERM/SIGKILL).
 */
export class ProcessRunner implements ProcessRunnerLike {
    async run(
        command: string,
        args: string[] = [],
        options: RunOptions = {},
    ): Promise<ProcessResult> {
        try {
            const result = await execa(command, args, {
                reject: false,
                ...(options.signal ? { cancelSignal: options.signal } : {}),
            });
            return {
                stdout: result.stdout.trim(),
                stderr: result.stderr.trim(),
                code: result.exitCode ?? null,
                success: result.exitCode === 0,
            };
        } catch (error: unknown) {
            const message =
                error instanceof Error ? error.message : 'Unknown process execution error';
            return { stdout: '', stderr: message, code: null, success: false };
        }
    }

    runStreaming(
        command: string,
        args: string[],
        options: StreamingRunOptions = {},
    ): Promise<StreamingProcessResult> {
        if (options.signal?.aborted) {
            // Never spawn a process the user already cancelled.
            return Promise.resolve({
                code: null,
                success: false,
                cancelled: true,
                stderrTail: '',
            });
        }
        return new Promise((resolve) => {
            const stderrTail: string[] = [];
            let cancelled = false;
            let settled = false;
            const timers: NodeJS.Timeout[] = [];

            const finish = (result: StreamingProcessResult): void => {
                if (settled) {
                    return;
                }
                settled = true;
                for (const timer of timers) {
                    clearTimeout(timer);
                }
                if (onAbort) {
                    options.signal?.removeEventListener('abort', onAbort);
                }
                resolve(result);
            };

            let onAbort: (() => void) | null = null;
            let child;
            try {
                child = spawn(command, args, {
                    shell: false,
                    windowsHide: true,
                    // Nothing can answer a child prompt; never leave stdin open.
                    stdio: ['ignore', 'pipe', 'pipe'],
                });
            } catch (error: unknown) {
                const message = error instanceof Error ? error.message : 'Failed to start process';
                finish({ code: null, success: false, cancelled: false, stderrTail: message });
                return;
            }

            onAbort = (): void => {
                cancelled = true;
                child.kill('SIGINT');
                timers.push(
                    setTimeout(() => child.kill('SIGTERM'), KILL_GRACE_MS),
                    setTimeout(() => child.kill('SIGKILL'), KILL_GRACE_MS * 2),
                );
            };
            if (options.signal && onAbort) {
                options.signal.addEventListener('abort', onAbort, { once: true });
            }

            const makeLineSplitter = (rawOnLine: (line: string) => void) => {
                // A throwing hook must not crash the download or hang the promise.
                const onLine = (line: string): void => {
                    try {
                        rawOnLine(line);
                    } catch {
                        // ignore hook errors
                    }
                };
                const decoder = new StringDecoder('utf8');
                let buffer = '';
                return {
                    push(chunk: Buffer): void {
                        // StringDecoder keeps multi-byte characters (e.g. Urdu
                        // titles) intact across chunk boundaries.
                        buffer += decoder.write(chunk);
                        const lines = buffer.split(/\r?\n/);
                        buffer = lines.pop() ?? '';
                        for (const line of lines) {
                            onLine(line);
                        }
                    },
                    flush(): void {
                        buffer += decoder.end();
                        if (buffer) {
                            onLine(buffer);
                            buffer = '';
                        }
                    },
                };
            };

            const stdoutSplitter = makeLineSplitter((line) => options.onStdoutLine?.(line));
            const stderrSplitter = makeLineSplitter((line) => {
                stderrTail.push(line);
                if (stderrTail.length > STDERR_TAIL_LINES) {
                    stderrTail.shift();
                }
                options.onStderrLine?.(line);
            });

            child.stdout?.on('data', (chunk: Buffer) => stdoutSplitter.push(chunk));
            child.stderr?.on('data', (chunk: Buffer) => stderrSplitter.push(chunk));

            child.on('error', (error) => {
                stdoutSplitter.flush();
                stderrSplitter.flush();
                finish({
                    code: null,
                    success: false,
                    cancelled,
                    stderrTail: [...stderrTail, error.message].join('\n'),
                });
            });
            child.on('close', (code) => {
                stdoutSplitter.flush();
                stderrSplitter.flush();
                finish({
                    code,
                    success: code === 0 && !cancelled,
                    cancelled,
                    stderrTail: stderrTail.join('\n'),
                });
            });
        });
    }
}

export default ProcessRunner;
