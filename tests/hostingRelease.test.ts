import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

test('Hosting guard checks Git provenance, target, Production approval and artifact integrity', t => {
  const temp = mkdtempSync(path.join(tmpdir(), 'nail-hosting-'));
  t.after(() => rmSync(temp, { recursive: true, force: true }));
  const root = path.join(temp, 'work');
  const remote = path.join(temp, 'remote.git');
  mkdirSync(root);
  const git = (...args: string[]) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
  git('init', '--bare', remote);
  git('init', '-b', 'develop');
  git('config', 'user.name', 'Hosting fixture');
  git('config', 'user.email', 'hosting@example.invalid');
  git('config', 'commit.gpgsign', 'false');
  git('config', 'core.hooksPath', path.join(temp, 'no-hooks'));
  git('remote', 'add', 'origin', remote);
  mkdirSync(path.join(root, 'scripts'));
  const script = 'scripts/hosting-release.mjs';
  const source = readFileSync(new URL('../scripts/hosting-release.mjs', import.meta.url), 'utf8');
  writeFileSync(path.join(root, script), source.replace(
    "'https://github.com/omega-cop/Nail-OrangeUI.git'", JSON.stringify(git('remote', 'get-url', 'origin')),
  ));
  writeFileSync(path.join(root, '.gitignore'), 'node_modules/\ndist-staging/\n');
  git('add', '.');
  git('commit', '-m', 'Fixture');
  git('push', 'origin', 'HEAD:develop', 'HEAD:main');

  const run = (args: string[], env: NodeJS.ProcessEnv = {}) => spawnSync(process.execPath, [script, ...args], {
    cwd: root, encoding: 'utf8',
    env: { ...process.env, NAIL_PROD_APPROVED_SHA: '', GCLOUD_PROJECT: '', ...env },
  });
  const pass = (result: ReturnType<typeof run>) => assert.equal(result.status, 0, result.stderr);
  const block = (result: ReturnType<typeof run>, reason: RegExp) => {
    assert.equal(result.status, 1);
    assert.match(result.stderr, reason);
  };
  pass(run(['check', 'dev', 'nail--dev']));
  block(run(['check', 'dev', 'nail--prod']), /project does not match/);
  block(run(['check', 'prod', 'nail--prod']), /Production requires user approval/);
  pass(run(['check', 'prod', 'nail--prod'], { NAIL_PROD_APPROVED_SHA: git('rev-parse', 'HEAD') }));

  const predeploy = () => run(['predeploy', 'dev'], { GCLOUD_PROJECT: 'nail--dev' });
  block(predeploy(), /build-metadata/);
  // Stand in for Vite so the fixture exercises build and predeploy without cloud or app dependencies.
  const vite = path.join(root, 'node_modules/vite/bin');
  mkdirSync(vite, { recursive: true });
  writeFileSync(path.join(vite, 'vite.js'), `
    const fs = require('node:fs');
    const output = process.argv[process.argv.indexOf('--outDir') + 1];
    if (process.env.NAIL_PUSH_DEV_ENABLED !== '0') process.exit(1);
    fs.mkdirSync(output);
    for (const [file, body] of Object.entries({
      'index.html': '<html></html>', 'manifest.webmanifest': '{}',
      'sw.js': 'importScripts("pwa-update-fixture-abcdef.js")', 'pwa-update-fixture-abcdef.js': '// fixture',
    })) fs.writeFileSync(output + '/' + file, body);
  `);
  pass(run(['build', 'dev', 'nail--dev'], { NAIL_PUSH_DEV_ENABLED: '1' }));
  const metadata = JSON.parse(readFileSync(path.join(root, 'dist-staging/build-metadata.json'), 'utf8'));
  assert.equal(metadata.sha, git('rev-parse', 'HEAD'));
  assert.equal(metadata.buildId, 'fixture-abcdef');
  pass(predeploy());
  writeFileSync(path.join(root, 'dist-staging/index.html'), 'changed artifact');
  block(predeploy(), /Artifact does not match/);

  writeFileSync(path.join(root, 'uncommitted.txt'), 'work in progress');
  block(run(['check', 'dev', 'nail--dev']), /Working tree must be clean/);
  git('add', 'uncommitted.txt');
  git('commit', '-m', 'Unpushed');
  block(run(['check', 'dev', 'nail--dev']), /HEAD must match/);
});
