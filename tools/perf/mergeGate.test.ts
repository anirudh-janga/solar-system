import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { isFrameCode, mergeBlocker, mergeTargets, type PullRequest } from './mergeGate';

describe('isFrameCode', () => {
  it.each(['src/main.ts', 'src/core/moon.ts', 'tools/perf/alloc.ts', 'package.json'])(
    'includes %s',
    (path) => expect(isFrameCode(path)).toBe(true),
  );
  it.each(['src/core/moon.test.ts', 'AGENTS.md', 'src/main.ts.md', 'tools/capture/run.ts'])(
    'leaves out %s',
    (path) => expect(isFrameCode(path)).toBe(false),
  );
});

describe('mergeTargets', () => {
  const target = (selector: string | null, repo: string | null = null) => [{ selector, repo }];
  it.each([
    ['gh pr merge 97 --merge', target('97')],
    ['gh pr merge --merge --match-head-commit abc 97', target('97')],
    ['gh pr merge --squash', target(null)],
    ['git push && gh pr merge 5 -t "a title"', target('5')],
    ['GH_DEBUG=1 gh  pr  merge fix/branch -R a/b', target('fix/branch', 'a/b')],
    ['gh api -X PUT repos/a/b/pulls/12/merge', target('12', 'a/b')],
    ['gh api -X PUT repos/{owner}/{repo}/pulls/12/merge', target('12')],
    ['gh pr view 97', []],
    ['git commit -m "explain gh pr merge 5"', []],
    ['git merge main', []],
  ])('%s', (command, expected) => expect(mergeTargets(command)).toEqual(expected));
});

describe('mergeBlocker', () => {
  const pr: PullRequest = {
    number: 7,
    headSha: 'abcdef0123',
    files: ['src/core/moon.ts'],
    changedFiles: 1,
    allocState: null,
  };
  it('blocks frame code until the check has passed', () => {
    expect(mergeBlocker(pr)).toMatch(/#7 .*has not been run.*abcdef0.*alloc:all/);
    expect(mergeBlocker({ ...pr, allocState: 'failure' })).toMatch(/is "failure"/);
    expect(mergeBlocker({ ...pr, allocState: 'success' })).toBeNull();
  });
  it('lets other changes through', () => {
    expect(mergeBlocker({ ...pr, files: ['README.md'] })).toBeNull();
  });
  it('blocks when GitHub did not list every file', () => {
    expect(mergeBlocker({ ...pr, files: ['README.md'], changedFiles: 101 })).not.toBeNull();
  });
});

it('is set up as a hook on Bash commands', () => {
  const settings = JSON.parse(readFileSync('.claude/settings.json', 'utf8')) as {
    hooks: { PreToolUse?: { matcher: string; hooks: { command: string }[] }[] };
  };
  const hook = settings.hooks.PreToolUse?.find((h) => h.matcher === 'Bash');
  expect(hook?.hooks[0]?.command).toContain('tools/perf/mergeHook.ts');
});
