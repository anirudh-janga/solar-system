// The rule that a pull request which changes frame code may merge only after the allocation check
// has passed, on a developer's machine, for its exact last commit.

/** The commit status that `npm run alloc:all` sets on GitHub. */
export const ALLOC_STATUS = 'alloc (local)';

const FRAME_PATHS = [
  'src/main.ts',
  'src/worlds/',
  'src/ui/',
  'src/scenes/',
  'src/core/',
  'src/gpu/',
  'tools/perf/',
  'package.json',
  'package-lock.json',
];

/** Whether a change to this file can change what the frame loop allocates. */
export function isFrameCode(path: string): boolean {
  if (path.endsWith('.test.ts')) return false;
  return FRAME_PATHS.some((p) => (p.endsWith('/') ? path.startsWith(p) : path === p));
}

/** Which pull request a command merges: a number, URL or branch, or null for the current branch's. */
export interface MergeTarget {
  readonly selector: string | null;
  readonly repo: string | null;
}

const FLAGS_WITH_VALUE = new Set([
  '-A', '--author-email', '-b', '--body', '-F', '--body-file', '--match-head-commit',
  '-t', '--subject',
]); // prettier-ignore

/**
 * The pull requests that a shell command would merge. It reads ordinary commands, not every trick a
 * shell allows: it is there to catch a forgotten check, not someone set on avoiding it.
 */
export function mergeTargets(command: string): MergeTarget[] {
  const targets: MergeTarget[] = [];
  const start = String.raw`(?:^|[;&|(\n])\s*(?:\w+=\S*\s+)*`;
  for (const [, args = ''] of command.matchAll(
    new RegExp(String.raw`${start}gh\s+pr\s+merge\b([^;&|)\n]*)`, 'g'),
  )) {
    const words = (args.match(/"[^"]*"|'[^']*'|\S+/g) ?? []).map((w) =>
      w.replace(/^(["'])(.*)\1$/, '$2'),
    );
    let selector: string | null = null;
    let repo: string | null = null;
    for (let i = 0; i < words.length; i++) {
      const word = words[i] ?? '';
      if (word === '-R' || word === '--repo') repo = words[++i] ?? null;
      else if (word.startsWith('--repo=')) repo = word.slice('--repo='.length);
      else if (FLAGS_WITH_VALUE.has(word)) i++;
      else if (!word.startsWith('-')) selector ??= word;
    }
    targets.push({ selector, repo });
  }
  const api = new RegExp(String.raw`${start}gh\s+api\b[^;&|)\n]*repos/([^/\s]+/[^/\s]+)/pulls/(\d+)/merge\b`, 'g'); // prettier-ignore
  for (const [, repo = '', selector = ''] of command.matchAll(api)) {
    targets.push({ selector, repo: repo.includes('{') ? null : repo });
  }
  return targets;
}

export interface PullRequest {
  readonly number: number;
  readonly headSha: string;
  readonly files: readonly string[];
  /** GitHub lists at most 100 files, so this can be larger than `files.length`. */
  readonly changedFiles: number;
  /** The latest state of `ALLOC_STATUS` on the last commit, or null if it was never set. */
  readonly allocState: string | null;
}

/** Why this pull request may not merge yet, or null if it may. */
export function mergeBlocker(pr: PullRequest): string | null {
  if (pr.files.length === pr.changedFiles && !pr.files.some(isFrameCode)) return null;
  if (pr.allocState === 'success') return null;
  const found = pr.allocState === null ? 'has not been run' : `is "${pr.allocState}"`;
  return (
    `#${pr.number} changes frame code, and the local allocation check ${found} for its last ` +
    `commit, ${pr.headSha.slice(0, 7)}. Check out that commit and run "npm run alloc:all", then ` +
    `merge again. If a sandbox stops it, ask the person to run it.`
  );
}
