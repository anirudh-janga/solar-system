// A Claude Code PreToolUse hook, set up in .claude/settings.json: reads the Bash call on stdin and
// exits with 2, which blocks it, if it would merge a pull request that mergeGate.ts does not allow.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import {
  ALLOC_STATUS,
  mergeBlocker,
  mergeTargets,
  type MergeTarget,
  type PullRequest,
} from './mergeGate.ts';

function gh(args: readonly string[], cwd: string): unknown {
  return JSON.parse(execFileSync('gh', args, { cwd, encoding: 'utf8', timeout: 20_000 }));
}

function readPullRequest(target: MergeTarget, cwd: string): PullRequest {
  const pr = gh(
    [
      'pr',
      'view',
      ...(target.selector === null ? [] : [target.selector]),
      ...(target.repo === null ? [] : ['--repo', target.repo]),
      '--json',
      'number,url,headRefOid,changedFiles,files',
    ],
    cwd,
  ) as {
    number: number;
    url: string;
    headRefOid: string;
    changedFiles: number;
    files: { path: string }[];
  };
  const repo = new URL(pr.url).pathname.split('/').slice(1, 3).join('/');
  const { statuses } = gh(
    ['api', `repos/${repo}/commits/${pr.headRefOid}/status?per_page=100`],
    cwd,
  ) as { statuses: { context: string; state: string }[] };
  return {
    number: pr.number,
    headSha: pr.headRefOid,
    files: pr.files.map((f) => f.path),
    changedFiles: pr.changedFiles,
    allocState: statuses.find((s) => s.context === ALLOC_STATUS)?.state ?? null,
  };
}

try {
  const call = JSON.parse(readFileSync(0, 'utf8')) as {
    cwd?: string;
    tool_input?: { command?: string };
  };
  const cwd = call.cwd ?? process.cwd();
  for (const target of mergeTargets(call.tool_input?.command ?? '')) {
    const blocker = mergeBlocker(readPullRequest(target, cwd));
    if (blocker !== null) {
      console.error(blocker);
      process.exitCode = 2;
    }
  }
} catch (error) {
  const reason = error instanceof Error ? error.message : String(error);
  console.error(`Merge blocked: could not read the allocation check. ${reason}`);
  process.exitCode = 2;
}
