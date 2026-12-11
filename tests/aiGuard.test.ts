import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { ZONES, classifyPath, runGuard } from '../scripts/ai-guard.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const GUARD_SCRIPT_PATH = path.join(REPO_ROOT, 'scripts', 'ai-guard.mjs');

const tempDirs: string[] = [];

function makeTempDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function git(repoDir: string, args: string[], envOverrides?: Record<string, string>): string {
  return execFileSync('git', ['-C', repoDir, ...args], {
    encoding: 'utf8',
    env: envOverrides ? { ...process.env, ...envOverrides } : process.env,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

function writeRepoFile(repoDir: string, relPath: string, content: string): void {
  const fullPath = path.join(repoDir, ...relPath.split('/'));
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  fs.writeFileSync(fullPath, content, 'utf8');
}

function createFixtureRepo(): { repoDir: string; baselineSha: string } {
  const repoDir = makeTempDir('ai-guard-repo-');
  git(repoDir, ['init']);
  git(repoDir, ['config', 'user.email', 'test@example.com']);
  git(repoDir, ['config', 'user.name', 'AI Guard Test']);

  writeRepoFile(repoDir, 'index.css', ':root { --bg: #fff; }\n');
  writeRepoFile(repoDir, 'styles/theme.css', '.card { color: #111; }\n');
  writeRepoFile(repoDir, 'styles/custom theme.css', '.space { margin: 0; }\n');
  writeRepoFile(repoDir, 'components/icons.tsx', 'export const Icon = () => null;\n');
  writeRepoFile(repoDir, 'components/Dashboard.tsx', 'export const Dashboard = () => null;\n');
  writeRepoFile(repoDir, 'lib/auth.ts', 'export const authCheck = () => true;\n');
  writeRepoFile(repoDir, 'scripts/ai-guard.mjs', '// repo copy\n');
  writeRepoFile(repoDir, 'tests/aiGuard.test.ts', '// repo test\n');
  writeRepoFile(repoDir, 'package.json', '{"name":"fixture","private":true}\n');
  writeRepoFile(repoDir, '.gitignore', '.env.local\n');

  git(repoDir, ['add', '.']);
  git(repoDir, ['commit', '-m', 'chore: baseline']);
  const baselineSha = git(repoDir, ['rev-parse', 'HEAD']).trim();
  return { repoDir, baselineSha };
}

function runGuardCli(args: string[], envOverrides?: Record<string, string>): {
  status: number;
  stdout: string;
  stderr: string;
} {
  try {
    const stdout = execFileSync('node', [GUARD_SCRIPT_PATH, ...args], {
      encoding: 'utf8',
      env: envOverrides ? { ...process.env, ...envOverrides } : process.env,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return { status: 0, stdout, stderr: '' };
  } catch (err: unknown) {
    const e = err as { status?: number; stdout?: string | Buffer; stderr?: string | Buffer };
    return {
      status: typeof e.status === 'number' ? e.status : 1,
      stdout: e.stdout ? e.stdout.toString('utf8') : '',
      stderr: e.stderr ? e.stderr.toString('utf8') : '',
    };
  }
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir && fs.existsSync(dir)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe('AI-GUARD path classification', () => {
  test('classifies GREEN, YELLOW, RED and UNCLASSIFIED accurately', () => {
    assert.equal(classifyPath('index.css'), ZONES.GREEN);
    assert.equal(classifyPath('styles/theme.css'), ZONES.GREEN);
    assert.equal(classifyPath('components/icons.tsx'), ZONES.GREEN);
    assert.equal(classifyPath('public/pwa-192x192.png'), ZONES.GREEN);

    assert.equal(classifyPath('components/Dashboard.tsx'), ZONES.YELLOW);
    assert.equal(classifyPath('hooks/useBills.ts'), ZONES.YELLOW);
    assert.equal(classifyPath('utils/dateUtils.ts'), ZONES.YELLOW);
    assert.equal(classifyPath('lib/data/revenue.ts'), ZONES.YELLOW);

    assert.equal(classifyPath('lib/auth.ts'), ZONES.RED);
    assert.equal(classifyPath('LIB/AUTH.TS'), ZONES.RED);
    assert.equal(classifyPath('SCRIPTS/AI-GUARD.MJS'), ZONES.RED);
    assert.equal(classifyPath('firestore.rules'), ZONES.RED);
    assert.equal(classifyPath('vite.config.ts'), ZONES.RED);
    assert.equal(classifyPath('scripts/ai-guard.mjs'), ZONES.RED);
    assert.equal(classifyPath('tests/aiGuard.test.ts'), ZONES.RED);
    assert.equal(classifyPath('.env.example'), ZONES.RED);

    assert.equal(classifyPath('random/unknown.ts'), ZONES.UNCLASSIFIED);
    assert.equal(classifyPath('custom-root.css'), ZONES.UNCLASSIFIED);
    assert.equal(classifyPath('Styles/theme.css'), ZONES.UNCLASSIFIED);
  });
});

describe('AI-GUARD scope & security enforcement (isolated temp repos)', () => {
  test('1. GREEN in allowlist passes (including Windows backslash normalization & spaces)', () => {
    const { repoDir, baselineSha } = createFixtureRepo();
    writeRepoFile(repoDir, 'styles/theme.css', '.card { color: #222; }\n');
    writeRepoFile(repoDir, 'styles/custom theme.css', '.space { margin: 4px; }\n');

    const result = runGuard({
      repo: repoDir,
      baseline: baselineSha,
      allow: ['styles\\theme.css', 'styles/custom theme.css'],
      maxFiles: 2,
    });
    assert.equal(result.passed, true);
    assert.equal(result.changedCount, 2);
  });

  test('2. File outside allowlist fails', () => {
    const { repoDir, baselineSha } = createFixtureRepo();
    writeRepoFile(repoDir, 'index.css', ':root { --bg: #eee; }\n');

    const result = runGuard({
      repo: repoDir,
      baseline: baselineSha,
      allow: ['styles/theme.css'],
      maxFiles: 2,
    });
    assert.equal(result.passed, false);
    assert.ok(result.violations.some((v) => v.type === 'allowlist' && v.path === 'index.css'));
  });

  test('3. RED or UNCLASSIFIED file fails even if listed in allowlist', () => {
    const { repoDir, baselineSha } = createFixtureRepo();
    writeRepoFile(repoDir, 'lib/auth.ts', 'export const authCheck = () => false;\n');
    writeRepoFile(repoDir, 'unclassified/notes.txt', 'hello\n');

    const result = runGuard({
      repo: repoDir,
      baseline: baselineSha,
      allow: ['lib/auth.ts', 'unclassified/notes.txt'],
      maxFiles: 5,
    });
    assert.equal(result.passed, false);
    assert.ok(result.violations.some((v) => v.type === 'zone' && v.path === 'lib/auth.ts'));
    assert.ok(
      result.violations.some((v) => v.type === 'zone' && v.path === 'unclassified/notes.txt')
    );
  });

  test('4. Unauthorized modification to guard script, tests, or package.json fails', () => {
    const { repoDir, baselineSha } = createFixtureRepo();
    writeRepoFile(repoDir, 'scripts/ai-guard.mjs', '// tampered\n');
    writeRepoFile(repoDir, 'tests/aiGuard.test.ts', '// tampered test\n');
    writeRepoFile(repoDir, 'package.json', '{"name":"tampered"}\n');

    const result = runGuard({
      repo: repoDir,
      baseline: baselineSha,
      allow: ['scripts/ai-guard.mjs', 'tests/aiGuard.test.ts', 'package.json'],
      maxFiles: 5,
    });
    assert.equal(result.passed, false);
    assert.equal(
      result.violations.filter((v) => v.type === 'zone').length,
      3
    );
  });

  test('5. YELLOW requires explicit yellow zone authorization', () => {
    const { repoDir, baselineSha } = createFixtureRepo();
    writeRepoFile(repoDir, 'components/Dashboard.tsx', 'export const Dashboard = () => 1;\n');

    const denied = runGuard({
      repo: repoDir,
      baseline: baselineSha,
      allow: ['components/Dashboard.tsx'],
      maxFiles: 1,
    });
    assert.equal(denied.passed, false);

    const allowed = runGuard({
      repo: repoDir,
      baseline: baselineSha,
      zones: 'green,yellow',
      allow: ['components/Dashboard.tsx'],
      maxFiles: 1,
    });
    assert.equal(allowed.passed, true);
  });

  test('6. Untracked, deleted, and renamed files outside scope fail', () => {
    const { repoDir, baselineSha } = createFixtureRepo();
    writeRepoFile(repoDir, 'styles/untracked-extra.css', '.x{}\n');
    fs.unlinkSync(path.join(repoDir, 'index.css'));
    git(repoDir, ['mv', 'styles/theme.css', 'styles/theme-renamed.css']);

    const result = runGuard({
      repo: repoDir,
      baseline: baselineSha,
      allow: ['styles/theme.css'],
      maxFiles: 5,
    });
    assert.equal(result.passed, false);
    assert.ok(result.violations.some((v) => v.path === 'styles/untracked-extra.css'));
    assert.ok(result.violations.some((v) => v.path === 'index.css'));
    assert.ok(result.violations.some((v) => v.path === 'styles/theme-renamed.css'));
  });

  test('7. Committed changes beyond baseline fail even when working tree is clean', () => {
    const { repoDir, baselineSha } = createFixtureRepo();
    writeRepoFile(repoDir, 'index.css', ':root { --bg: #000; }\n');
    git(repoDir, ['add', 'index.css']);
    git(repoDir, ['commit', '-m', 'sneaky out-of-scope commit']);

    const result = runGuard({
      repo: repoDir,
      baseline: baselineSha,
      allow: ['styles/theme.css'],
      maxFiles: 1,
    });
    assert.equal(result.passed, false);
    assert.ok(result.violations.some((v) => v.type === 'allowlist' && v.path === 'index.css'));
  });

  test('8. Exceeding maxFiles fails', () => {
    const { repoDir, baselineSha } = createFixtureRepo();
    writeRepoFile(repoDir, 'index.css', ':root { --bg: #111; }\n');
    writeRepoFile(repoDir, 'styles/theme.css', '.card { color: #333; }\n');

    const result = runGuard({
      repo: repoDir,
      baseline: baselineSha,
      allow: ['index.css', 'styles/theme.css'],
      maxFiles: 1,
    });
    assert.equal(result.passed, false);
    assert.ok(result.violations.some((v) => v.type === 'max-files'));
  });

  test('9. Symlinks (git index mode 120000, committed 120000, and disk symlink when OS permits) fail', () => {
    const { repoDir, baselineSha } = createFixtureRepo();
    const blobSha = execFileSync('git', ['-C', repoDir, 'hash-object', '-w', '--stdin'], {
      input: 'lib/auth.ts',
      encoding: 'utf8',
    }).trim();
    git(repoDir, [
      'update-index',
      '--add',
      '--cacheinfo',
      `120000,${blobSha},styles/link.css`,
    ]);

    const result = runGuard({
      repo: repoDir,
      baseline: baselineSha,
      allow: ['styles/link.css'],
      maxFiles: 1,
    });
    assert.equal(result.passed, false);
    assert.ok(result.violations.some((v) => v.type === 'symlink'));

    // Committed git symlink (mode 120000) beyond baseline also fails
    git(repoDir, ['commit', '-m', 'add git symlink']);
    const committedSymlinkRes = runGuard({
      repo: repoDir,
      baseline: baselineSha,
      allow: ['styles/link.css'],
      maxFiles: 1,
    });
    assert.equal(committedSymlinkRes.passed, false);
    assert.ok(committedSymlinkRes.violations.some((v) => v.type === 'symlink'));

    // Also verify disk junction/symlink detection when OS/sandbox permits creating symlinks
    const repo2 = createFixtureRepo();
    const targetDir = makeTempDir('outside-target-');
    writeRepoFile(targetDir, 'secret.css', 'body{}');
    let diskSymlinkCreated = false;
    try {
      fs.symlinkSync(targetDir, path.join(repo2.repoDir, 'styles', 'ext'), 'junction');
      diskSymlinkCreated = true;
    } catch (err: unknown) {
      const code = (err as { code?: string }).code;
      if (code !== 'EPERM') throw err;
    }
    if (diskSymlinkCreated) {
      const result2 = runGuard({
        repo: repo2.repoDir,
        baseline: repo2.baselineSha,
        allow: ['styles/ext/secret.css'],
        maxFiles: 2,
      });
      assert.equal(result2.passed, false);
      assert.ok(result2.violations.some((v) => v.type === 'symlink'));
    }
  });

  test('10. Fake secrets and backup files fail without printing secret values', () => {
    const { repoDir, baselineSha } = createFixtureRepo();
    const fakePem = ['-----BEGIN ', 'PRIVATE KEY-----\nMIIEvFakeSecretValueDoNotPrint\n'].join('');
    const fakeToken = ['ghp_', 'FakeTestToken1234567890abcdef'].join('');
    writeRepoFile(repoDir, 'styles/theme.css', `/* ${fakePem} ${fakeToken} */\n`);
    writeRepoFile(
      repoDir,
      'backup-customers.json',
      JSON.stringify({ customers: [{ name: 'Test', phone: '0900000000' }] })
    );

    const cli = runGuardCli([
      '--repo',
      repoDir,
      '--baseline',
      baselineSha,
      '--allow',
      'styles/theme.css',
      '--max-files',
      '2',
    ]);
    assert.notEqual(cli.status, 0);
    const combinedOutput = `${cli.stdout}\n${cli.stderr}`;
    assert.match(combinedOutput, /redacted/i);
    assert.equal(combinedOutput.includes('MIIEvFakeSecretValueDoNotPrint'), false);
    assert.equal(combinedOutput.includes(fakeToken), false);
    assert.equal(combinedOutput.includes('0900000000'), false);
  });

  test('11. Rejects --allow-red, bypass env vars, and in-repo task file', () => {
    const { repoDir, baselineSha } = createFixtureRepo();
    const resFlag = runGuardCli([
      '--repo',
      repoDir,
      '--baseline',
      baselineSha,
      '--allow-red',
    ]);
    assert.equal(resFlag.status, 2);

    const resEnv = runGuardCli(['--repo', repoDir, '--baseline', baselineSha], {
      ALLOW_RED: '1',
    });
    assert.equal(resEnv.status, 2);

    writeRepoFile(
      repoDir,
      'task.json',
      JSON.stringify({ allow: ['styles/theme.css'], maxFiles: 1 })
    );
    const resTaskInRepo = runGuardCli([
      '--repo',
      repoDir,
      '--baseline',
      baselineSha,
      '--task',
      path.join(repoDir, 'task.json'),
    ]);
    assert.equal(resTaskInRepo.status, 2);
  });

  test('12. Runs from a trusted directory outside the untrusted workspace', () => {
    const trustedDir = makeTempDir('trusted-guard-');
    const externalGuard = path.join(trustedDir, 'ai-guard.mjs');
    const externalTask = path.join(trustedDir, 'task.json');
    fs.copyFileSync(GUARD_SCRIPT_PATH, externalGuard);

    const { repoDir, baselineSha } = createFixtureRepo();
    fs.writeFileSync(
      externalTask,
      JSON.stringify({
        taskId: 'KILO-GREEN-01',
        baseline: baselineSha,
        maxFiles: 1,
        allowedZones: ['GREEN'],
        allow: ['styles/theme.css'],
      }),
      'utf8'
    );

    // Valid edit passes via external trusted guard
    writeRepoFile(repoDir, 'styles/theme.css', '.card { color: #999; }\n');
    const okOut = execFileSync(
      'node',
      [externalGuard, '--repo', repoDir, '--task', externalTask],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }
    );
    assert.match(okOut, /AI-GUARD: PASS/);

    // Untrusted agent tampers with its local scripts/ai-guard.mjs -> external trusted guard still catches it!
    writeRepoFile(repoDir, 'scripts/ai-guard.mjs', 'process.exit(0);\n');
    let failedStatus = 0;
    try {
      execFileSync('node', [externalGuard, '--repo', repoDir, '--task', externalTask], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
      });
    } catch (err: unknown) {
      failedStatus = (err as { status?: number }).status ?? 1;
    }
    assert.equal(failedStatus, 1);

    // Auditing external --repo without explicit baseline is rejected
    assert.throws(
      () =>
        runGuard({
          repo: repoDir,
          allow: ['styles/theme.css'],
        }),
      /explicit --baseline/
    );
  });

  test('13. Detects Windows path case-mismatch / case-collision', () => {
    const { repoDir, baselineSha } = createFixtureRepo();
    if (process.platform === 'win32') {
      // Rename only case on NTFS disk while allowlist expects exact lowercase
      fs.renameSync(
        path.join(repoDir, 'styles', 'theme.css'),
        path.join(repoDir, 'styles', 'Theme.css')
      );
      const res = runGuard({
        repo: repoDir,
        baseline: baselineSha,
        allow: ['styles/theme.css'],
        maxFiles: 1,
      });
      assert.equal(res.passed, false);
      assert.ok(
        res.violations.some(
          (v: { type: string; reason: string }) =>
            v.type === 'symlink' || v.type === 'path' || /casing mismatch/i.test(v.reason)
        )
      );
    } else {
      writeRepoFile(repoDir, 'Styles/theme.css', '.card {}\n');
      const res = runGuard({
        repo: repoDir,
        baseline: baselineSha,
        allow: ['Styles/theme.css'],
        maxFiles: 1,
      });
      assert.equal(res.passed, false);
    }
  });
});
