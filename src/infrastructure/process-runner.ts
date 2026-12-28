import { execa } from 'execa';

import type { ProcessResult, ProcessRunnerLike, RunOptions } from '../types/process.types.js';

/**
 * Buffered process runner for short commands (version checks, metadata).
 * Args are always passed as an array — never through a shell.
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
}

export default ProcessRunner;
