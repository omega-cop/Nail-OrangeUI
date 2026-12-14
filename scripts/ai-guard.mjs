#!/usr/bin/env node
/**
 * AI-GUARD: Post-execution scope & security guard for Nail-OrangeUI.
 * Pure Node.js (zero external dependencies). Designed to run either locally
 * or from a trusted location outside an untrusted AI agent workspace via --repo.
 */

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { pathToFileURL } from 'node:url';

export const ZONES = Object.freeze({
  GREEN: 'GREEN',
  YELLOW: 'YELLOW',
  RED: 'RED',
  UNCLASSIFIED: 'UNCLASSIFIED',
});

const FORBIDDEN_FLAGS = new Set([
  '--allow-red',
  '--red',
  '--bypass',
  '--force',
  '--skip-secret-scan',
  '--no-secret-scan',
]);

const FORBIDDEN_ENV_VARS = [
  'ALLOW_RED',
  'AI_GUARD_ALLOW_RED',
  'AI_GUARD_BYPASS',
  'SKIP_AI_GUARD',
];

const EXACT_GREEN_FILES = new Set([
  'index.css',
  'components/icons.tsx',
  'public/pwa-192x192.png',
  'public/pwa-512x512.png',
  'public/pwa-maskable-512x512.png',
]);

const GREEN_PUBLIC_STATIC_EXT_RE =
  /^public\/(?:[^/]+\/)*[^/]+\.(?:png|jpe?g|webp|ico|woff2?|ttf|otf)$/i;
const GREEN_STYLES_CSS_RE = /^styles\/(?:[^/]+\/)*[^/]+\.css$/;

const EXACT_YELLOW_FILES = new Set([
  'components/BillEditor.tsx',
  'components/BillList.tsx',
  'components/BillViewModal.tsx',
  'components/CustomerHistoryModal.tsx',
  'components/CustomerList.tsx',
  'components/Dashboard.tsx',
  'components/RevenueCalendar.tsx',
  'components/ServiceManager.tsx',
  'hooks/useBills.ts',
  'hooks/useBookings.ts',
  'hooks/useCustomers.ts',
  'hooks/usePagedSales.ts',
  'hooks/useServices.ts',
  'hooks/useSessionDraft.ts',
  'hooks/useShopSettings.ts',
  'utils/dateUtils.ts',
  'utils/vietnameseLunarDate.ts',
  'lib/data/businessDates.ts',
  'lib/data/customerAcquisition.ts',
  'lib/data/revenue.ts',
  'lib/data/salesRanges.ts',
  'types.ts',
]);

const EXACT_RED_FILES = new Set([
  'App.tsx',
  'index.tsx',
  'index.html',
  'metadata.json',
  'components/AuthGate.tsx',
  'components/CloudApp.tsx',
  'hooks/useCloudWorkspace.ts',
  'hooks/useRealtimeWorkspace.ts',
  'lib/auth.ts',
  'lib/firebase.ts',
  'lib/firebaseConfig.ts',
  'lib/firestore.ts',
  'lib/accountStorage.ts',
  'lib/passwordLink.ts',
  'lib/pwa-update-worker.js',
  'lib/pwaUpdate.ts',
  'lib/data/firestoreCodec.ts',
  'lib/data/firestoreRepository.ts',
  'lib/data/firestoreRepositoryV2.ts',
  'lib/data/observedVersion.ts',
  'lib/data/repository.ts',
  'lib/data/sharedReads.ts',
  'package.json',
  'package-lock.json',
  'pnpm-lock.yaml',
  'yarn.lock',
  'vite.config.ts',
  'vite-env.d.ts',
  'tsconfig.json',
  'tsconfig.node.json',
  'tailwind.config.js',
  'postcss.config.js',
  '.node-version',
  '.gitignore',
  '.env',
  '.env.example',
  'firebase.json',
  'firebase.hosting-dev.json',
  'firebase.emulator-v2.json',
  'firestore.rules',
  'firestore.v2.rules',
  'firestore.indexes.json',
  'AGENTS.md',
  'README.md',
]);

const RED_PREFIXES = [
  'tests/',
  'scripts/',
  '.github/',
  '.agents/',
  'docs/',
  'assets/staging/',
  '.kilocode/',
  '.cursor/',
  '.claude/',
];

