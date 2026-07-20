import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DATA_DIR } from './config.js';
import type { RegistryEntry } from './types.js';

const REGISTRY_FILE = path.join(DATA_DIR, 'registry.json');

interface Registry {
  projects: RegistryEntry[];
}

function load(): Registry {
  try {
    return JSON.parse(fs.readFileSync(REGISTRY_FILE, 'utf8'));
  } catch {
    return { projects: [] };
  }
}

function save(reg: Registry) {
  fs.writeFileSync(REGISTRY_FILE, JSON.stringify(reg, null, 2), 'utf8');
}

export function listEntries(): RegistryEntry[] {
  return load().projects;
}

export function getEntry(id: string): RegistryEntry | undefined {
  return load().projects.find((p) => p.id === id);
}

export function makeId(projectPath: string): string {
  const base = path
    .basename(projectPath)
    .toLowerCase()
    .replace(/[^a-z0-9가-힣_-]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'project';
  const hash = crypto.createHash('sha1').update(path.resolve(projectPath).toLowerCase()).digest('hex').slice(0, 6);
  return `${base}-${hash}`;
}

export function addEntry(projectPath: string): RegistryEntry {
  const abs = path.resolve(projectPath);
  const reg = load();
  const existing = reg.projects.find((p) => path.resolve(p.path).toLowerCase() === abs.toLowerCase());
  if (existing) throw Object.assign(new Error('이미 등록된 프로젝트입니다.'), { code: 'duplicate', status: 409 });
  const entry: RegistryEntry = { id: makeId(abs), path: abs, registeredAt: new Date().toISOString() };
  reg.projects.push(entry);
  save(reg);
  return entry;
}

export function removeEntry(id: string): boolean {
  const reg = load();
  const before = reg.projects.length;
  reg.projects = reg.projects.filter((p) => p.id !== id);
  save(reg);
  return reg.projects.length < before;
}
