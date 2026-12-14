#!/usr/bin/env node
/**
 * Cross-platform Git Hook runner (Windows & Linux) for Nail-OrangeUI.
 * Reuses trusted ai-guard.mjs and quality-gate.mjs without repeating unnecessary steps.
 * IMPORTANT: Local Git Hooks can be bypassed (--no-verify) and are NOT a security boundary.
 */

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

function parseArgs(argv) {
  const hookName = argv[0];
  let configPath = process.env.AI_GUARD_HOOK_CONFIG || undefined;
  let repo = process.cwd();
  const positional = [];

  for (let i = 1; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--config' && i + 1 < argv.length) {
      configPath = argv[++i];
    } else if (arg === '--repo' && i + 1 < argv.length) {
      repo = argv[++i];
    } else {
      positional.push(arg);
    }
  }
  return { hookName, configPath, repo, positional };
}

const SHA_RE = /^[0-9a-f]{40}([0-9a-f]{24})?$/;
const ZERO_SHA_RE = /^0+$/;

/** Parses every "<local ref> <local sha> <remote ref> <remote sha>" line. Fails closed on malformed input. */
export function parsePrePushRefs(raw) {
  const refs = [];
  for (const line of String(raw ?? '').split(/\r?\n/)) {
    if (!line.trim()) continue;
    const parts = line.trim().split(/\s+/);
    if (parts.length !== 4 || !SHA_RE.test(parts[1]) || !SHA_RE.test(parts[3])) {
      throw new Error(`Malformed pre-push ref line: ${line.trim()}`);
    }
    const [localRef, localSha, remoteRef, remoteSha] = parts;
    refs.push({
      localRef,
      localSha,
      remoteRef,
      remoteSha,
      isDelete: ZERO_SHA_RE.test(localSha),
      isNewRemote: ZERO_SHA_RE.test(remoteSha),
    });
  }
  return refs;
}

function readStdinText() {
  if (process.stdin.isTTY) return '';
  try {
    return fs.readFileSync(0, 'utf8');
  } catch {
    return '';
  }
}

function gitOk(repoPath, args) {
  try {
    return execFileSync(
      'git',
      ['-C', repoPath, '-c', 'core.fsmonitor=false', ...args],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }
    ).trim();
  } catch {
    return null;
  }
}

/**
 * Plans the guarded baseline for each pushed ref. Every rule fails closed:
 * - ref deletion is rejected (cannot be scope-checked);
 * - the pushed commit must be the current HEAD (guard inspects HEAD + working tree);
 * - baseline = trusted config baseline, else the remote's existing SHA; a new remote ref
 *   without a trusted config baseline is rejected (never defaults to HEAD);
 * - the baseline must be an existing commit and an ancestor of the pushed commit.
 */
export function planPrePush(refs, repoPath, trustedBaseline) {
  if (refs.length === 0) {
    throw new Error('pre-push received no refs on stdin; refusing to guess a baseline.');
  }
  const headSha = gitOk(repoPath, ['rev-parse', '--verify', 'HEAD^{commit}']);
  if (!headSha) throw new Error('Cannot resolve HEAD.');
  const baselines = [];
  for (const ref of refs) {
    const label = `${ref.localRef} -> ${ref.remoteRef}`;
    if (ref.isDelete) {
      throw new Error(`Ref deletion is not allowed from a guarded workspace: ${label}`);
    }
    const localSha = gitOk(repoPath, ['rev-parse', '--verify', `${ref.localSha}^{commit}`]);
    if (localSha !== headSha) {
      throw new Error(`Pushed commit must be the checked-out HEAD (push one ref from HEAD): ${label}`);
    }
    let baselineRef = trustedBaseline;
    if (!baselineRef) {
      if (ref.isNewRemote) {
        throw new Error(`New remote ref requires a trusted baseline in hook-config.json: ${label}`);
      }
      baselineRef = ref.remoteSha;
    }
    const baselineSha = gitOk(repoPath, ['rev-parse', '--verify', `${baselineRef}^{commit}`]);
    if (!baselineSha) {
      throw new Error(`Baseline ${baselineRef} is not an available commit (fetch first): ${label}`);
    }
    if (gitOk(repoPath, ['merge-base', '--is-ancestor', baselineSha, localSha]) === null) {
      throw new Error(`Baseline ${baselineSha.slice(0, 12)} is not an ancestor of pushed commit: ${label}`);
    }
    if (!baselines.includes(baselineSha)) baselines.push(baselineSha);
  }
  return baselines;
}

