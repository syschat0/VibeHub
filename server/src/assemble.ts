import fs from 'node:fs';
import type { ProjectInfo, RegistryEntry } from './types.js';
import { loadYaml } from './projectYaml.js';
import { getGitInfo } from './gitInfo.js';
import { checkCompliance } from './compliance.js';
import { isRunning, portInjectable, hostInjectable } from './procman.js';
import { getLastRun } from './lastRun.js';
import { listEntries } from './registry.js';

const DOC_FILES = ['README.md', 'TASK.md', 'AGENTS.md', 'project.yaml'];

/** 등록 항목 + 파일 시스템 상태를 종합해 프로젝트 정보를 만든다. (진실의 원천: 프로젝트 폴더) */
export async function assembleProject(entry: RegistryEntry, otherDeclaredPorts?: Map<number, string>): Promise<ProjectInfo> {
  const exists = fs.existsSync(entry.path) && fs.statSync(entry.path).isDirectory();
  if (!exists) {
    return {
      id: entry.id,
      path: entry.path,
      exists: false,
      registeredAt: entry.registeredAt,
      name: entry.id,
      portInjectable: false,
      hostInjectable: false,
    };
  }

  const { yaml, error: yamlError } = loadYaml(entry.path);
  const git = await getGitInfo(entry.path);
  const run = isRunning(entry.id);

  const ports = otherDeclaredPorts ?? (await declaredPortsExcept(entry.id));
  const compliance = checkCompliance(entry.path, yaml, yamlError, ports);

  let lastModifiedAt: string | undefined;
  try {
    lastModifiedAt = fs.statSync(entry.path).mtime.toISOString();
  } catch {
    // 무시
  }
  if (git.lastCommitAt && (!lastModifiedAt || git.lastCommitAt > lastModifiedAt)) lastModifiedAt = git.lastCommitAt;

  return {
    id: entry.id,
    path: entry.path,
    exists: true,
    registeredAt: entry.registeredAt,
    name: yaml?.name || entry.id,
    nameKo: yaml?.nameKo,
    yaml,
    yamlError,
    git,
    run,
    compliance,
    docs: DOC_FILES.map((f) => ({ file: f, exists: fs.existsSync(`${entry.path}/${f}`) })),
    lastModifiedAt,
    lastRun: getLastRun(entry.id),
    portInjectable: portInjectable(yaml),
    hostInjectable: hostInjectable(yaml),
  };
}

interface DeclaredPort {
  id: string;
  port: number;
  name: string;
}

/** 등록된 모든 프로젝트의 선언 포트를 project.yaml 1회 읽기로 수집한다. */
function declaredPorts(): DeclaredPort[] {
  const items: DeclaredPort[] = [];
  for (const entry of listEntries()) {
    if (!fs.existsSync(entry.path)) continue;
    const { yaml } = loadYaml(entry.path);
    const port = yaml?.service?.port;
    if (port !== undefined) items.push({ id: entry.id, port, name: yaml?.name || entry.id });
  }
  return items;
}

/** 수집된 선언 포트에서 특정 프로젝트를 뺀 맵 (port → 프로젝트명) */
function portsExcept(all: DeclaredPort[], excludeId: string): Map<number, string> {
  const map = new Map<number, string>();
  for (const d of all) {
    if (d.id === excludeId) continue;
    if (!map.has(d.port)) map.set(d.port, d.name);
  }
  return map;
}

/** 특정 프로젝트를 제외한 나머지 프로젝트들의 선언 포트 맵 (port → 프로젝트명) */
export async function declaredPortsExcept(excludeId: string): Promise<Map<number, string>> {
  return portsExcept(declaredPorts(), excludeId);
}

export async function assembleAll(): Promise<ProjectInfo[]> {
  // 선언 포트는 프로젝트마다 다시 읽지 않고 한 번만 수집한다 (N개 프로젝트 → N² yaml 읽기 방지)
  const all = declaredPorts();
  return Promise.all(listEntries().map((e) => assembleProject(e, portsExcept(all, e.id))));
}
