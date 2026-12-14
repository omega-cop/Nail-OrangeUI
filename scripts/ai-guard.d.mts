export declare const ZONES: Readonly<{
  GREEN: 'GREEN';
  YELLOW: 'YELLOW';
  RED: 'RED';
  UNCLASSIFIED: 'UNCLASSIFIED';
}>;

export type Zone = (typeof ZONES)[keyof typeof ZONES];

export interface GuardViolation {
  type: string;
  path: string;
  source?: string;
  reason: string;
}

export interface GuardFileEntry {
  path: string;
  zone: Zone;
  sources: string[];
  statuses: string[];
}

export interface GuardResult {
  passed: boolean;
  repo: string;
  baseline: string;
  head: string;
  allowedZones: string[];
  maxFiles: number;
  allowlist: string[];
  changedCount: number;
  files: GuardFileEntry[];
  renames: Array<{
    source: string;
    status: string;
    oldPath: string;
    newPath: string;
  }>;
  violations: GuardViolation[];
}

export interface GuardOptions {
  repo?: string;
  baseline?: string;
  maxFiles?: number;
  allow?: string[];
  zones?: string | string[];
  task?: string;
}

export function classifyPath(relPath: string): Zone;
export function normalizeAllowPath(raw: string): string;
export function validateGitReportedPath(raw: string): string | null;
export function runGuard(
  rawOptions: GuardOptions,
  env?: NodeJS.ProcessEnv
): GuardResult;
