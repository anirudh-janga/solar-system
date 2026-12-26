// npm run alloc:all
// Runs the allocation check on every world, on this machine, and records the result on the current
// commit on GitHub. Merges of frame code wait for it: see mergeGate.ts.
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { listWorldIdsNode } from '../../src/worlds/registry.node.ts';
import { ALLOC_STATUS } from './mergeGate.ts';

const root = join(import.meta.dirname, '..', '..');

function run(command: string, args: readonly string[]): string {
  return execFileSync(command, args, { cwd: root, encoding: 'utf8' }).trim();
}

/** The current commit. Throws if files differ from it, since the result would not describe it. */
function cleanCommit(): string {
  if (run('git', ['status', '--porcelain']) !== '') {
    throw new Error('there are uncommitted changes: commit or remove them first');
  }
  return run('git', ['rev-parse', 'HEAD']);
}

function requireNodeVersion(): void {
  const wanted = readFileSync(join(root, '.nvmrc'), 'utf8').trim().replace(/^v/, '').split('.')[0];
  const actual = process.versions.node.split('.')[0];
  if (actual !== wanted) throw new Error(`use Node ${wanted}: this is Node ${actual}`);
}

async function requireBrowser(): Promise<void> {
  try {
    await (await chromium.launch()).close();
  } catch (error) {
    const reason = error instanceof Error ? error.message.split('\n')[0] : String(error);
    throw new Error(
      `the test browser does not start (${reason}). If it is missing, run: npx playwright install --only-shell chromium`,
      { cause: error },
    );
  }
}

function requireOnGitHub(sha: string): void {
  try {
    run('gh', ['api', `repos/{owner}/{repo}/commits/${sha}`, '--silent']);
  } catch {
    throw new Error(`GitHub does not have commit ${sha.slice(0, 7)}, or gh is not signed in: push first`); // prettier-ignore
  }
}

async function main(): Promise<number> {
  requireNodeVersion();
  const sha = cleanCommit();
  requireOnGitHub(sha);
  await requireBrowser();

  const worlds = await listWorldIdsNode();
  const failed: string[] = [];
  for (const world of worlds) {
    console.log(`\n${world}: running, prints nothing until it finishes`);
    const script = join(import.meta.dirname, 'alloc.ts');
    const { status } = spawnSync(process.execPath, [script, `world=${world}`], {
      cwd: root,
      stdio: 'inherit',
    });
    if (status !== 0) failed.push(world);
  }

  if (cleanCommit() !== sha) throw new Error('the commit changed during the check: run it again');
  const passed = failed.length === 0;
  const summary = passed ? `passed: ${worlds.join(', ')}` : `failed: ${failed.join(', ')}`;
  run('gh', [
    'api',
    `repos/{owner}/{repo}/statuses/${sha}`,
    '--silent',
    '-f',
    `state=${passed ? 'success' : 'failure'}`,
    '-f',
    `context=${ALLOC_STATUS}`,
    '-f',
    `description=${summary}`.slice(0, 140),
  ]);
  console.log(`\n${summary}. Recorded on ${sha.slice(0, 7)}.`);
  return passed ? 0 : 1;
}

main().then(
  (code) => process.exit(code),
  (error: unknown) => {
    console.error(`alloc:all: ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  },
);
