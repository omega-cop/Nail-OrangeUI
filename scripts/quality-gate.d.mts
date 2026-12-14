export type GateMode = 'fast' | 'full' | 'conditional';
export type StepStatus = 'PASS' | 'FAIL' | 'SKIPPED';

export const GATE_MODES: Readonly<{
  FAST: 'fast';
  FULL: 'full';
  CONDITIONAL: 'conditional';
}>;

export const STEP_STATUS: Readonly<{
  PASS: 'PASS';
  FAIL: 'FAIL';
  SKIPPED: 'SKIPPED';
}>;

export interface GateStepResult {
  name: string;
  status: StepStatus;
  durationMs: number;
  detail: string;
}

export interface ConditionalCheckResult {
  id: string;
  label: string;
  requiresEmulator: boolean;
  cloudAccess: boolean;
  npmScript?: string;
  testFile?: string;
  triggered: boolean;
  triggers: string[];
  status: StepStatus;
  durationMs: number;
  detail: string;
}

export interface QualityGateResult {
  passed: boolean;
  exitCode: number;
  mode: GateMode;
  repo: string;
  totalDurationMs: number;
  steps: GateStepResult[];
  conditional: {
    uiOnly: boolean;
    checks: ConditionalCheckResult[];
  };
}

export interface QualityGateOptions {
  mode?: GateMode;
  repo?: string;
  baseline?: string;
  allow?: string[];
  maxFiles?: number;
  zones?: string | string[];
  task?: string;
  runEmulator?: boolean;
  skipSteps?: Array<'git-diff-check' | 'typecheck' | 'unit-tests' | 'build'>;
}

export function evaluateConditionalChecks(
  files: Array<{ path: string; zone: string }>
): {
  uiOnly: boolean;
  checks: Array<Omit<ConditionalCheckResult, 'status' | 'durationMs' | 'detail'>>;
};

export function runQualityGate(
  rawOptions?: QualityGateOptions,
  env?: NodeJS.ProcessEnv
): QualityGateResult;
