import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  STEP_STATUS,
  evaluateConditionalChecks,
  runQualityGate,
} from '../scripts/quality-gate.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const GATE_SCRIPT_PATH = path.join(REPO_ROOT, 'scripts', 'quality-gate.mjs');

const tempDirs: string[] = [];

function makeTempDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function git(repoDir: string, args: string[]): string {
  return execFileSync('git', ['-C', repoDir, ...args], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

function writeRepoFile(repoDir: string, relPath: string, content: string): void {
  const fullPath = path.join(repoDir, ...relPath.split('/'));
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  fs.writeFileSync(fullPath, content, 'utf8');
}

interface FixtureScriptOptions {
  typecheckCode?: number;
  testCode?: number;
  buildCode?: number;
  typecheckSecretLeak?: string;
  markerFile?: string;
}

function createGateFixtureRepo(scriptOpts: FixtureScriptOptions = {}): {
  repoDir: string;
  baselineSha: string;
} {
  const repoDir = makeTempDir('quality-gate-repo-');
  const helperDir = makeTempDir('quality-gate-helper-');
  const runnerPath = path.join(helperDir, 'step-runner.mjs');
  fs.writeFileSync(
    runnerPath,
    [
      "import fs from 'node:fs';",
      'const [stepName, codeStr, markerFile, extraLog] = process.argv.slice(2);',
      'if (markerFile) fs.appendFileSync(markerFile, `${stepName}\\n`);',
      'if (extraLog) console.error(extraLog);',
      'process.exit(Number.parseInt(codeStr, 10));',
    ].join('\n'),
    'utf8'
  );

  git(repoDir, ['init']);
  git(repoDir, ['config', 'user.email', 'gate-test@example.com']);
  git(repoDir, ['config', 'user.name', 'Quality Gate Test']);

  const makeScript = (stepName: string, code = 0, extraLog = '') => {
    const args = [
      JSON.stringify(runnerPath),
      JSON.stringify(stepName),
      JSON.stringify(String(code)),
      JSON.stringify(scriptOpts.markerFile ?? ''),
      JSON.stringify(extraLog),
    ];
    return `node ${args.join(' ')}`;
  };

  const pkg = {
    name: 'gate-fixture',
    private: true,
    scripts: {
      typecheck: makeScript(
        'typecheck',
        scriptOpts.typecheckCode ?? 0,
        scriptOpts.typecheckSecretLeak ?? ''
      ),
      test: makeScript('test', scriptOpts.testCode ?? 0),
      build: makeScript('build', scriptOpts.buildCode ?? 0),
    },
  };

  writeRepoFile(repoDir, 'package.json', JSON.stringify(pkg, null, 2) + '\n');
  writeRepoFile(repoDir, 'styles/theme.css', '.card { color: #111; }\n');
  writeRepoFile(repoDir, 'index.css', ':root { --bg: #fff; }\n');
  git(repoDir, ['add', '.']);
  git(repoDir, ['commit', '-m', 'chore: gate baseline']);
  const baselineSha = git(repoDir, ['rev-parse', 'HEAD']).trim();
  return { repoDir, baselineSha };
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir && fs.existsSync(dir)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe('Quality Gate conditional classification', () => {
  test('never triggers Emulator checks for UI-only GREEN or YELLOW calculation changes', () => {
    const greenPlan = evaluateConditionalChecks([
      { path: 'styles/theme.css', zone: 'GREEN' },
      { path: 'index.css', zone: 'GREEN' },
    ]);
    assert.equal(greenPlan.uiOnly, true);
    assert.ok(greenPlan.checks.every((c) => c.triggered === false));

    const yellowCalcPlan = evaluateConditionalChecks([
      { path: 'lib/data/revenue.ts', zone: 'YELLOW' },
      { path: 'components/Dashboard.tsx', zone: 'YELLOW' },
    ]);
    assert.equal(yellowCalcPlan.uiOnly, false);
    assert.ok(yellowCalcPlan.checks.every((c) => c.triggered === false));
  });

  test('triggers specific Emulator/PWA checks only for matching RED/PWA files without cloud access', () => {
    const rulesPlan = evaluateConditionalChecks([
      { path: 'firestore.rules', zone: 'RED' },
    ]);
    assert.equal(rulesPlan.checks.find((c) => c.id === 'rules')?.triggered, true);
    assert.equal(rulesPlan.checks.find((c) => c.id === 'repository')?.triggered, false);

    const v2Plan = evaluateConditionalChecks([
      { path: 'lib/data/firestoreRepositoryV2.ts', zone: 'RED' },
    ]);
    assert.equal(v2Plan.checks.find((c) => c.id === 'repository')?.triggered, true);
    assert.equal(v2Plan.checks.find((c) => c.id === 'schema')?.triggered, true);
    assert.equal(v2Plan.checks.find((c) => c.id === 'schema-v2')?.triggered, true);

    const pwaPlan = evaluateConditionalChecks([
      { path: 'lib/pwaUpdate.ts', zone: 'RED' },
    ]);
    assert.equal(pwaPlan.checks.find((c) => c.id === 'pwa-regression')?.triggered, true);
    assert.ok(pwaPlan.checks.every((c) => c.cloudAccess === false));
  });
});

describe('Quality Gate pipeline execution & fail-fast', () => {
  test('Fast Gate passes for valid GREEN edit and skips build & emulator checks', () => {
    const { repoDir, baselineSha } = createGateFixtureRepo();
    writeRepoFile(repoDir, 'styles/theme.css', '.card { color: #222; }\n');

    const res = runQualityGate({
      mode: 'fast',
      repo: repoDir,
      baseline: baselineSha,
      allow: ['styles/theme.css'],
      maxFiles: 1,
    });

    assert.equal(res.passed, true);
    assert.equal(res.exitCode, 0);
    assert.equal(res.steps.find((s) => s.name === 'ai-guard')?.status, STEP_STATUS.PASS);
    assert.equal(res.steps.find((s) => s.name === 'git-diff-check')?.status, STEP_STATUS.PASS);
    assert.equal(res.steps.find((s) => s.name === 'typecheck')?.status, STEP_STATUS.PASS);
    assert.equal(res.steps.find((s) => s.name === 'unit-tests')?.status, STEP_STATUS.PASS);
    assert.equal(res.steps.find((s) => s.name === 'build')?.status, STEP_STATUS.SKIPPED);
    assert.ok(res.conditional.checks.every((c) => c.status === STEP_STATUS.SKIPPED));
  });

  test('Full Gate passes including build while keeping UI emulator checks SKIPPED', () => {
    const { repoDir, baselineSha } = createGateFixtureRepo();
    writeRepoFile(repoDir, 'styles/theme.css', '.card { color: #333; }\n');

    const res = runQualityGate({
      mode: 'full',
      repo: repoDir,
      baseline: baselineSha,
      allow: ['styles/theme.css'],
      maxFiles: 1,
    });

    assert.equal(res.passed, true);
    assert.equal(res.exitCode, 0);
    assert.equal(res.steps.find((s) => s.name === 'build')?.status, STEP_STATUS.PASS);
    assert.ok(res.conditional.checks.every((c) => c.status === STEP_STATUS.SKIPPED));
  });

  test('Fail-fast: AI Guard failure blocks git-diff-check, typecheck, unit-tests, and build', () => {
    const markerDir = makeTempDir('gate-marker-');
    const markerFile = path.join(markerDir, 'executed.log');
    const { repoDir, baselineSha } = createGateFixtureRepo({ markerFile });
    writeRepoFile(repoDir, 'index.css', ':root { --bg: #000; }\n'); // outside allowlist

    const res = runQualityGate({
      mode: 'full',
      repo: repoDir,
      baseline: baselineSha,
      allow: ['styles/theme.css'],
      maxFiles: 1,
    });

    assert.equal(res.passed, false);
    assert.equal(res.exitCode, 1);
    assert.equal(res.steps.find((s) => s.name === 'ai-guard')?.status, STEP_STATUS.FAIL);
    assert.equal(res.steps.find((s) => s.name === 'git-diff-check')?.status, STEP_STATUS.SKIPPED);
    assert.equal(res.steps.find((s) => s.name === 'typecheck')?.status, STEP_STATUS.SKIPPED);
    assert.equal(res.steps.find((s) => s.name === 'unit-tests')?.status, STEP_STATUS.SKIPPED);
    assert.equal(res.steps.find((s) => s.name === 'build')?.status, STEP_STATUS.SKIPPED);
    assert.equal(fs.existsSync(markerFile), false);
  });

  test('Fail-fast: conflict marker fails git-diff-check and blocks typecheck, unit-tests, and build', () => {
    const markerDir = makeTempDir('gate-marker-');
    const markerFile = path.join(markerDir, 'executed.log');
    const { repoDir, baselineSha } = createGateFixtureRepo({ markerFile });
    writeRepoFile(
      repoDir,
      'styles/theme.css',
      '<<<<<<< HEAD\n.card { color: #111; }\n=======\n.card { color: #222; }\n>>>>>>> branch\n'
    );

    const res = runQualityGate({
      mode: 'full',
      repo: repoDir,
      baseline: baselineSha,
      allow: ['styles/theme.css'],
      maxFiles: 1,
    });

    assert.equal(res.passed, false);
    assert.equal(res.steps.find((s) => s.name === 'ai-guard')?.status, STEP_STATUS.PASS);
    assert.equal(res.steps.find((s) => s.name === 'git-diff-check')?.status, STEP_STATUS.FAIL);
    assert.equal(res.steps.find((s) => s.name === 'typecheck')?.status, STEP_STATUS.SKIPPED);
    assert.equal(res.steps.find((s) => s.name === 'unit-tests')?.status, STEP_STATUS.SKIPPED);
    assert.equal(res.steps.find((s) => s.name === 'build')?.status, STEP_STATUS.SKIPPED);
    assert.equal(fs.existsSync(markerFile), false);
  });

  test('Fail-fast: typecheck failure blocks unit-tests and build and redacts secret leaks in logs', () => {
    const markerDir = makeTempDir('gate-marker-');
    const markerFile = path.join(markerDir, 'executed.log');
    const fakeSecret = ['ghp_', 'LeakedTypecheckToken9876543210'].join('');
    const { repoDir, baselineSha } = createGateFixtureRepo({
      markerFile,
      typecheckCode: 1,
      typecheckSecretLeak: `Error with token ${fakeSecret}`,
    });
    writeRepoFile(repoDir, 'styles/theme.css', '.card { color: #444; }\n');

    const res = runQualityGate({
      mode: 'full',
      repo: repoDir,
      baseline: baselineSha,
      allow: ['styles/theme.css'],
      maxFiles: 1,
    });

    assert.equal(res.passed, false);
    assert.equal(res.steps.find((s) => s.name === 'typecheck')?.status, STEP_STATUS.FAIL);
    assert.equal(res.steps.find((s) => s.name === 'unit-tests')?.status, STEP_STATUS.SKIPPED);
    assert.equal(res.steps.find((s) => s.name === 'build')?.status, STEP_STATUS.SKIPPED);
    const executed = fs.readFileSync(markerFile, 'utf8').trim().split(/\r?\n/);
    assert.deepEqual(executed, ['typecheck']);
    const typecheckDetail = res.steps.find((s) => s.name === 'typecheck')?.detail ?? '';
    assert.equal(typecheckDetail.includes(fakeSecret), false);
    assert.match(typecheckDetail, /\[REDACTED\]/);
  });

  test('Fail-fast: unit-tests failure blocks build in Full Gate', () => {
    const markerDir = makeTempDir('gate-marker-');
    const markerFile = path.join(markerDir, 'executed.log');
    const { repoDir, baselineSha } = createGateFixtureRepo({
      markerFile,
      testCode: 1,
    });
    writeRepoFile(repoDir, 'styles/theme.css', '.card { color: #555; }\n');

    const res = runQualityGate({
      mode: 'full',
      repo: repoDir,
      baseline: baselineSha,
      allow: ['styles/theme.css'],
      maxFiles: 1,
    });

    assert.equal(res.passed, false);
    assert.equal(res.steps.find((s) => s.name === 'unit-tests')?.status, STEP_STATUS.FAIL);
    assert.equal(res.steps.find((s) => s.name === 'build')?.status, STEP_STATUS.SKIPPED);
    const executed = fs.readFileSync(markerFile, 'utf8').trim().split(/\r?\n/);
    assert.deepEqual(executed, ['typecheck', 'test']);
  });

  test('CLI rejects forbidden flags (--allow-red, --skip-guard)', () => {
    for (const flag of ['--allow-red', '--skip-guard']) {
      let exitCode = 0;
      try {
        execFileSync('node', [GATE_SCRIPT_PATH, flag], {
          encoding: 'utf8',
          stdio: ['ignore', 'pipe', 'pipe'],
        });
      } catch (err: unknown) {
        exitCode = (err as { status?: number }).status ?? 1;
      }
      assert.equal(exitCode, 2);
    }
  });
});
