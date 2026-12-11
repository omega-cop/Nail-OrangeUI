#!/usr/bin/env node
/**
 * Install Local Git Hooks into a target workspace from a trusted directory outside that workspace.
 * Never activates hooks on the main repository unless explicitly targeted with --repo.
 * NOTE: Git Hooks can be bypassed (--no-verify) and are NOT a security boundary.
 */

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

function toPosixPath(p) {
  return p.replace(/\\/g, '/');
}

export function parseInstallArgs(argv) {
  const opts = {
    repo: undefined,
    hooksDir: undefined,
    trustedScriptsDir: path.dirname(fileURLToPath(import.meta.url)),
    taskFile: undefined,
    baseline: undefined,
    allow: [],
    maxFiles: undefined,
    zones: undefined,
    dotGit: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const nextValue = () => {
      if (i + 1 >= argv.length) throw new Error(`Missing value for ${arg}`);
      return argv[++i];
    };
    if (arg === '--repo') opts.repo = nextValue();
    else if (arg === '--hooks-dir') opts.hooksDir = nextValue();
    else if (arg === '--trusted-dir') opts.trustedScriptsDir = nextValue();
    else if (arg === '--task') opts.taskFile = nextValue();
    else if (arg === '--baseline') opts.baseline = nextValue();
    else if (arg === '--allow') {
      for (const item of nextValue().split(',')) {
        const trimmed = item.trim();
        if (trimmed) opts.allow.push(trimmed);
      }
    } else if (arg === '--max-files') opts.maxFiles = Number.parseInt(nextValue(), 10);
    else if (arg === '--zones') opts.zones = nextValue();
    else if (arg === '--dot-git') opts.dotGit = true;
    else if (arg === '--help' || arg === '-h') opts.help = true;
    else throw new Error(`Unknown option: ${arg}`);
  }
  return opts;
}

const WIN_DEVICE_PREFIX = /^(\\\\[?.]\\|\/\/[?.]\/)/;

function comparablePath(p) {
  const normalized = path.resolve(p).replace(/[\\/]+$/, '');
  return process.platform === 'win32' ? normalized.toLowerCase() : normalized;
}

