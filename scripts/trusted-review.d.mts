import type { GuardFileEntry, GuardViolation, Zone } from './ai-guard.mjs';

export interface TrustedReviewOptions {
  repo?: string;
  baseline?: string;
  preserve?: string[];
}

export interface TrustedReviewResult {
  verdict:
    | 'CLEAN'
    | 'SCOPE_ONLY_GREEN_YELLOW'
    | 'REQUIRES_HUMAN_RED_REVIEW'
    | 'BLOCKED_SECURITY_ISSUE';
  repo: string;
  baseline: string;
  head: string;
  executedUntrustedCode: boolean;
  securityFindings: GuardViolation[];
  preservedFiles: GuardFileEntry[];
  byZone: Record<Zone, GuardFileEntry[]>;
  reviewFiles: GuardFileEntry[];
  diffStat: string;
  classifiedCount: number;
  classifySample: Array<{ path: string; zone: Zone }>;
}

export function runTrustedReview(
  rawOptions?: TrustedReviewOptions
): TrustedReviewResult;
