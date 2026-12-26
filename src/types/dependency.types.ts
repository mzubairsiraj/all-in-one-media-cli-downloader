export interface DependencyStatus {
    name: string;
    isAvailable: boolean;
    /** Normalized version string, or null when unknown/unavailable. */
    version: string | null;
    error?: string;
}

export interface DependencyCheckerStatus {
    ready: boolean;
    dependencies: DependencyStatus[];
}