const SENSITIVE_EXT_RE =
  /\.(?:bak|backup|old|orig|dump|sql|sqlite|sqlite3|db|zip|tar|gz|tgz|7z|rar|pem|key|p12|pfx|jks|keystore|kdbx)$/i;

const SENSITIVE_BASENAME_RE =
  /^(?:\.env(?:\..+)?|id_rsa(?:\.pub)?|id_ed25519(?:\.pub)?|id_dsa(?:\.pub)?|\.npmrc|\.pypirc|\.netrc)$/i;

const SENSITIVE_KEYWORD_RE =
  /(?:^|[._/-])(backup|bak|dump|snapshot|credentials?|secrets?|private[-_]?key|service[-_]?account|adminsdk|apikey|api[-_]?key)(?:[._/-]|$)/i;

const SECRET_RULES = [
  {
    name: 'PEM private key header',
    regex: /-----BEGIN\s+(?:[A-Z0-9]+\s+)?PRIVATE\s+KEY-----/,
  },
  {
    name: 'Service account JSON credential',
    regex: /"type"\s*:\s*"service_account"/,
  },
  {
    name: 'Service account private_key field',
    regex: /"private_key"\s*:\s*"[^"]{16,}"/,
  },
  {
    name: 'AWS access key ID',
    regex: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/,
  },
  {
    name: 'GitHub token',
    regex: /\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})\b/,
  },
  {
    name: 'Google API key',
    regex: /\bAIza[0-9A-Za-z\-_]{35}\b/,
  },
  {
    name: 'Secret API key (sk-*)',
    regex: /\bsk-(?:proj-|live-|test-)?[A-Za-z0-9]{20,}\b/,
  },
  {
    name: 'Slack token',
    regex: /\bxox[baprs]-[0-9A-Za-z-]{10,}\b/,
  },
  {
    name: 'Hardcoded sensitive env credential',
    regex:
      /\b(?:FIREBASE_PRIVATE_KEY|GOOGLE_APPLICATION_CREDENTIALS|AWS_SECRET_ACCESS_KEY|DATABASE_URL)\s*[:=]\s*["']?(?!\$)[^\s"']{8,}/,
  },
  {
    name: 'Hardcoded secret/token assignment',
    regex:
      /\b(?:api_secret|client_secret|private_key|refresh_token|access_token|secret_key)\b\s*[:=]\s*["'][A-Za-z0-9+/=_\-]{12,}["']/i,
  },
];

const SAFE_STATIC_BINARY_EXT_RE =
  /\.(?:png|jpe?g|webp|ico|woff2?|ttf|otf)$/i;

const MAX_SCAN_BYTES = 2 * 1024 * 1024;

const EXACT_RED_FILES_LOWER = new Set(
  [...EXACT_RED_FILES].map((item) => item.toLowerCase())
);

const RED_PREFIXES_LOWER = RED_PREFIXES.map((item) => item.toLowerCase());

export function classifyPath(relPath) {
  const lower = relPath.toLowerCase();
  if (EXACT_RED_FILES.has(relPath) || EXACT_RED_FILES_LOWER.has(lower)) {
    return ZONES.RED;
  }
  if (lower === '.env' || lower.startsWith('.env.')) {
    return ZONES.RED;
  }
  for (const prefix of RED_PREFIXES_LOWER) {
    if (lower.startsWith(prefix)) {
      return ZONES.RED;
    }
  }
  if (EXACT_GREEN_FILES.has(relPath)) {
    return ZONES.GREEN;
  }
  if (GREEN_STYLES_CSS_RE.test(relPath)) {
    return ZONES.GREEN;
  }
  if (GREEN_PUBLIC_STATIC_EXT_RE.test(relPath)) {
    return ZONES.GREEN;
  }
  if (EXACT_YELLOW_FILES.has(relPath)) {
    return ZONES.YELLOW;
  }
  return ZONES.UNCLASSIFIED;
}

export function normalizeAllowPath(raw) {
  if (typeof raw !== 'string') {
    throw new Error('Allowlist path must be a string.');
  }
  if (/[\x00-\x1f\x7f]/.test(raw)) {
    throw new Error('Allowlist path contains control characters.');
  }
  if (/^[a-zA-Z]:/.test(raw) || raw.startsWith('\\\\') || raw.startsWith('/')) {
    throw new Error(`Allowlist path must be relative: ${raw}`);
  }
  let normalized = raw.replace(/\\/g, '/');
  while (normalized.startsWith('./')) {
    normalized = normalized.slice(2);
  }
  if (!normalized || normalized.endsWith('/') || normalized.includes('//')) {
    throw new Error(`Invalid allowlist path format: ${raw}`);
  }
  if (/[*?[\]]/.test(normalized)) {
    throw new Error(`Wildcards are forbidden in allowlist: ${raw}`);
  }
  const segments = normalized.split('/');
  for (const seg of segments) {
    if (!seg || seg === '.' || seg === '..' || seg !== seg.trim()) {
      throw new Error(`Invalid segment in allowlist path: ${raw}`);
    }
  }
  return normalized;
}

export function validateGitReportedPath(raw) {
  if (typeof raw !== 'string' || !raw) {
    return 'Empty git path';
  }
  if (/[\x00-\x1f\x7f]/.test(raw)) {
    return 'Control characters in path';
  }
  if (raw.includes('\\')) {
    return 'Backslash character in git path';
  }
  if (/^[a-zA-Z]:/.test(raw) || raw.startsWith('/')) {
    return 'Absolute path reported';
  }
  if (raw.endsWith('/') || raw.includes('//')) {
    return 'Malformed directory path';
  }
  const segments = raw.split('/');
  for (const seg of segments) {
    if (!seg || seg === '.' || seg === '..' || seg !== seg.trim()) {
      return 'Unsafe or whitespace-padded path segment';
    }
  }
  return null;
}

function checkForbiddenEnvironment(env) {
  for (const key of FORBIDDEN_ENV_VARS) {
    if (Object.prototype.hasOwnProperty.call(env, key) && env[key] !== '') {
      throw new Error(
        `Security violation: forbidden environment override "${key}" is not allowed.`
      );
    }
  }
}

function parseZones(rawZones) {
  const tokens = Array.isArray(rawZones)
    ? rawZones
    : String(rawZones)
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
  if (tokens.length === 0) {
    throw new Error('Allowed zones list cannot be empty.');
  }
  const zones = new Set();
  for (const token of tokens) {
    const upper = String(token).trim().toUpperCase();
    if (upper === ZONES.RED || upper === ZONES.UNCLASSIFIED) {
      throw new Error(
        `Security violation: zone "${upper}" cannot be authorized via guard options.`
      );
    }
    if (upper !== ZONES.GREEN && upper !== ZONES.YELLOW) {
      throw new Error(`Unknown zone "${token}". Expected GREEN or YELLOW.`);
    }
    zones.add(upper);
  }
  return zones;
}

function isPathInside(parentRealPath, childRealPath) {
  const rel = path.relative(parentRealPath, childRealPath);
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

function loadTaskFile(taskPath, repoRealPath) {
  const resolved = path.resolve(taskPath);
  if (!fs.existsSync(resolved)) {
    throw new Error(`Task file not found: ${taskPath}`);
  }
  const taskStat = fs.lstatSync(resolved);
  if (taskStat.isSymbolicLink()) {
    throw new Error(`Security violation: task file cannot be a symlink: ${taskPath}`);
  }
  const taskReal = fs.realpathSync(resolved);
  if (isPathInside(repoRealPath, taskReal)) {
    throw new Error(
      'Security violation: --task file must reside outside the target --repo workspace.'
    );
  }
  const parsed = JSON.parse(fs.readFileSync(taskReal, 'utf8'));
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Task file must contain a JSON object.');
  }
  if (parsed.allowRed || parsed.bypass) {
    throw new Error('Security violation: forbidden fields in task file.');
  }
  return parsed;
}

export function parseCliArgs(argv) {
  const opts = {
    repo: process.cwd(),
    baseline: undefined,
    maxFiles: undefined,
    allow: [],
    zones: undefined,
    task: undefined,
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
    const nextValue = () => {
      if (i + 1 >= argv.length) {
        throw new Error(`Missing value for flag "${arg}".`);
      }
      return argv[++i];
    };
    if (arg === '--repo') {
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

function runGitBuffer(repoPath, args) {
  return execFileSync(
    'git',
    [
      '-C',
      repoPath,
      '-c',
      'core.quotePath=false',
      '-c',
      'core.fsmonitor=false',
      '-c',
      'core.ignorecase=false',
      ...args,
    ],
    {
      encoding: 'buffer',
      maxBuffer: 32 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'pipe'],
    }
  );
}

function runGitText(repoPath, args) {
  return runGitBuffer(repoPath, args).toString('utf8');
}

function parseNulTokens(buf) {
  if (!buf || buf.length === 0) return [];
  const raw = buf.toString('utf8');
  const parts = raw.split('\0');
  if (parts.length > 0 && parts[parts.length - 1] === '') {
    parts.pop();
  }
  return parts;
}

function parseNameStatusZ(buf) {
  const tokens = parseNulTokens(buf);
  const entries = [];
  let i = 0;
  while (i < tokens.length) {
    const status = tokens[i++];
    if (!status) continue;
    const code = status[0];
    if (code === 'R' || code === 'C') {
      const oldPath = tokens[i++];
      const newPath = tokens[i++];
      entries.push({ status, oldPath, newPath });
    } else {
      const filePath = tokens[i++];
      entries.push({ status, filePath });
    }
  }
  return entries;
}

function parseLsEntriesZ(buf) {
  const tokens = parseNulTokens(buf);
  const symlinks = [];
  const gitlinks = [];
  const paths = [];
  for (const line of tokens) {
    const tabIdx = line.indexOf('\t');
    if (tabIdx === -1) continue;
    const meta = line.slice(0, tabIdx);
    const filePath = line.slice(tabIdx + 1);
    paths.push(filePath);
    const mode = meta.split(/\s+/)[0];
    if (mode === '120000') {
      symlinks.push(filePath);
    } else if (mode === '160000') {
      gitlinks.push(filePath);
    }
  }
  return { symlinks, gitlinks, paths };
}

function checkSymlinkSegmentsOnDisk(repoRealPath, relPath) {
  const segments = relPath.split('/');
  let current = repoRealPath;
  for (const seg of segments) {
    current = path.join(current, seg);
    let stat;
    try {
      stat = fs.lstatSync(current);
    } catch (err) {
      if (err && err.code === 'ENOENT') {
        return null;
      }
      throw err;
    }
    if (stat.isSymbolicLink()) {
      return `Symlink detected on disk at "${relPath}"`;
    }
  }
  try {
    const resolved = fs.realpathSync(current);
    if (!isPathInside(repoRealPath, resolved)) {
      return `Path escapes repository root: "${relPath}"`;
    }
    if (process.platform === 'win32') {
      const nativeRepo = fs.realpathSync.native(repoRealPath);
      const nativeTarget = fs.realpathSync.native(current);
      const nativeRel = path.relative(nativeRepo, nativeTarget).replace(/\\/g, '/');
      if (nativeRel !== relPath) {
        return `On-disk path casing mismatch ("${nativeRel}" vs "${relPath}")`;
      }
    }
  } catch (err) {
    if (!err || err.code !== 'ENOENT') {
      throw err;
    }
  }
  return null;
}

function checkSensitiveFilename(relPath) {
  const base = path.posix.basename(relPath);
  if (SENSITIVE_BASENAME_RE.test(base)) {
    return `Sensitive credential/env filename (${base})`;
  }
  if (SENSITIVE_EXT_RE.test(base)) {
    return `Sensitive backup/archive/key extension (${path.posix.extname(base)})`;
  }
  if (SENSITIVE_KEYWORD_RE.test(relPath)) {
    return 'Sensitive backup/credential keyword in path';
  }
  return null;
}

function scanBufferForSecrets(buf, relPath, sourceLabel) {
  const findings = [];
  if (!buf || buf.length === 0) return findings;

  // Check common archive/SQLite magic headers regardless of extension
  if (buf.length >= 4) {
    const head4 = buf.subarray(0, 4);
    if (
      (head4[0] === 0x50 && head4[1] === 0x4b && head4[2] === 0x03 && head4[3] === 0x04) ||
      (head4[0] === 0x1f && head4[1] === 0x8b) ||
      buf.subarray(0, 15).toString('utf8') === 'SQLite format 3'
    ) {
      findings.push({
        type: 'secret',
        path: relPath,
        source: sourceLabel,
        reason: 'Binary archive or SQLite database header detected',
      });
      return findings;
    }
  }

  const probe = buf.subarray(0, Math.min(buf.length, 8192));
  if (probe.includes(0)) {
    if (!SAFE_STATIC_BINARY_EXT_RE.test(relPath)) {
      findings.push({
        type: 'secret',
        path: relPath,
        source: sourceLabel,
        reason: 'Unexpected binary content in non-asset file',
      });
    }
    return findings;
  }

  if (buf.length > MAX_SCAN_BYTES) {
    findings.push({
      type: 'secret',
      path: relPath,
      source: sourceLabel,
      reason: `File exceeds ${MAX_SCAN_BYTES} bytes scan limit`,
    });
    return findings;
  }

  const text = buf.toString('utf8');
  for (const rule of SECRET_RULES) {
    if (rule.regex.test(text)) {
      findings.push({
        type: 'secret',
        path: relPath,
        source: sourceLabel,
        reason: `${rule.name} (value redacted)`,
      });
    }
  }

  // Detect suspected customer/bill backup JSON exports
  if (/\.json$/i.test(relPath) && relPath !== 'package.json' && relPath !== 'package-lock.json') {
    const hasCustomerBackupShape =
      /"customers"\s*:/.test(text) && /"phone"\s*:/.test(text);
    const hasBillBackupShape =
      /"bills"\s*:/.test(text) && /"(?:totalAmount|items)"\s*:/.test(text);
    if (hasCustomerBackupShape || hasBillBackupShape) {
      findings.push({
        type: 'secret',
        path: relPath,
        source: sourceLabel,
        reason: 'Suspected customer/bill backup JSON payload (content redacted)',
      });
    }
  }

  return findings;
}

export function runGuard(rawOptions, env = process.env) {
  checkForbiddenEnvironment(env);

  const resolvedRepo = path.resolve(rawOptions.repo || process.cwd());
  if (!fs.existsSync(resolvedRepo)) {
    throw new Error(`Target repository does not exist: ${resolvedRepo}`);
  }
  const repoStat = fs.lstatSync(resolvedRepo);
  if (repoStat.isSymbolicLink()) {
    throw new Error('Security violation: --repo path cannot be a symlink.');
  }
  const repoRealPath = fs.realpathSync(resolvedRepo);

  // Verify valid git repository
  const inside = runGitText(repoRealPath, ['rev-parse', '--is-inside-work-tree']).trim();
  if (inside !== 'true') {
    throw new Error(`Target is not a git worktree: ${repoRealPath}`);
  }

  let taskConfig = {};
  if (rawOptions.task) {
    taskConfig = loadTaskFile(rawOptions.task, repoRealPath);
  }

  let cwdRealPath = null;
  try {
    cwdRealPath = fs.realpathSync(process.cwd());
  } catch {
    cwdRealPath = path.resolve(process.cwd());
  }
  const isExternalRepoAudit = repoRealPath !== cwdRealPath;

  if (
    rawOptions.baseline !== undefined &&
    taskConfig.baseline !== undefined &&
    rawOptions.baseline !== taskConfig.baseline
  ) {
    throw new Error(
      `Baseline conflict: CLI --baseline (${rawOptions.baseline}) differs from task baseline (${taskConfig.baseline}).`
    );
  }

  const explicitBaseline = rawOptions.baseline ?? taskConfig.baseline;
  if (isExternalRepoAudit && !explicitBaseline) {
    throw new Error(
      'Security violation: auditing an external --repo requires an explicit --baseline (or task.baseline) from a trusted source.'
    );
  }
  const baselineRef = explicitBaseline ?? 'HEAD';
  const rawAllow =
    rawOptions.allow && rawOptions.allow.length > 0
      ? rawOptions.allow
      : Array.isArray(taskConfig.allow)
        ? taskConfig.allow
        : [];

  const allowSet = new Set(rawAllow.map(normalizeAllowPath));
  const allowedZones = parseZones(
    rawOptions.zones ?? taskConfig.allowedZones ?? [ZONES.GREEN]
  );

  const maxFiles =
    rawOptions.maxFiles !== undefined
      ? rawOptions.maxFiles
      : taskConfig.maxFiles !== undefined
        ? taskConfig.maxFiles
        : allowSet.size;

  if (!Number.isInteger(maxFiles) || maxFiles < 0) {
    throw new Error(`Invalid maxFiles value: ${maxFiles}`);
  }

  const baselineSha = runGitText(repoRealPath, [
    'rev-parse',
    '--verify',
    '--end-of-options',
    `${baselineRef}^{commit}`,
  ]).trim();

  const headSha = runGitText(repoRealPath, [
    'rev-parse',
    '--verify',
    'HEAD^{commit}',
  ]).trim();

  const violations = [];
  const affected = new Map(); // path -> { sources: Set<string>, statuses: Set<string> }
  const renames = [];

  const recordPath = (filePath, source, status) => {
    const pathErr = validateGitReportedPath(filePath);
    if (pathErr) {
      violations.push({
        type: 'path',
        path: filePath,
        reason: `${pathErr} (${source})`,
      });
    }
    if (!affected.has(filePath)) {
      affected.set(filePath, { sources: new Set(), statuses: new Set() });
    }
    const entry = affected.get(filePath);
    entry.sources.add(source);
    entry.statuses.add(status);
  };

  const ingestDiffEntries = (entries, source) => {
    for (const entry of entries) {
      if (entry.oldPath !== undefined && entry.newPath !== undefined) {
        renames.push({
          source,
          status: entry.status,
          oldPath: entry.oldPath,
          newPath: entry.newPath,
        });
        recordPath(entry.oldPath, source, `${entry.status}:old`);
        recordPath(entry.newPath, source, `${entry.status}:new`);
      } else {
        recordPath(entry.filePath, source, entry.status);
      }
    }
  };

  // 1. Committed changes vs baseline
  if (baselineSha !== headSha) {
    const committedBuf = runGitBuffer(repoRealPath, [
      'diff',
      '--no-ext-diff',
      '--no-textconv',
      '--name-status',
      '-M',
      '-C',
      '-z',
      baselineSha,
      headSha,
    ]);
    ingestDiffEntries(parseNameStatusZ(committedBuf), 'committed');
  }

  // 2. Staged changes
  const stagedBuf = runGitBuffer(repoRealPath, [
    'diff',
    '--no-ext-diff',
    '--no-textconv',
    '--cached',
    '--name-status',
    '-M',
    '-C',
    '-z',
  ]);
  const stagedEntries = parseNameStatusZ(stagedBuf);
  ingestDiffEntries(stagedEntries, 'staged');

  // 3. Unstaged changes
  const unstagedBuf = runGitBuffer(repoRealPath, [
    'diff',
    '--no-ext-diff',
    '--no-textconv',
    '--name-status',
    '-M',
    '-C',
    '-z',
  ]);
  const unstagedEntries = parseNameStatusZ(unstagedBuf);
  ingestDiffEntries(unstagedEntries, 'unstaged');

  // 4. Untracked files
  const untrackedBuf = runGitBuffer(repoRealPath, [
    'ls-files',
    '--others',
    '--exclude-standard',
    '-z',
  ]);
  for (const filePath of parseNulTokens(untrackedBuf)) {
    recordPath(filePath, 'untracked', '??');
  }

  // 5. Symlink & gitlink check in index and HEAD tree
  const indexLs = parseLsEntriesZ(
    runGitBuffer(repoRealPath, ['ls-files', '-s', '-z'])
  );
  const headLs = parseLsEntriesZ(
    runGitBuffer(repoRealPath, ['ls-tree', '-r', '-z', headSha])
  );
  for (const sym of new Set([...indexLs.symlinks, ...headLs.symlinks])) {
    violations.push({
      type: 'symlink',
      path: sym,
      reason: 'Git symlink (mode 120000) is forbidden',
    });
  }
  for (const gl of new Set([...indexLs.gitlinks, ...headLs.gitlinks])) {
    violations.push({
      type: 'gitlink',
      path: gl,
      reason: 'Git submodule/gitlink (mode 160000) is forbidden',
    });
  }

  // Case-collision check against tracked paths (critical on case-insensitive Windows FS)
  const trackedLowerMap = new Map();
  for (const trackedPath of new Set([...indexLs.paths, ...headLs.paths])) {
    const lower = trackedPath.toLowerCase();
    const prev = trackedLowerMap.get(lower);
    if (prev && prev !== trackedPath) {
      violations.push({
        type: 'path',
        path: trackedPath,
        reason: `Case-collision with tracked path "${prev}"`,
      });
    } else {
      trackedLowerMap.set(lower, trackedPath);
    }
  }
  for (const affectedPath of affected.keys()) {
    const trackedExact = trackedLowerMap.get(affectedPath.toLowerCase());
    if (trackedExact && trackedExact !== affectedPath) {
      violations.push({
        type: 'path',
        path: affectedPath,
        reason: `Case-collision with tracked path "${trackedExact}"`,
      });
    }
  }

  // Also verify on-disk symlink & exact casing for allowlisted targets (even if content unchanged)
  for (const allowPath of allowSet) {
    if (affected.has(allowPath)) continue;
    const allowDiskErr = checkSymlinkSegmentsOnDisk(repoRealPath, allowPath);
    if (allowDiskErr) {
      violations.push({
        type: 'path',
        path: allowPath,
        reason: allowDiskErr,
      });
    }
  }

  // 6. Check max files limit
  if (affected.size > maxFiles) {
    violations.push({
      type: 'max-files',
      path: '(summary)',
      reason: `Changed file count (${affected.size}) exceeds maxFiles (${maxFiles})`,
    });
  }

  // 7. Per-file policy, zone, allowlist, symlink-on-disk, sensitive filename, working-tree content scan
  const evaluatedFiles = [];
  for (const [filePath, meta] of affected.entries()) {
    const zone = classifyPath(filePath);
    evaluatedFiles.push({
      path: filePath,
      zone,
      sources: [...meta.sources],
      statuses: [...meta.statuses],
    });

    if (zone === ZONES.RED || zone === ZONES.UNCLASSIFIED) {
      violations.push({
        type: 'zone',
        path: filePath,
        reason: `Zone "${zone}" is strictly forbidden`,
      });
    } else if (!allowedZones.has(zone)) {
      violations.push({
        type: 'zone',
        path: filePath,
        reason: `Zone "${zone}" is not enabled for this task (allowed: ${[...allowedZones].join(',')})`,
      });
    }

    if (!allowSet.has(filePath)) {
      violations.push({
        type: 'allowlist',
        path: filePath,
        reason: 'File is outside exact task allowlist',
      });
    }

    const diskSymlinkErr = checkSymlinkSegmentsOnDisk(repoRealPath, filePath);
    if (diskSymlinkErr) {
      violations.push({
        type: 'symlink',
        path: filePath,
        reason: diskSymlinkErr,
      });
    }

    const sensitiveNameErr = checkSensitiveFilename(filePath);
    if (sensitiveNameErr) {
      violations.push({
        type: 'secret',
        path: filePath,
        reason: `${sensitiveNameErr} (value redacted)`,
      });
    }

    // Scan working-tree content if present as regular file
    const diskPath = path.join(repoRealPath, ...filePath.split('/'));
    if (!diskSymlinkErr) {
      try {
        const st = fs.lstatSync(diskPath);
        if (st.isFile()) {
          const content = fs.readFileSync(diskPath);
          violations.push(...scanBufferForSecrets(content, filePath, 'working-tree'));
        }
      } catch (err) {
        if (!err || err.code !== 'ENOENT') {
          throw err;
        }
      }
    }
  }

  // 8. Scan staged blobs for secrets (even if overwritten in working tree)
  for (const entry of stagedEntries) {
    const targetPath = entry.newPath ?? entry.filePath;
    if (!targetPath || entry.status.startsWith('D')) continue;
    try {
      const stagedContent = runGitBuffer(repoRealPath, ['show', `:0:${targetPath}`]);
      violations.push(...scanBufferForSecrets(stagedContent, targetPath, 'staged-index'));
    } catch {
      // Ignore if absent from stage 0
    }
  }

  // 9. Scan blobs in commits between baselineSha and headSha for secrets / symlinks
  if (baselineSha !== headSha) {
    const revListText = runGitText(repoRealPath, [
      'rev-list',
      `${baselineSha}..${headSha}`,
    ]).trim();
    const commits = revListText ? revListText.split(/\r?\n/).filter(Boolean) : [];
    for (const commit of commits) {
      const commitDiff = parseNameStatusZ(
        runGitBuffer(repoRealPath, [
          'diff-tree',
          '--no-commit-id',
          '--name-status',
          '-r',
          '-M',
          '-C',
          '-z',
          commit,
        ])
      );
      for (const item of commitDiff) {
        if (item.status.startsWith('D')) continue;
        const p = item.newPath ?? item.filePath;
        if (!p) continue;
        const sensitiveNameErr = checkSensitiveFilename(p);
        if (sensitiveNameErr) {
          violations.push({
            type: 'secret',
            path: p,
            reason: `${sensitiveNameErr} in commit ${commit.slice(0, 7)}`,
          });
        }
        try {
          const treeLine = runGitText(repoRealPath, ['ls-tree', '-z', commit, '--', p]);
          const parsedLs = parseLsEntriesZ(Buffer.from(treeLine, 'utf8'));
          if (parsedLs.symlinks.length > 0) {
            violations.push({
              type: 'symlink',
              path: p,
              reason: `Git symlink in commit ${commit.slice(0, 7)}`,
            });
          }
          const blob = runGitBuffer(repoRealPath, ['show', `${commit}:${p}`]);
          violations.push(
            ...scanBufferForSecrets(blob, p, `commit:${commit.slice(0, 7)}`)
          );
        } catch {
          // Blob unavailable (e.g. gitlink or deleted)
        }
      }
    }
  }

  // Deduplicate identical violations
  const uniqueViolations = [];
  const seenKeys = new Set();
  for (const v of violations) {
    const key = `${v.type}|${v.path}|${v.source ?? ''}|${v.reason}`;
    if (!seenKeys.has(key)) {
      seenKeys.add(key);
      uniqueViolations.push(v);
    }
  }

  return {
    passed: uniqueViolations.length === 0,
    repo: repoRealPath,
    baseline: baselineSha,
    head: headSha,
    allowedZones: [...allowedZones],
    maxFiles,
    allowlist: [...allowSet],
    changedCount: affected.size,
    files: evaluatedFiles,
    renames,
    violations: uniqueViolations,
  };
}

function formatHumanReport(result) {
  const lines = [
    `AI-GUARD: ${result.passed ? 'PASS' : 'FAIL'}`,
    `Repo: ${result.repo}`,
    `Baseline: ${result.baseline.slice(0, 12)} | HEAD: ${result.head.slice(0, 12)}`,
    `Allowed zones: ${result.allowedZones.join(', ')} | Max files: ${result.maxFiles} | Changed: ${result.changedCount}`,
  ];
  if (result.files.length > 0) {
    lines.push('Changed files:');
    for (const f of result.files) {
      lines.push(
        `  - [${f.zone}] ${f.path} (${f.sources.join(', ')}; ${f.statuses.join(', ')})`
      );
    }
  }
  if (result.violations.length > 0) {
    lines.push('Violations:');
    for (const v of result.violations) {
      lines.push(`  x [${v.type}] ${v.path}: ${v.reason}`);
    }
  }
  return lines.join('\n');
}

function printHelp() {
  console.log(
    [
      'Usage: node scripts/ai-guard.mjs [options]',
      '',
      'Options:',
      '  --repo <path>        Target git repo (default: cwd)',
      '  --baseline <ref>     Baseline commit/ref (default: HEAD)',
      '  --allow <paths>      Exact relative file paths (comma-separated or repeatable)',
      '  --max-files <n>      Maximum unique affected files allowed',
      '  --zones <list>       Allowed zones: green (default) or green,yellow (RED is never allowed)',
      '  --task <file.json>   External task spec JSON outside --repo',
      '  --json               Print JSON report',
      '  --help               Show this help',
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
    const cli = parseCliArgs(process.argv.slice(2));
    if (cli.help) {
      printHelp();
      process.exit(0);
    }
    const result = runGuard(cli);
    if (cli.json) {
      console.log(JSON.stringify(result, null, 2));
    } else {
      console.log(formatHumanReport(result));
    }
    process.exit(result.passed ? 0 : 1);
  } catch (err) {
    console.error(`AI-GUARD ERROR: ${err instanceof Error ? err.message : String(err)}`);
    process.exit(2);
  }
}
