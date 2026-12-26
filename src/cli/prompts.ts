import { confirm, input, select } from '@inquirer/prompts';

import { CancelledError } from '../core/download/errors.js';

export interface Prompts {
    askUrl(): Promise<string>;
    chooseQuality(labels: string[], defaultIndex: number): Promise<number>;
    confirm(message: string): Promise<boolean>;
}

function rethrowAsCancelled(error: unknown): never {
    if (error instanceof Error && error.name === 'ExitPromptError') {
        throw new CancelledError('Cancelled.');
    }
    throw error;
}

export const inquirerPrompts: Prompts = {
    async askUrl(): Promise<string> {
        try {
            return await input({
                message: 'Paste the media URL:',
                validate: (value) => value.trim().length > 0 || 'URL cannot be empty',
            });
        } catch (error) {
            return rethrowAsCancelled(error);
        }
    },

    async chooseQuality(labels: string[], defaultIndex: number): Promise<number> {
        try {
            return await select({
                message: 'Choose quality:',
                choices: labels.map((label, index) => ({ name: label, value: index })),
                default: defaultIndex,
            });
        } catch (error) {
            return rethrowAsCancelled(error);
        }
    },

    async confirm(message: string): Promise<boolean> {
        try {
            return await confirm({ message, default: true });
        } catch (error) {
            return rethrowAsCancelled(error);
        }
    },
};