function loadHookConfig(configPath) {
  if (!configPath) return {};
  const resolved = path.resolve(configPath);
  if (!fs.existsSync(resolved)) {
    throw new Error(`Hook config not found: ${resolved}`);
  }
  return JSON.parse(fs.readFileSync(resolved, 'utf8'));
}

export async function runHook(argv) {
  const { hookName, configPath, repo } = parseArgs(argv);
  if (hookName !== 'pre-commit' && hookName !== 'pre-push') {
    throw new Error(`Unsupported hook "${hookName}". Expected pre-commit or pre-push.`);
  }

  const config = loadHookConfig(configPath);
  const trustedScriptsDir = config.trustedScriptsDir
    ? path.resolve(config.trustedScriptsDir)
    : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

  const gateModuleUrl = pathToFileURL(path.join(trustedScriptsDir, 'quality-gate.mjs')).href;
  const { runQualityGate } = await import(gateModuleUrl);

  const repoPath = path.resolve(repo);
  if (process.env.GIT_INDEX_FILE && !path.isAbsolute(process.env.GIT_INDEX_FILE)) {
    process.env.GIT_INDEX_FILE = path.resolve(process.cwd(), process.env.GIT_INDEX_FILE);
  }
  delete process.env.GIT_DIR;
  delete process.env.GIT_WORK_TREE;
  process.chdir(repoPath);

  // Split checks cleanly to avoid repeating steps unnecessarily:
  // - pre-commit: ai-guard + git-diff-check (staged & unstaged) + typecheck (defers unit-tests & build)
  // - pre-push:   ai-guard per baseline + unit-tests once (skips redundant typecheck/diff-check/build/emulator)
  let baselines;
  if (hookName === 'pre-push') {
    try {
      baselines = planPrePush(parsePrePushRefs(readStdinText()), repoPath, config.baseline);
    } catch (err) {
      console.log(`[AI-GUARD pre-push] FAIL: ${err instanceof Error ? err.message : String(err)}`);
      return 1;
    }
  } else {
    baselines = [config.baseline];
  }

  let exitCode = 0;
  for (let i = 0; i < baselines.length; i++) {
    const skipSteps =
      hookName === 'pre-commit'
        ? ['unit-tests', 'build']
        : ['git-diff-check', 'typecheck', 'build', ...(i > 0 ? ['unit-tests'] : [])];

    const result = runQualityGate({
      mode: 'fast',
      repo: repoPath,
      baseline: baselines[i],
      allow: config.allow,
      maxFiles: config.maxFiles,
      zones: config.zones,
      task: config.taskFile,
      skipSteps,
    });

    console.log(
      `[AI-GUARD ${hookName}] ${result.passed ? 'PASS' : 'FAIL'} (${result.totalDurationMs}ms)`
    );
    for (const step of result.steps) {
      console.log(`  - [${step.status}] ${step.name} (${step.durationMs}ms): ${step.detail}`);
    }
    if (result.exitCode !== 0) {
      exitCode = result.exitCode;
      break;
    }
  }
  return exitCode;
}

if (process.argv[1]) {
  try {
    const entryUrl = pathToFileURL(fs.realpathSync(process.argv[1])).href;
    if (import.meta.url === entryUrl) {
      runHook(process.argv.slice(2))
        .then((code) => process.exit(code))
        .catch((err) => {
          console.error(
            `[AI-GUARD HOOK ERROR] ${err instanceof Error ? err.message : String(err)}`
          );
          process.exit(2);
        });
    }
  } catch {
    // Ignore
  }
}
