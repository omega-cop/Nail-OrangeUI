#!/usr/bin/env node
/**
 * Automated Quality Gate for Nail-OrangeUI (AI-GUARD-04).
 * Pure Node.js (zero external dependencies).
 * Supports Fast Gate, Full Gate, and Conditional Gate evaluation on Windows & Linux.
 */

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import process from 'node:process';
import { pathToFileURL } from 'node:url';
import { ZONES, runGuard } from './ai-guard.mjs';

export const GATE_MODES = Object.freeze({
  FAST: 'fast',
  FULL: 'full',
  CONDITIONAL: 'conditional',
});

export const STEP_STATUS = Object.freeze({
  PASS: 'PASS',
  FAIL: 'FAIL',
  SKIPPED: 'SKIPPED',
});

const FORBIDDEN_FLAGS = new Set([
  '--allow-red',
  '--red',
  '--bypass',
  '--force',
  '--skip-guard',
  '--no-guard',
]);

const SECRET_REDACT_PATTERNS = [
  /-----BEGIN\s+(?:[A-Z0-9]+\s+)?PRIVATE\s+KEY-----[\s\S]*?-----END\s+(?:[A-Z0-9]+\s+)?PRIVATE\s+KEY-----/g,
  /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g,
  /\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})\b/g,
  /\bAIza[0-9A-Za-z\-_]{35}\b/g,
  /\bsk-(?:proj-|live-|test-)?[A-Za-z0-9]{20,}\b/g,
  /\bxox[baprs]-[0-9A-Za-z-]{10,}\b/g,
  /"private_key"\s*:\s*"[^"]+"/g,
];

function redactText(text) {
  if (!text) return '';
  let out = String(text);
  for (const re of SECRET_REDACT_PATTERNS) {
    out = out.replace(re, '[REDACTED]');
  }
  return out;
}

export function parseGateArgs(argv) {
  const opts = {
    mode: GATE_MODES.FAST,
    repo: process.cwd(),
    baseline: undefined,
    allow: [],
    maxFiles: undefined,
    zones: undefined,
    task: undefined,
    runEmulator: false,
    json: false,
    help: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (FORBIDDEN_FLAGS.has(arg)) {
      throw new Error(`Security violation: forbidden flag "${arg}".`);
    }
    if (arg === '--help' || arg === '-h') {
      opts.help = true;
      continue;
    }
    if (arg === '--json') {
      opts.json = true;
      continue;
    }
    if (arg === '--run-emulator') {
      opts.runEmulator = true;
      continue;
    }
    const nextValue = () => {
      if (i + 1 >= argv.length) {
        throw new Error(`Missing value for flag "${arg}".`);
      }
      return argv[++i];
    };
    if (arg === '--mode') {
      const m = nextValue().toLowerCase();
      if (m !== GATE_MODES.FAST && m !== GATE_MODES.FULL && m !== GATE_MODES.CONDITIONAL) {
        throw new Error(`Invalid --mode "${m}". Expected fast, full, or conditional.`);
      }
      opts.mode = m;
    } else if (arg === '--repo') {
      opts.repo = nextValue();
    } else if (arg === '--baseline') {
      opts.baseline = nextValue();
    } else if (arg === '--max-files') {
      const raw = nextValue();
      if (!/^\d+$/.test(raw)) {
        throw new Error(`Invalid --max-files integer: ${raw}`);
      }
      opts.maxFiles = Number.parseInt(raw, 10);
    } else if (arg === '--allow') {
      const raw = nextValue();
      for (const item of raw.split(',')) {
        const trimmed = item.trim();
        if (trimmed) opts.allow.push(trimmed);
      }
    } else if (arg === '--zone' || arg === '--zones') {
      opts.zones = nextValue();
    } else if (arg === '--task') {
      opts.task = nextValue();
    } else {
      throw new Error(`Unknown CLI argument: ${arg}`);
    }
  }
  return opts;
}

