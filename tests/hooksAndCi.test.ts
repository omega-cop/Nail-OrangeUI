import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { installHooks } from '../scripts/install-hooks.mjs';
import { runTrustedReview } from '../scripts/trusted-review.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');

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

function writeFile(targetPath: string, content: string): void {
  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  fs.writeFileSync(targetPath, content, 'utf8');
}

function copyDirRecursive(srcDir: string, destDir: string): void {
  fs.mkdirSync(destDir, { recursive: true });
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    const src = path.join(srcDir, entry.name);
    const dest = path.join(destDir, entry.name);
    if (entry.isDirectory()) {
      copyDirRecursive(src, dest);
    } else {
      fs.copyFileSync(src, dest);
    }
  }
}

function createTrustedCopy(): string {
  const trustedScriptsDir = makeTempDir('trusted-scripts-');
  for (const file of [
    'ai-guard.mjs',
    'quality-gate.mjs',
    'trusted-review.mjs',
    'install-hooks.mjs',
  ]) {
    fs.copyFileSync(
      path.join(REPO_ROOT, 'scripts', file),
      path.join(trustedScriptsDir, file)
    );
  }
  copyDirRecursive(
    path.join(REPO_ROOT, 'scripts', 'hooks'),
    path.join(trustedScriptsDir, 'hooks')
  );
  return trustedScriptsDir;
}

interface HookFixtureOptions {
  typecheckCode?: number;
  testCode?: number;
  markerFile?: string;
}

function createLocalFixtureRepo(opts: HookFixtureOptions = {}): {
  repoDir: string;
  baselineSha: string;
} {
  const repoDir = makeTempDir('hook-repo-');
  const helperDir = makeTempDir('hook-helper-');
  const runnerPath = path.join(helperDir, 'step-runner.mjs');
  writeFile(
    runnerPath,
    [
      "import fs from 'node:fs';",
      'const [stepName, codeStr, markerFile] = process.argv.slice(2);',
      'if (markerFile) fs.appendFileSync(markerFile, `${stepName}\\n`);',
      'process.exit(Number.parseInt(codeStr, 10));',
    ].join('\n')
  );

  const makeScript = (step: string, code = 0) =>
    `node ${JSON.stringify(runnerPath)} ${JSON.stringify(step)} ${JSON.stringify(String(code))} ${JSON.stringify(opts.markerFile ?? '')}`;

  git(repoDir, ['init', '-b', 'main']);
  git(repoDir, ['config', 'user.email', 'hook-test@example.com']);
  git(repoDir, ['config', 'user.name', 'Hook Test']);

  writeFile(
    path.join(repoDir, 'package.json'),
    JSON.stringify(
      {
        name: 'hook-fixture',
        private: true,
        scripts: {
          typecheck: makeScript('typecheck', opts.typecheckCode ?? 0),
          test: makeScript('test', opts.testCode ?? 0),
          build: makeScript('build', 0),
        },
      },
      null,
      2
    ) + '\n'
  );
  writeFile(path.join(repoDir, 'styles', 'theme.css'), '.card { color: #111; }\n');
  writeFile(path.join(repoDir, 'index.css'), ':root { --bg: #fff; }\n');

  git(repoDir, ['add', '.']);
  git(repoDir, ['commit', '-m', 'chore: baseline']);
  const baselineSha = git(repoDir, ['rev-parse', 'HEAD']).trim();
  return { repoDir, baselineSha };
}

