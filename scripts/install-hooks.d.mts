export interface InstallHooksOptions {
  repo: string;
  hooksDir?: string;
  trustedScriptsDir?: string;
  taskFile?: string;
  baseline?: string;
  allow?: string[];
  maxFiles?: number;
  zones?: string;
  dotGit?: boolean;
}

export interface InstallHooksResult {
  repo: string;
  hooksDir: string;
  configPath: string;
  mode: 'core.hooksPath';
}

export function installHooks(options: InstallHooksOptions): InstallHooksResult;
export function canonicalizeDir(rawPath: string): string;
export function assertHooksDirOutsideRepo(hooksDirRaw: string, repoReal: string): string;
