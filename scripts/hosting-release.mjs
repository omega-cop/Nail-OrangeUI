import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstatSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const repo = 'https://github.com/omega-cop/Nail-OrangeUI';
const targets = {
  dev: { branch: 'develop', project: 'nail--dev', mode: 'staging', output: 'dist-staging' },
  prod: { branch: 'main', project: 'nail--prod', mode: 'nail-prod', output: 'dist-prod' },
  'prod-login': {
    branch: 'main', project: 'nail--prod', mode: 'nail-prod', output: 'dist-prod-google-login',
    config: 'vite.prod-google-login.config.ts',
  },
};
const metadataFile = 'build-metadata.json';

function git(...args) {
  return execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
}

function checkSource(target) {
  assert.equal(git('status', '--porcelain', '--untracked-files=all'), '', 'Working tree must be clean.');
  const origin = git('remote', 'get-url', 'origin');
  assert(origin === repo || origin === repo + '.git', 'origin must point to the Nail-OrangeUI GitHub repository.');
  const sha = git('rev-parse', 'HEAD');
  const ref = `refs/heads/${target.branch}`;
  // Read the live branch tip so stale tracking refs cannot authorize a release.
  const remote = git('ls-remote', '--exit-code', 'origin', ref).split(/\s+/)[0];
  assert.equal(sha, remote, `HEAD must match the current GitHub ${target.branch} tip.`);
  return sha;
}

function artifactMetadata(target, sha) {
  const output = path.join(root, target.output);
  assert(lstatSync(output).isDirectory(), 'Missing build output directory.');
  const files = {};
  function collect(directory, prefix = '') {
    for (const name of readdirSync(directory).sort()) {
      const relative = prefix + name;
      if (relative === metadataFile) continue;
      assert(!name.startsWith('.'), 'Hidden files are forbidden in the Hosting artifact.');
      const file = path.join(directory, name);
      const stat = lstatSync(file);
      if (stat.isDirectory()) collect(file, relative + '/');
      else {
        assert(stat.isFile(), 'Only regular files are allowed in the Hosting artifact.');
        files[relative] = createHash('sha256').update(readFileSync(file)).digest('hex');
      }
    }
  }
  collect(output);
  assert(files['index.html'], 'Hosting artifact must contain index.html.');
  if (target.config) {
    const buildId = createHash('sha256').update(JSON.stringify(files)).digest('hex').slice(0, 12);
    return { sha, project: target.project, mode: target.mode, output: target.output, buildId, files };
  }
  const workers = Object.keys(files).filter(name => /^pwa-update-[a-z0-9]+-[a-f0-9]{6}\.js$/.test(name));
  assert(workers.length === 1 && files['sw.js'] && files['manifest.webmanifest'],
    'Hosting artifact must contain the app and exactly one release worker.');
  assert(readFileSync(path.join(output, 'sw.js'), 'utf8').includes(workers[0]),
    'Service Worker must reference the release worker.');
  return { sha, project: target.project, mode: target.mode, output: target.output, buildId: workers[0].slice(11, -3), files };
}

function main() {
  const [action, environment, project] = process.argv.slice(2);
  const target = Object.hasOwn(targets, environment) ? targets[environment] : undefined;
  assert(target && ['check', 'build', 'predeploy'].includes(action), 'Use check, build or predeploy with dev, prod or prod-login.');
  assert.equal(action === 'predeploy' ? process.env.GCLOUD_PROJECT : project, target.project,
    'Firebase project does not match the requested Hosting environment.');
  const sha = checkSource(target);
  if (target.branch === 'main') {
    assert.equal(process.env.NAIL_PROD_APPROVED_SHA, sha,
      'Production requires user approval for this exact commit via NAIL_PROD_APPROVED_SHA.');
  }
  if (action === 'check') return;

  const metadataPath = path.join(root, target.output, metadataFile);
  if (action === 'build') {
    assert.equal(git('ls-files', '--others', '--ignored', '--exclude-standard', '--', 'public'), '',
      'Ignored files under public would be copied into Hosting.');
    execFileSync(process.execPath, [
      'node_modules/vite/bin/vite.js', 'build', '--mode', target.mode, '--outDir', path.join(root, target.output), '--emptyOutDir',
      ...(target.config ? ['--config', target.config] : []),
    ], { cwd: root, stdio: 'inherit', env: { ...process.env, NAIL_PUSH_DEV_ENABLED: '0' } });
    assert.equal(checkSource(target), sha, 'Source changed during the build.');
    const metadata = artifactMetadata(target, sha);
    writeFileSync(metadataPath, JSON.stringify(metadata, null, 2) + '\n', { flag: 'wx' });
    console.log(`Build ${metadata.buildId} from ${sha} for ${target.project}.`);
  } else {
    assert(lstatSync(metadataPath).isFile(), 'Missing regular build metadata file.');
    assert.deepEqual(JSON.parse(readFileSync(metadataPath, 'utf8')), artifactMetadata(target, sha),
      'Artifact does not match its build metadata, verified commit or target.');
  }
}

try {
  main();
} catch (error) {
  console.error(`Hosting guard: ${error.message.split('\n\n')[0]}`);
  process.exitCode = 1;
}
