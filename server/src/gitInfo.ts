import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type { GitInfo } from './types.js';

function git(args: string[], cwd: string): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile('git', args, { cwd, timeout: 5000, windowsHide: true }, (err, stdout) => {
      if (err) reject(err);
      else resolve(stdout);
    });
  });
}

export async function getGitInfo(dir: string): Promise<GitInfo> {
  if (!fs.existsSync(path.join(dir, '.git'))) return { isRepo: false };
  try {
    const [status, log] = await Promise.all([
      git(['status', '--porcelain', '-b'], dir),
      git(['log', '-1', '--format=%cI%n%s'], dir).catch(() => ''),
    ]);
    const lines = status.split(/\r?\n/).filter(Boolean);
    const branchLine = lines[0] ?? '';
    const branch = branchLine.replace(/^## /, '').split('...')[0] || undefined;
    const changedFiles = lines.length - 1;
    const [lastCommitAt, lastCommitMessage] = log.split(/\r?\n/);
    return {
      isRepo: true,
      branch,
      changedFiles,
      lastCommitAt: lastCommitAt || undefined,
      lastCommitMessage: lastCommitMessage || undefined,
    };
  } catch {
    return { isRepo: true };
  }
}