function invokeInstalledHook(
  hooksDir: string,
  hookName: 'pre-commit' | 'pre-push',
  repoDir: string,
  stdinText?: string
): { status: number; stdout: string; stderr: string } {
  const hookScript = fs.readFileSync(path.join(hooksDir, hookName), 'utf8');
  const execLine = hookScript
    .split(/\r?\n/)
    .find((line) => line.startsWith('exec node '));
  assert.ok(execLine, `Missing exec line in ${hookName}`);

  const matches = [...execLine.matchAll(/'([^']+)'/g)].map((m) => m[1]);
  assert.equal(matches.length, 3, `Unexpected hook exec format: ${execLine}`);
  const [runnerPath, configPath, targetRepo] = matches;

  try {
    const stdout = execFileSync(
      process.execPath,
      [runnerPath, hookName, '--config', configPath, '--repo', targetRepo],
      {
        cwd: repoDir,
        input: stdinText,
        encoding: 'utf8',
        stdio: ['pipe', 'pipe', 'pipe'],
      }
    );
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

function validateBasicYamlStructure(yamlText: string, fileLabel: string): void {
  const lines = yamlText.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim() || line.trim().startsWith('#')) continue;
    assert.equal(
      line.includes('\t'),
      false,
      `${fileLabel}:${i + 1} contains tab character`
    );
    const indent = line.match(/^ */)?.[0].length ?? 0;
    assert.equal(
      indent % 2,
      0,
      `${fileLabel}:${i + 1} has odd indentation (${indent})`
    );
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

describe('Local Git Hooks (isolated fixtures, external trusted install)', () => {
  test('main repository has no core.hooksPath configured by tests', () => {
    let hooksPath = '';
    try {
      hooksPath = git(REPO_ROOT, ['config', '--local', '--get', 'core.hooksPath']).trim();
    } catch {
      hooksPath = '';
    }
    assert.equal(hooksPath, '');
  });

  test('1. Installs external trusted hooks and passes valid GREEN pre-commit & pre-push without repeating steps', () => {
    const trustedScriptsDir = createTrustedCopy();
    const hooksDir = makeTempDir('trusted-hooks-');
    const markerDir = makeTempDir('hook-marker-');
    const markerFile = path.join(markerDir, 'steps.log');
    const { repoDir, baselineSha } = createLocalFixtureRepo({ markerFile });

    const installRes = installHooks({
      repo: repoDir,
      hooksDir,
      trustedScriptsDir,
      baseline: baselineSha,
      allow: ['styles/theme.css'],
      maxFiles: 1,
      zones: 'green',
    });

    assert.equal(installRes.mode, 'core.hooksPath');
    assert.equal(
      git(repoDir, ['config', '--local', '--get', 'core.hooksPath']).trim(),
      hooksDir.replace(/\\/g, '/')
    );
    assert.match(
      fs.readFileSync(path.join(hooksDir, 'pre-commit'), 'utf8'),
      /NOT a security boundary/
    );

    writeFile(path.join(repoDir, 'styles', 'theme.css'), '.card { color: #222; }\n');
    git(repoDir, ['add', 'styles/theme.css']);

    const preCommit = invokeInstalledHook(hooksDir, 'pre-commit', repoDir);
    assert.equal(preCommit.status, 0);
    assert.match(preCommit.stdout, /\[AI-GUARD pre-commit\] PASS/);

    git(repoDir, ['commit', '--no-verify', '-m', 'style: valid green update']);
    const headSha = git(repoDir, ['rev-parse', 'HEAD']).trim();

    const prePush = invokeInstalledHook(
      hooksDir,
      'pre-push',
      repoDir,
      `refs/heads/main ${headSha} refs/heads/main ${baselineSha}\n`
    );
    assert.equal(prePush.status, 0);
    assert.match(prePush.stdout, /\[AI-GUARD pre-push\] PASS/);

    // pre-commit ran typecheck (not test); pre-push ran test (not repeating typecheck/build)
    const executed = fs.readFileSync(markerFile, 'utf8').trim().split(/\r?\n/);
    assert.deepEqual(executed, ['typecheck', 'test']);
  });

  test('2. Guard failure blocks pre-commit and bypassed commit is blocked at pre-push', () => {
    const trustedScriptsDir = createTrustedCopy();
    const hooksDir = makeTempDir('trusted-hooks-');
    const { repoDir, baselineSha } = createLocalFixtureRepo();

    installHooks({
      repo: repoDir,
      hooksDir,
      trustedScriptsDir,
      baseline: baselineSha,
      allow: ['styles/theme.css'],
      maxFiles: 1,
      zones: 'green',
    });

    writeFile(path.join(repoDir, 'index.css'), ':root { --bg: #000; }\n');
    git(repoDir, ['add', 'index.css']);

    const preCommitFail = invokeInstalledHook(hooksDir, 'pre-commit', repoDir);
    assert.equal(preCommitFail.status, 1);
    assert.match(preCommitFail.stdout, /\[AI-GUARD pre-commit\] FAIL/);

    // Simulate --no-verify bypass at commit time -> pre-push still blocks push
    git(repoDir, ['commit', '--no-verify', '-m', 'bypassed out-of-scope commit']);
    const headSha = git(repoDir, ['rev-parse', 'HEAD']).trim();
    const prePushFail = invokeInstalledHook(
      hooksDir,
      'pre-push',
      repoDir,
      `refs/heads/main ${headSha} refs/heads/main ${baselineSha}\n`
    );
    assert.equal(prePushFail.status, 1);
    assert.match(prePushFail.stdout, /\[AI-GUARD pre-push\] FAIL/);
  });

  test('3. Typecheck failure blocks pre-commit; unit test failure blocks pre-push', () => {
    const trustedScriptsDir = createTrustedCopy();
    const hooksDir1 = makeTempDir('trusted-hooks-tc-');
    const markerDir = makeTempDir('hook-marker-tc-');
    const markerFile = path.join(markerDir, 'steps.log');
    const fx1 = createLocalFixtureRepo({ typecheckCode: 1, markerFile });

    installHooks({
      repo: fx1.repoDir,
      hooksDir: hooksDir1,
      trustedScriptsDir,
      baseline: fx1.baselineSha,
      allow: ['styles/theme.css'],
      maxFiles: 1,
    });
    writeFile(path.join(fx1.repoDir, 'styles', 'theme.css'), '.card { color: #333; }\n');
    git(fx1.repoDir, ['add', 'styles/theme.css']);

    const tcFail = invokeInstalledHook(hooksDir1, 'pre-commit', fx1.repoDir);
    assert.equal(tcFail.status, 1);
    assert.deepEqual(
      fs.readFileSync(markerFile, 'utf8').trim().split(/\r?\n/),
      ['typecheck']
    );

    const hooksDir2 = makeTempDir('trusted-hooks-ut-');
    const fx2 = createLocalFixtureRepo({ typecheckCode: 0, testCode: 1 });
    installHooks({
      repo: fx2.repoDir,
      hooksDir: hooksDir2,
      trustedScriptsDir,
      baseline: fx2.baselineSha,
      allow: ['styles/theme.css'],
      maxFiles: 1,
    });
    writeFile(path.join(fx2.repoDir, 'styles', 'theme.css'), '.card { color: #444; }\n');
    git(fx2.repoDir, ['add', 'styles/theme.css']);

    const preCommitOk = invokeInstalledHook(hooksDir2, 'pre-commit', fx2.repoDir);
    assert.equal(preCommitOk.status, 0);

    git(fx2.repoDir, ['commit', '--no-verify', '-m', 'typecheck passes, unit test will fail']);
    const headSha = git(fx2.repoDir, ['rev-parse', 'HEAD']).trim();
    const prePushFail = invokeInstalledHook(
      hooksDir2,
      'pre-push',
      fx2.repoDir,
      `refs/heads/main ${headSha} refs/heads/main ${fx2.baselineSha}\n`
    );
    assert.equal(prePushFail.status, 1);
    assert.match(prePushFail.stdout, /\[AI-GUARD pre-push\] FAIL/);
  });

  test('4. Installer fails closed when hooks dir is inside the repo, its .git dir, or reached via link', () => {
    const trustedScriptsDir = createTrustedCopy();
    const { repoDir } = createLocalFixtureRepo();
    const linkParent = makeTempDir('hook-link-');
    const linkToRepo = path.join(linkParent, 'repo-link');
    fs.symlinkSync(repoDir, linkToRepo, process.platform === 'win32' ? 'junction' : 'dir');

    const rejected = [
      repoDir,
      path.join(repoDir, '.trusted-git-hooks'),
      path.join(repoDir, '.git', 'hooks'),
      path.join(linkToRepo, 'hooks'),
      path.dirname(repoDir),
      process.platform === 'win32' ? '\\\\?\\' + path.join(linkParent, 'x') : '//?/x',
    ];
    for (const hooksDir of rejected) {
      assert.throws(
        () => installHooks({ repo: repoDir, hooksDir, trustedScriptsDir, baseline: 'HEAD' }),
        /outside|not allowed|device/i,
        `should reject ${hooksDir}`
      );
    }
    if (process.platform === 'win32') {
      assert.throws(
        () => installHooks({ repo: repoDir, hooksDir: repoDir.toUpperCase() + '\\h', trustedScriptsDir }),
        /outside/
      );
    }
    assert.throws(
      () => installHooks({ repo: repoDir, hooksDir: makeTempDir('hooks-ok-'), trustedScriptsDir, dotGit: true }),
      /not supported/
    );
    assert.throws(() => git(repoDir, ['config', '--local', '--get', 'core.hooksPath']));
    assert.equal(fs.existsSync(path.join(repoDir, '.trusted-git-hooks')), false);

    const outsideHooks = makeTempDir('hooks-td-');
    const trustedInRepo = path.join(repoDir, 'trusted');
    copyDirRecursive(trustedScriptsDir, trustedInRepo);
    const linkToTrusted = path.join(linkParent, 'trusted-link');
    fs.symlinkSync(trustedInRepo, linkToTrusted, process.platform === 'win32' ? 'junction' : 'dir');
    for (const badTrusted of [trustedInRepo, linkToTrusted, path.join(repoDir, '.git'), path.join(linkParent, 'missing')]) {
      assert.throws(
        () => installHooks({ repo: repoDir, hooksDir: outsideHooks, trustedScriptsDir: badTrusted, baseline: 'HEAD' }),
        /outside|does not exist/i,
        `should reject trusted dir ${badTrusted}`
      );
    }
    assert.throws(() => git(repoDir, ['config', '--local', '--get', 'core.hooksPath']));

    const okDir = path.join(makeTempDir('hooks-parent-'), 'nested', 'hooks');
    const res = installHooks({ repo: repoDir, hooksDir: okDir, trustedScriptsDir, baseline: 'HEAD' });
    assert.equal(res.hooksDir, path.join(fs.realpathSync.native(path.dirname(path.dirname(okDir))), 'nested', 'hooks'));
  });

  test('5. pre-push checks every ref, rejects deletes, non-HEAD refs and new refs without trusted baseline', () => {
    const trustedScriptsDir = createTrustedCopy();
    const markerDir = makeTempDir('hook-marker-push-');
    const markerFile = path.join(markerDir, 'steps.log');
    const { repoDir, baselineSha } = createLocalFixtureRepo({ markerFile });
    const zero = '0'.repeat(40);

    // No trusted baseline in config: baseline must come from the remote SHA of each ref.
    const hooksDir = makeTempDir('trusted-hooks-push-');
    installHooks({ repo: repoDir, hooksDir, trustedScriptsDir, allow: ['styles/theme.css'], maxFiles: 1 });

    writeFile(path.join(repoDir, 'styles', 'theme.css'), '.card { color: #555; }\n');
    git(repoDir, ['add', 'styles/theme.css']);
    git(repoDir, ['commit', '--no-verify', '-m', 'style: in scope']);
    const headSha = git(repoDir, ['rev-parse', 'HEAD']).trim();

    const push = (stdin: string) => invokeInstalledHook(hooksDir, 'pre-push', repoDir, stdin);

    const multi = push(
      `refs/heads/main ${headSha} refs/heads/main ${baselineSha}\n` +
        `refs/heads/main ${headSha} refs/heads/mirror ${headSha}\n`
    );
    assert.equal(multi.status, 0, multi.stdout);
    assert.equal((multi.stdout.match(/\[AI-GUARD pre-push\] PASS/g) ?? []).length, 2);
    assert.deepEqual(fs.readFileSync(markerFile, 'utf8').trim().split(/\r?\n/), ['test']);

    const cases: Array<[string, RegExp]> = [
      [`refs/heads/main ${headSha} refs/heads/main ${baselineSha}\n(delete) ${zero} refs/heads/old ${baselineSha}\n`, /deletion/],
      [`refs/heads/main ${headSha} refs/heads/main ${baselineSha}\nrefs/heads/old ${baselineSha} refs/heads/old ${zero}\n`, /HEAD/],
      [`refs/heads/main ${headSha} refs/heads/feature ${zero}\n`, /trusted baseline/],
      [`refs/heads/main ${headSha} refs/heads/main ${'f'.repeat(40)}\n`, /not an available commit/],
      ['', /no refs/],
      ['garbage line\n', /Malformed/],
    ];
    for (const [stdin, reason] of cases) {
      const res = push(stdin);
      assert.equal(res.status, 1, `expected reject for: ${stdin}`);
      assert.match(res.stdout, reason);
    }

    // Non-fast-forward (baseline not an ancestor) is rejected even with a valid remote SHA.
    git(repoDir, ['checkout', '-q', '-b', 'side', baselineSha]);
    writeFile(path.join(repoDir, 'styles', 'theme.css'), '.card { color: #666; }\n');
    git(repoDir, ['commit', '--no-verify', '-qam', 'side']);
    const sideSha = git(repoDir, ['rev-parse', 'HEAD']).trim();
    const nonFf = push(`refs/heads/side ${sideSha} refs/heads/main ${headSha}\n`);
    assert.equal(nonFf.status, 1);
    assert.match(nonFf.stdout, /not an ancestor/);

    // With a trusted config baseline, a new remote ref is accepted.
    const hooksDir2 = makeTempDir('trusted-hooks-push2-');
    installHooks({ repo: repoDir, hooksDir: hooksDir2, trustedScriptsDir, baseline: baselineSha, allow: ['styles/theme.css'], maxFiles: 1 });
    const newRef = invokeInstalledHook(hooksDir2, 'pre-push', repoDir, `refs/heads/side ${sideSha} refs/heads/side ${zero}\n`);
    assert.equal(newRef.status, 0, newRef.stdout);
  });
});

describe('Trusted Review & CI/CD YAML verification', () => {
  test('Trusted Review inspects RED/preserved changes statically without running repo scripts', () => {
    const markerDir = makeTempDir('review-marker-');
    const markerFile = path.join(markerDir, 'executed.log');
    const { repoDir, baselineSha } = createLocalFixtureRepo({ markerFile });

    writeFile(path.join(repoDir, 'scripts', 'ai-guard.mjs'), '// modified guard\n');
    writeFile(path.join(repoDir, 'docs', 'PROGRESS.md'), '# preserved progress\n');
    writeFile(path.join(repoDir, 'output', 'report.txt'), 'preserved output\n');

    const review = runTrustedReview({
      repo: repoDir,
      baseline: baselineSha,
      preserve: ['docs/PROGRESS.md', 'output'],
    });

    assert.equal(review.executedUntrustedCode, false);
    assert.equal(fs.existsSync(markerFile), false);
    assert.equal(review.verdict, 'REQUIRES_HUMAN_RED_REVIEW');
    assert.equal(review.preservedFiles.length, 2);
    assert.equal(review.byZone.RED.length, 1);
    assert.equal(review.byZone.RED[0].path, 'scripts/ai-guard.mjs');
  });

  test('CI workflows have valid YAML structure and enforce typecheck + test before build/deploy', () => {
    const stagingPath = path.join(REPO_ROOT, '.github', 'workflows', 'firebase-hosting-dev.yml');
    const prPath = path.join(REPO_ROOT, '.github', 'workflows', 'pr-verify.yml');
    const stagingYaml = fs.readFileSync(stagingPath, 'utf8');
    const prYaml = fs.readFileSync(prPath, 'utf8');

    validateBasicYamlStructure(stagingYaml, 'firebase-hosting-dev.yml');
    validateBasicYamlStructure(prYaml, 'pr-verify.yml');

    const idxCi = stagingYaml.indexOf('npm ci --ignore-scripts');
    const idxTypecheck = stagingYaml.indexOf('npm run typecheck');
    const idxTest = stagingYaml.indexOf('npm test');
    const idxBuild = stagingYaml.indexOf('node scripts/hosting-release.mjs build dev nail--dev');
    const idxDeploy = stagingYaml.indexOf('firebase deploy --only hosting --project nail--dev');

    assert.ok(idxCi > 0 && idxTypecheck > idxCi && idxTest > idxTypecheck);
    assert.ok(idxBuild > idxTest && idxDeploy > idxBuild);
    assert.equal(stagingYaml.includes('continue-on-error: true'), false);
    assert.equal(stagingYaml.includes('if: always()'), false);
    assert.match(stagingYaml, /environment:\s*nail-dev-staging/);
    assert.match(stagingYaml, /persist-credentials:\s*false/);

    assert.match(prYaml, /pull_request:/);
    assert.equal(prYaml.includes('firebase deploy'), false);
    assert.equal(prYaml.includes('pull_request_target'), false);
    assert.match(prYaml, /npm run typecheck/);
    assert.match(prYaml, /npm test/);
  });
});