function isSameOrInside(parent, child) {
  const rel = path.relative(comparablePath(parent), comparablePath(child));
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

/**
 * Canonical path of a (possibly not-yet-existing) directory: resolves symlinks/junctions on
 * the nearest existing ancestor and re-appends missing segments. Fails closed on any doubt.
 */
export function canonicalizeDir(rawPath) {
  if (typeof rawPath !== 'string' || !rawPath.trim()) {
    throw new Error('Hooks directory path is empty.');
  }
  if (WIN_DEVICE_PREFIX.test(rawPath)) {
    throw new Error(`Device/namespace paths are not allowed: ${rawPath}`);
  }
  let current = path.resolve(rawPath);
  const missing = [];
  for (;;) {
    let stat;
    try {
      stat = fs.lstatSync(current);
    } catch (err) {
      if (err && err.code === 'ENOENT') {
        const parent = path.dirname(current);
        if (parent === current) throw new Error(`Cannot verify path: ${rawPath}`);
        missing.unshift(path.basename(current));
        current = parent;
        continue;
      }
      throw new Error(`Cannot verify path ${rawPath}: ${err instanceof Error ? err.message : String(err)}`);
    }
    if (missing.length > 0 && !stat.isDirectory() && !stat.isSymbolicLink()) {
      throw new Error(`Path component is not a directory: ${current}`);
    }
    let real;
    try {
      real = fs.realpathSync.native(current);
    } catch (err) {
      throw new Error(`Cannot resolve canonical path ${current}: ${err instanceof Error ? err.message : String(err)}`);
    }
    if (WIN_DEVICE_PREFIX.test(real)) {
      throw new Error(`Canonical path resolved to a device/namespace path: ${real}`);
    }
    return path.join(real, ...missing);
  }
}

function gitPathOrThrow(repoReal, flag) {
  const out = execFileSync('git', ['-C', repoReal, 'rev-parse', '--path-format=absolute', flag], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();
  if (!out) throw new Error(`git rev-parse ${flag} returned nothing for ${repoReal}`);
  return fs.realpathSync.native(out);
}

/** Throws unless hooksDir is outside the worktree, its git dir and the common git dir. */
export function assertHooksDirOutsideRepo(hooksDirRaw, repoReal) {
  const hooksCanonical = canonicalizeDir(hooksDirRaw);
  const protectedRoots = [
    repoReal,
    gitPathOrThrow(repoReal, '--show-toplevel'),
    gitPathOrThrow(repoReal, '--git-dir'),
    gitPathOrThrow(repoReal, '--git-common-dir'),
  ];
  for (const root of protectedRoots) {
    if (isSameOrInside(root, hooksCanonical) || isSameOrInside(hooksCanonical, root)) {
      throw new Error(
        `Hooks directory must be outside the target repository and its git dirs: ${hooksCanonical} overlaps ${root}`
      );
    }
  }
  return hooksCanonical;
}

export function installHooks(options) {
  if (!options.repo) {
    throw new Error('Explicit --repo <target-workspace> is required.');
  }
  if (options.dotGit) {
    throw new Error('--dot-git is not supported: hooks must live in a trusted directory outside the repository.');
  }
  const repoReal = fs.realpathSync.native(path.resolve(options.repo));
  const inside = execFileSync(
    'git',
    ['-C', repoReal, 'rev-parse', '--is-inside-work-tree'],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }
  ).trim();
  if (inside !== 'true') {
    throw new Error(`Not a git worktree: ${repoReal}`);
  }

  // Trusted scripts must also live outside the target repo (same canonical-path checks, fail closed).
  const trustedScriptsDir = assertHooksDirOutsideRepo(options.trustedScriptsDir, repoReal);
  if (!fs.existsSync(trustedScriptsDir) || !fs.statSync(trustedScriptsDir).isDirectory()) {
    throw new Error(`Trusted scripts directory does not exist: ${trustedScriptsDir}`);
  }
  const runnerPath = path.join(trustedScriptsDir, 'hooks', 'hook-runner.mjs');
  if (!fs.existsSync(runnerPath)) {
    throw new Error(`Trusted hook-runner.mjs not found at: ${runnerPath}`);
  }

  const targetHooksDir = assertHooksDirOutsideRepo(
    options.hooksDir || path.join(path.dirname(trustedScriptsDir), '.trusted-git-hooks'),
    repoReal
  );

  fs.mkdirSync(targetHooksDir, { recursive: true });
  // Re-verify after creation (guards against a link swapped in between check and mkdir).
  if (comparablePath(assertHooksDirOutsideRepo(targetHooksDir, repoReal)) !== comparablePath(targetHooksDir)) {
    throw new Error(`Hooks directory changed during installation: ${targetHooksDir}`);
  }

  const configPath = path.join(targetHooksDir, 'hook-config.json');
  const hookConfig = {
    trustedScriptsDir,
    baseline: options.baseline,
    taskFile: options.taskFile ? path.resolve(options.taskFile) : undefined,
    allow: options.allow && options.allow.length > 0 ? options.allow : undefined,
    maxFiles: options.maxFiles,
    zones: options.zones,
  };
  fs.writeFileSync(configPath, JSON.stringify(hookConfig, null, 2) + '\n', 'utf8');

  const runnerPosix = toPosixPath(runnerPath);
  const configPosix = toPosixPath(configPath);
  const repoPosix = toPosixPath(repoReal);

  for (const hookName of ['pre-commit', 'pre-push']) {
    const hookFile = path.join(targetHooksDir, hookName);
    const script = [
      '#!/bin/sh',
      '# Installed by AI-GUARD install-hooks.mjs.',
      '# WARNING: Git hooks can be bypassed (--no-verify) and are NOT a security boundary.',
      'set -eu',
      `exec node '${runnerPosix}' ${hookName} --config '${configPosix}' --repo '${repoPosix}'`,
      '',
    ].join('\n');
    fs.writeFileSync(hookFile, script, { encoding: 'utf8', mode: 0o755 });
    if (process.platform !== 'win32') {
      fs.chmodSync(hookFile, 0o755);
    }
  }

  execFileSync(
    'git',
    ['-C', repoReal, 'config', '--local', 'core.hooksPath', toPosixPath(targetHooksDir)],
    { stdio: ['ignore', 'pipe', 'pipe'] }
  );

  return {
    repo: repoReal,
    hooksDir: targetHooksDir,
    configPath,
    mode: 'core.hooksPath',
  };
}

if (process.argv[1]) {
  try {
    const entryUrl = pathToFileURL(fs.realpathSync(process.argv[1])).href;
    if (import.meta.url === entryUrl) {
      const opts = parseInstallArgs(process.argv.slice(2));
      if (opts.help) {
        console.log(
          [
            'Usage: node scripts/install-hooks.mjs --repo <path> [options]',
            '',
            'Options:',
            '  --repo <path>         Target git repo (required)',
            '  --hooks-dir <path>    Trusted external directory to store hook wrappers',
            '  --trusted-dir <path>  Trusted scripts directory (outside --repo)',
            '  --task <file.json>    External task file',
            '  --baseline <ref>      Trusted baseline commit',
            '  --allow <paths>       Exact allowlist',
            '  --max-files <n>       Max files',
            '  --zones <list>        Allowed zones (green or green,yellow)',
            '  --dot-git             Rejected: hooks must stay outside the repository',
          ].join('\n')
        );
        process.exit(0);
      }
      const res = installHooks(opts);
      console.log(
        `Hooks installed (${res.mode}) at ${res.hooksDir} for ${res.repo}. NOTE: Git hooks are NOT a security boundary.`
      );
    }
  } catch (err) {
    console.error(`INSTALL HOOKS ERROR: ${err instanceof Error ? err.message : String(err)}`);
    process.exit(2);
  }
}