function runGit(repoPath, args) {
  return execFileSync(
    'git',
    [
      '-C',
      repoPath,
      '-c',
      'core.quotePath=false',
      '-c',
      'core.fsmonitor=false',
      ...args,
    ],
    {
      encoding: 'utf8',
      maxBuffer: 16 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'pipe'],
    }
  );
}

function runNpmScript(repoPath, scriptName, timeoutMs = 180000) {
  if (!/^[a-z0-9:_-]+$/i.test(scriptName)) {
    throw new Error(`Invalid npm script name: ${scriptName}`);
  }
  const npmArgs = scriptName === 'test' ? ['test'] : ['run', scriptName];
  if (process.platform === 'win32') {
    const cmdLine = `npm ${npmArgs.join(' ')}`;
    return execFileSync('cmd.exe', ['/d', '/s', '/c', cmdLine], {
      cwd: repoPath,
      encoding: 'utf8',
      timeout: timeoutMs,
      maxBuffer: 16 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  }
  return execFileSync('npm', npmArgs, {
    cwd: repoPath,
    encoding: 'utf8',
    timeout: timeoutMs,
    maxBuffer: 16 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

function runNodeTestFile(repoPath, relTestFile, timeoutMs = 60000) {
  return execFileSync(process.execPath, ['--test', relTestFile], {
    cwd: repoPath,
    encoding: 'utf8',
    timeout: timeoutMs,
    maxBuffer: 16 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

export function evaluateConditionalChecks(files) {
  const changedPaths = files.map((f) => f.path);
  const allGreenOnly =
    files.length > 0 && files.every((f) => f.zone === ZONES.GREEN);

  const matchesAny = (patterns) =>
    changedPaths.filter((p) =>
      patterns.some((pat) => (typeof pat === 'string' ? p === pat : pat.test(p)))
    );

  const rulesTriggers = matchesAny([
    'firestore.rules',
    'firestore.v2.rules',
    'firestore.indexes.json',
    'scripts/setStagingTester.mjs',
    /^tests\/rules\//,
  ]);
  const repoTriggers = matchesAny([
    'lib/data/firestoreCodec.ts',
    'lib/data/firestoreRepository.ts',
    'lib/data/firestoreRepositoryV2.ts',
    'lib/data/observedVersion.ts',
    'lib/data/repository.ts',
    'lib/data/sharedReads.ts',
    'lib/firestore.ts',
    'lib/auth.ts',
    'lib/accountStorage.ts',
    'hooks/useCloudWorkspace.ts',
    'hooks/useRealtimeWorkspace.ts',
    /^tests\/repository\//,
  ]);
  const schemaTriggers = matchesAny([
    'firestore.v2.rules',
    'scripts/composeFirestoreV2.ts',
    'lib/data/firestoreCodec.ts',
    'lib/data/firestoreRepositoryV2.ts',
    'lib/data/observedVersion.ts',
    /^tests\/schema\//,
  ]);
  const pwaTriggers = matchesAny([
    'lib/pwaUpdate.ts',
    'lib/pwa-update-worker.js',
    'vite.config.ts',
    'index.html',
    'metadata.json',
    /^public\/pwa-.*\.png$/i,
    /^assets\/staging\//,
    'tests/pwaUpdate.test.ts',
  ]);

  return {
    uiOnly: allGreenOnly || changedPaths.length === 0,
    checks: [
      {
        id: 'rules',
        label: 'Firestore Rules & Staging Tester',
        requiresEmulator: true,
        cloudAccess: false,
        npmScript: 'test:rules',
        triggered: !allGreenOnly && rulesTriggers.length > 0,
        triggers: rulesTriggers,
      },
      {
        id: 'repository',
        label: 'Firestore Repository (Auth + Firestore Emulator)',
        requiresEmulator: true,
        cloudAccess: false,
        npmScript: 'test:repository',
        triggered: !allGreenOnly && repoTriggers.length > 0,
        triggers: repoTriggers,
      },
      {
        id: 'schema',
        label: 'Firestore Schema & V2 Manifest (Emulator)',
        requiresEmulator: true,
        cloudAccess: false,
        npmScript: 'test:schema',
        triggered: !allGreenOnly && schemaTriggers.length > 0,
        triggers: schemaTriggers,
      },
      {
        id: 'schema-v2',
        label: 'Firestore Schema V2 & composed Rules (Auth + Firestore Emulator)',
        requiresEmulator: true,
        cloudAccess: false,
        npmScript: 'test:schema-v2',
        triggered: !allGreenOnly && schemaTriggers.length > 0,
        triggers: schemaTriggers,
      },
      {
        id: 'pwa-regression',
        label: 'PWA Update & Manifest Regression',
        requiresEmulator: false,
        cloudAccess: false,
        testFile: 'tests/pwaUpdate.test.ts',
        triggered: pwaTriggers.length > 0,
        triggers: pwaTriggers,
      },
    ],
  };
}

function runGitDiffCheck(repoPath, baselineSha, headSha, files) {
  const issues = [];
  const checkCmd = (args, label) => {
    try {
      runGit(repoPath, args);
    } catch (err) {
      const e = err;
      const msg = redactText(
        (e && e.stdout ? e.stdout.toString() : '') +
          (e && e.stderr ? e.stderr.toString() : '')
      ).trim();
      issues.push(`${label}: ${msg || 'whitespace or conflict marker error'}`);
    }
  };

  checkCmd(['diff', '--no-ext-diff', '--check'], 'unstaged diff');
  checkCmd(['diff', '--no-ext-diff', '--cached', '--check'], 'staged diff');
  if (baselineSha && headSha && baselineSha !== headSha) {
    checkCmd(
      ['diff', '--no-ext-diff', '--check', baselineSha, headSha],
      'committed diff vs baseline'
    );
  }

  // Also check untracked/changed working files for leftover git conflict markers
  for (const f of files) {
    const full = path.join(repoPath, ...f.path.split('/'));
    try {
      const st = fs.lstatSync(full);
      if (!st.isFile() || st.size > 1024 * 1024) continue;
      const buf = fs.readFileSync(full);
      if (buf.subarray(0, 4096).includes(0)) continue;
      const lines = buf.toString('utf8').split(/\r?\n/);
      for (let i = 0; i < lines.length; i++) {
        if (/^(?:<<<<<<< |=======$|>>>>>>> )/.test(lines[i])) {
          issues.push(`Unresolved conflict marker in ${f.path}:${i + 1}`);
          break;
        }
      }
    } catch {
      // Ignore deleted/missing files
    }
  }

  return issues;
}

function makeStep(name, status, durationMs, detail) {
  return {
    name,
    status,
    durationMs: Math.round(durationMs),
    detail,
  };
}

export function runQualityGate(rawOptions = {}, env = process.env) {
  const gateStart = performance.now();
  const mode = rawOptions.mode || GATE_MODES.FAST;
  const repoPath = path.resolve(rawOptions.repo || process.cwd());
  const skipSteps = new Set(Array.isArray(rawOptions.skipSteps) ? rawOptions.skipSteps : []);
  if (skipSteps.has('ai-guard')) {
    throw new Error('Security violation: "ai-guard" cannot be skipped.');
  }
  const steps = [];
  let failedStepName = null;
  let guardResult = null;

  const skipRemaining = (name, reason) => {
    steps.push(makeStep(name, STEP_STATUS.SKIPPED, 0, reason));
  };

  // Step 1: AI-GUARD (always required first, fail-fast)
  {
    const t0 = performance.now();
    try {
      guardResult = runGuard(
        {
          repo: repoPath,
          baseline: rawOptions.baseline,
          allow: rawOptions.allow,
          maxFiles: rawOptions.maxFiles,
          zones: rawOptions.zones,
          task: rawOptions.task,
        },
        env
      );
      const dt = performance.now() - t0;
      if (guardResult.passed) {
        steps.push(
          makeStep(
            'ai-guard',
            STEP_STATUS.PASS,
            dt,
            `Checked ${guardResult.changedCount} file(s); zones=[${guardResult.allowedZones.join(',')}]`
          )
        );
      } else {
        failedStepName = 'ai-guard';
        const summary = guardResult.violations
          .map((v) => `${v.path}: ${v.reason}`)
          .join('; ');
        steps.push(makeStep('ai-guard', STEP_STATUS.FAIL, dt, redactText(summary)));
      }
    } catch (err) {
      const dt = performance.now() - t0;
      failedStepName = 'ai-guard';
      steps.push(
        makeStep(
          'ai-guard',
          STEP_STATUS.FAIL,
          dt,
          redactText(err instanceof Error ? err.message : String(err))
        )
      );
    }
  }

  // Step 2: Git diff check (fast & full modes)
  if ((mode === GATE_MODES.FAST || mode === GATE_MODES.FULL) && !skipSteps.has('git-diff-check')) {
    if (failedStepName) {
      skipRemaining('git-diff-check', `Blocked by previous failure (${failedStepName})`);
    } else {
      const t0 = performance.now();
      const issues = runGitDiffCheck(
        guardResult.repo,
        guardResult.baseline,
        guardResult.head,
        guardResult.files
      );
      const dt = performance.now() - t0;
      if (issues.length === 0) {
        steps.push(
          makeStep('git-diff-check', STEP_STATUS.PASS, dt, 'No diff whitespace/conflict issues')
        );
      } else {
        failedStepName = 'git-diff-check';
        steps.push(
          makeStep('git-diff-check', STEP_STATUS.FAIL, dt, issues.join('; '))
        );
      }
    }
  } else {
    skipRemaining(
      'git-diff-check',
      skipSteps.has('git-diff-check')
        ? 'Skipped by hook profile (already checked at commit)'
        : 'Not part of conditional-only mode'
    );
  }

  // Step 3: Typecheck (fast & full modes)
  if ((mode === GATE_MODES.FAST || mode === GATE_MODES.FULL) && !skipSteps.has('typecheck')) {
    if (failedStepName) {
      skipRemaining('typecheck', `Blocked by previous failure (${failedStepName})`);
    } else {
      const t0 = performance.now();
      try {
        runNpmScript(guardResult.repo, 'typecheck');
        steps.push(
          makeStep('typecheck', STEP_STATUS.PASS, performance.now() - t0, 'npm run typecheck passed')
        );
      } catch (err) {
        const dt = performance.now() - t0;
        failedStepName = 'typecheck';
        const e = err;
        const msg = redactText(
          (e && e.stdout ? e.stdout.toString() : '') ||
            (e && e.stderr ? e.stderr.toString() : '') ||
            (err instanceof Error ? err.message : String(err))
        )
          .trim()
          .split(/\r?\n/)
          .slice(-5)
          .join(' | ');
        steps.push(makeStep('typecheck', STEP_STATUS.FAIL, dt, msg || 'typecheck failed'));
      }
    }
  } else {
    skipRemaining(
      'typecheck',
      skipSteps.has('typecheck')
        ? 'Skipped by hook profile (checked in pre-commit)'
        : 'Not part of conditional-only mode'
    );
  }

  // Step 4: Unit tests (fast & full modes)
  if ((mode === GATE_MODES.FAST || mode === GATE_MODES.FULL) && !skipSteps.has('unit-tests')) {
    if (failedStepName) {
      skipRemaining('unit-tests', `Blocked by previous failure (${failedStepName})`);
    } else {
      const t0 = performance.now();
      try {
        runNpmScript(guardResult.repo, 'test');
        steps.push(
          makeStep('unit-tests', STEP_STATUS.PASS, performance.now() - t0, 'npm test passed')
        );
      } catch (err) {
        const dt = performance.now() - t0;
        failedStepName = 'unit-tests';
        const e = err;
        const msg = redactText(
          (e && e.stderr ? e.stderr.toString() : '') ||
            (e && e.stdout ? e.stdout.toString() : '') ||
            (err instanceof Error ? err.message : String(err))
        )
          .trim()
          .split(/\r?\n/)
          .slice(-5)
          .join(' | ');
        steps.push(makeStep('unit-tests', STEP_STATUS.FAIL, dt, msg || 'unit tests failed'));
      }
    }
  } else {
    skipRemaining(
      'unit-tests',
      skipSteps.has('unit-tests')
        ? 'Skipped by hook profile (deferred to pre-push)'
        : 'Not part of conditional-only mode'
    );
  }

  // Step 5: Build (full mode only)
  if (mode === GATE_MODES.FULL && !skipSteps.has('build')) {
    if (failedStepName) {
      skipRemaining('build', `Blocked by previous failure (${failedStepName})`);
    } else {
      const t0 = performance.now();
      try {
        runNpmScript(guardResult.repo, 'build');
        steps.push(
          makeStep('build', STEP_STATUS.PASS, performance.now() - t0, 'npm run build passed')
        );
      } catch (err) {
        const dt = performance.now() - t0;
        failedStepName = 'build';
        const e = err;
        const msg = redactText(
          (e && e.stderr ? e.stderr.toString() : '') ||
            (e && e.stdout ? e.stdout.toString() : '') ||
            (err instanceof Error ? err.message : String(err))
        )
          .trim()
          .split(/\r?\n/)
          .slice(-5)
          .join(' | ');
        steps.push(makeStep('build', STEP_STATUS.FAIL, dt, msg || 'build failed'));
      }
    }
  } else {
    skipRemaining('build', `Skipped in ${mode} mode`);
  }

  // Step 6: Conditional Gate evaluation (never auto-runs Emulator for UI tasks; never accesses Firebase cloud)
  const conditionalPlan = guardResult
    ? evaluateConditionalChecks(guardResult.files)
    : { uiOnly: true, checks: [] };

  const conditionalResults = [];
  for (const check of conditionalPlan.checks) {
    if (failedStepName) {
      conditionalResults.push({
        ...check,
        status: STEP_STATUS.SKIPPED,
        durationMs: 0,
        detail: `Blocked by previous failure (${failedStepName})`,
      });
      continue;
    }

    if (!check.triggered) {
      conditionalResults.push({
        ...check,
        status: STEP_STATUS.SKIPPED,
        durationMs: 0,
        detail: conditionalPlan.uiOnly
          ? 'Not triggered (UI-only / no changes; Emulator skipped)'
          : 'Not triggered by changed paths',
      });
      continue;
    }

    // Triggered check:
    if (check.requiresEmulator) {
      if (mode === GATE_MODES.CONDITIONAL && rawOptions.runEmulator && !conditionalPlan.uiOnly) {
        const t0 = performance.now();
        try {
          runNpmScript(guardResult.repo, check.npmScript, 240000);
          conditionalResults.push({
            ...check,
            status: STEP_STATUS.PASS,
            durationMs: Math.round(performance.now() - t0),
            detail: `Local emulator suite ${check.npmScript} passed (no Firebase cloud)`,
          });
        } catch (err) {
          failedStepName = `conditional:${check.id}`;
          conditionalResults.push({
            ...check,
            status: STEP_STATUS.FAIL,
            durationMs: Math.round(performance.now() - t0),
            detail: redactText(err instanceof Error ? err.message : String(err)),
          });
        }
      } else {
        conditionalResults.push({
          ...check,
          status: STEP_STATUS.SKIPPED,
          durationMs: 0,
          detail: `Triggered by [${check.triggers.join(', ')}]; emulator not auto-run (run "npm run ${check.npmScript}" in trusted env)`,
        });
      }
    } else if (check.testFile) {
      const targetTestPath = path.join(guardResult.repo, ...check.testFile.split('/'));
      if (mode === GATE_MODES.CONDITIONAL && fs.existsSync(targetTestPath)) {
        const t0 = performance.now();
        try {
          runNodeTestFile(guardResult.repo, check.testFile);
          conditionalResults.push({
            ...check,
            status: STEP_STATUS.PASS,
            durationMs: Math.round(performance.now() - t0),
            detail: `Ran ${check.testFile}`,
          });
        } catch (err) {
          failedStepName = `conditional:${check.id}`;
          conditionalResults.push({
            ...check,
            status: STEP_STATUS.FAIL,
            durationMs: Math.round(performance.now() - t0),
            detail: redactText(err instanceof Error ? err.message : String(err)),
          });
        }
      } else {
        conditionalResults.push({
          ...check,
          status: STEP_STATUS.SKIPPED,
          durationMs: 0,
          detail: `Triggered by [${check.triggers.join(', ')}]; skipped in ${mode} mode`,
        });
      }
    }
  }

  const totalDurationMs = Math.round(performance.now() - gateStart);
  const passed = failedStepName === null;

  return {
    passed,
    exitCode: passed ? 0 : 1,
    mode,
    repo: guardResult ? guardResult.repo : repoPath,
    totalDurationMs,
    steps,
    conditional: {
      uiOnly: conditionalPlan.uiOnly,
      checks: conditionalResults,
    },
  };
}

function formatGateReport(result) {
  const lines = [
    `QUALITY GATE (${result.mode.toUpperCase()}): ${result.passed ? 'PASS' : 'FAIL'}`,
    `Repo: ${result.repo}`,
    `Total duration: ${result.totalDurationMs}ms | Exit code: ${result.exitCode}`,
    'Steps:',
  ];
  for (const step of result.steps) {
    lines.push(
      `  - [${step.status}] ${step.name} (${step.durationMs}ms): ${step.detail}`
    );
  }
  lines.push(`Conditional Gate (uiOnly=${result.conditional.uiOnly}, cloudAccess=false):`);
  for (const c of result.conditional.checks) {
    lines.push(
      `  - [${c.status}] ${c.id} (${c.durationMs}ms): ${c.detail}`
    );
  }
  return lines.join('\n');
}

function printHelp() {
  console.log(
    [
      'Usage: node scripts/quality-gate.mjs [options]',
      '',
      'Options:',
      '  --mode <fast|full|conditional>  Gate mode (default: fast)',
      '  --repo <path>                   Target git repo (default: cwd)',
      '  --baseline <ref>                Baseline commit/ref',
      '  --allow <paths>                 Exact relative file paths',
      '  --max-files <n>                 Maximum unique affected files',
      '  --zones <list>                  Allowed zones: green (default) or green,yellow',
      '  --task <file.json>              External task spec JSON outside --repo',
      '  --run-emulator                  In conditional mode, run triggered local emulator suites (never for UI-only)',
      '  --json                          Print JSON report',
      '  --help                          Show this help',
    ].join('\n')
  );
}

function isMainModule() {
  if (!process.argv[1]) return false;
  try {
    const entryUrl = pathToFileURL(fs.realpathSync(process.argv[1])).href;
    return import.meta.url === entryUrl;
  } catch {
    return false;
  }
}

if (isMainModule()) {
  try {
    const cli = parseGateArgs(process.argv.slice(2));
    if (cli.help) {
      printHelp();
      process.exit(0);
    }
    const result = runQualityGate(cli);
    if (cli.json) {
      console.log(JSON.stringify(result, null, 2));
    } else {
      console.log(formatGateReport(result));
    }
    process.exit(result.exitCode);
  } catch (err) {
    console.error(
      `QUALITY GATE ERROR: ${redactText(err instanceof Error ? err.message : String(err))}`
    );
    process.exit(2);
  }
}
