#!/usr/bin/env node
/**
 * Trusted Review Helper for Nail-OrangeUI (AI-GUARD-05 + AI-GUARD-06).
 * Strictly static inspection: NEVER executes code, hooks, or npm scripts inside --repo.
 * Designed to be run by a human maintainer from a trusted copy outside an untrusted workspace.
 */

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { pathToFileURL } from 'node:url';
import { ZONES, classifyPath, runGuard } from './ai-guard.mjs';

export function parseReviewArgs(argv) {
  const opts = {
    repo: process.cwd(),
    baseline: undefined,
    preserve: [],
    json: false,
    help: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const nextValue = () => {
      if (i + 1 >= argv.length) throw new Error(`Missing value for ${arg}`);
      return argv[++i];
    };
    if (arg === '--repo') opts.repo = nextValue();
    else if (arg === '--baseline') opts.baseline = nextValue();
    else if (arg === '--preserve') {
      for (const item of nextValue().split(',')) {
        const trimmed = item.trim().replace(/\\/g, '/').replace(/\/+$/, '');
        if (trimmed) opts.preserve.push(trimmed);
      }
    } else if (arg === '--json') opts.json = true;
    else if (arg === '--help' || arg === '-h') opts.help = true;
    else throw new Error(`Unknown option: ${arg}`);
  }
  return opts;
}

function isPreservedPath(relPath, preserveList) {
  return preserveList.some(
    (prefix) => relPath === prefix || relPath.startsWith(`${prefix}/`)
  );
}

export function runTrustedReview(rawOptions = {}) {
  const repoPath = fs.realpathSync(path.resolve(rawOptions.repo || process.cwd()));
  const cwdReal = fs.realpathSync(path.resolve(process.cwd()));
  const isExternal = repoPath !== cwdReal;

  if (isExternal && !rawOptions.baseline) {
    throw new Error(
      'External --repo review requires an explicit trusted --baseline commit/ref.'
    );
  }
  const baselineRef = rawOptions.baseline ?? 'HEAD';
  const preserveList = Array.isArray(rawOptions.preserve) ? rawOptions.preserve : [];

  // Reuse ai-guard.mjs static collector (zero code execution inside --repo)
  const guardReport = runGuard({
    repo: repoPath,
    baseline: baselineRef,
    allow: [],
    maxFiles: 0,
    zones: 'green,yellow',
  });

  const securityFindings = guardReport.violations.filter((v) =>
    ['secret', 'symlink', 'gitlink', 'path'].includes(v.type)
  );

  const preservedFiles = [];
  const reviewFiles = [];
  for (const f of guardReport.files) {
    if (isPreservedPath(f.path, preserveList)) {
      preservedFiles.push(f);
    } else {
      reviewFiles.push(f);
    }
  }

  const byZone = {
    GREEN: reviewFiles.filter((f) => f.zone === ZONES.GREEN),
    YELLOW: reviewFiles.filter((f) => f.zone === ZONES.YELLOW),
    RED: reviewFiles.filter((f) => f.zone === ZONES.RED),
    UNCLASSIFIED: reviewFiles.filter((f) => f.zone === ZONES.UNCLASSIFIED),
  };

  let verdict = 'CLEAN';
  if (securityFindings.length > 0) {
    verdict = 'BLOCKED_SECURITY_ISSUE';
  } else if (byZone.RED.length > 0 || byZone.UNCLASSIFIED.length > 0) {
    verdict = 'REQUIRES_HUMAN_RED_REVIEW';
  } else if (reviewFiles.length > 0) {
    verdict = 'SCOPE_ONLY_GREEN_YELLOW';
  }

  let diffStat = '';
  if (reviewFiles.length > 0) {
    try {
      diffStat = execFileSync(
        'git',
        [
          '-C',
          repoPath,
          '-c',
          'core.quotePath=false',
          '-c',
          'core.fsmonitor=false',
          'diff',
          '--no-ext-diff',
          '--stat',
          guardReport.baseline,
          '--',
          ...reviewFiles.map((f) => f.path),
        ],
        { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }
      ).trim();
    } catch {
      diffStat = '';
    }
  }

  return {
    verdict,
    repo: repoPath,
    baseline: guardReport.baseline,
    head: guardReport.head,
    executedUntrustedCode: false,
    securityFindings,
    preservedFiles,
    byZone,
    reviewFiles,
    diffStat,
    classifiedCount: reviewFiles.length,
    classifySample: reviewFiles.map((f) => ({
      path: f.path,
      zone: classifyPath(f.path),
    })),
  };
}

function formatReviewReport(res) {
  const lines = [
    `TRUSTED REVIEW VERDICT: ${res.verdict}`,
    `Repo: ${res.repo}`,
    `Baseline: ${res.baseline.slice(0, 12)} | HEAD: ${res.head.slice(0, 12)}`,
    `Executed untrusted repo code/scripts: ${res.executedUntrustedCode}`,
    `Review files: ${res.reviewFiles.length} (GREEN=${res.byZone.GREEN.length}, YELLOW=${res.byZone.YELLOW.length}, RED=${res.byZone.RED.length}, UNCLASSIFIED=${res.byZone.UNCLASSIFIED.length})`,
  ];
  if (res.preservedFiles.length > 0) {
    lines.push('Preserved external/pre-existing changes (untouched):');
    for (const f of res.preservedFiles) {
      lines.push(`  - [${f.zone}] ${f.path} (${f.sources.join(', ')})`);
    }
  }
  for (const zone of ['RED', 'UNCLASSIFIED', 'YELLOW', 'GREEN']) {
    if (res.byZone[zone].length > 0) {
      lines.push(`${zone} files:`);
      for (const f of res.byZone[zone]) {
        lines.push(`  - ${f.path} (${f.sources.join(', ')}; ${f.statuses.join(', ')})`);
      }
    }
  }
  if (res.securityFindings.length > 0) {
    lines.push('Security findings (values redacted):');
    for (const s of res.securityFindings) {
      lines.push(`  ! [${s.type}] ${s.path}: ${s.reason}`);
    }
  }
  if (res.diffStat) {
    lines.push('Tracked diff stat:');
    lines.push(res.diffStat);
  }
  return lines.join('\n');
}

if (process.argv[1]) {
  try {
    const entryUrl = pathToFileURL(fs.realpathSync(process.argv[1])).href;
    if (import.meta.url === entryUrl) {
      const opts = parseReviewArgs(process.argv.slice(2));
      if (opts.help) {
        console.log(
          [
            'Usage: node scripts/trusted-review.mjs [options]',
            '',
            'Options:',
            '  --repo <path>        Target git repo (default: cwd)',
            '  --baseline <ref>     Trusted baseline commit/ref',
            '  --preserve <paths>   Comma-separated paths to isolate as preserved (e.g. docs/PROGRESS.md,output)',
            '  --json               Print JSON output',
          ].join('\n')
        );
        process.exit(0);
      }
      const res = runTrustedReview(opts);
      console.log(opts.json ? JSON.stringify(res, null, 2) : formatReviewReport(res));
      process.exit(res.verdict === 'BLOCKED_SECURITY_ISSUE' ? 1 : 0);
    }
  } catch (err) {
    console.error(
      `TRUSTED REVIEW ERROR: ${err instanceof Error ? err.message : String(err)}`
    );
    process.exit(2);
  }
}
