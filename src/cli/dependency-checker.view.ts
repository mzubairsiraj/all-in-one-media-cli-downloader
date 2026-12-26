import ora, { type Ora } from 'ora';
import type { DependencyCheckerStatus } from '../types/dependency.types.js';

export function startDependencyCheckSpinner(): Ora {
    return ora('Checking system dependencies').start();
}

export function renderDependencyCheckerView(result: DependencyCheckerStatus): void {
    console.log();

    for (const dependency of result.dependencies) {
        if (dependency.isAvailable) {
            console.log(`✓ ${dependency.name} ${dependency.version ?? '(unknown version)'}`);
        } else {
            console.log(`✗ ${dependency.name} (not found)`);
        }
        if (dependency.error) {
            console.log(`[ERROR]: ${dependency.error}`);
        }
        console.log();
    }

    console.log(result.ready ? 'System ready' : 'System is not ready.');
}
