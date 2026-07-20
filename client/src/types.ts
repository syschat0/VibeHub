export type RunMode = 'local' | 'external';

export interface ProjectYaml {
  name: string;
  nameKo?: string;
  description?: string;
  stack?: string[];
  commands?: { dev?: string; build?: string; test?: string };
  service?: { port?: number; url?: string };
  inject?: { port?: { env?: string }; host?: { env?: string } };
  defaultMode?: RunMode;
  docs?: string[];
}

export interface GitInfo {
  isRepo: boolean;
  branch?: string;
  changedFiles?: number;
  lastCommitAt?: string;
  lastCommitMessage?: string;
}

export interface ComplianceItem {
  key: string;
  label: string;
  ok: boolean;
  level: 'error' | 'warn' | 'info';
  detail?: string;
}

export interface Compliance {
  ok: boolean;
  passed: number;
  total: number;
  items: ComplianceItem[];
}

export interface RunStatus {
  pid: number;
  port?: number;
  mode: RunMode;
  host: string;
  command: string;
  startedAt: string;
  urls: string[];
}

export interface RunMeta {
  file: string;
  command: string;
  port?: number;
  mode: RunMode;
  startedAt: string;
  endedAt?: string;
  exitCode?: number | null;
  /** 사용자가 중지 버튼으로 끝낸 실행 (비정상 종료와 구분) */
  stopped?: boolean;
}

export interface LastRun {
  mode: RunMode;
  port?: number;
  url?: string;
  startedAt: string;
}

export interface DocEntry {
  file: string;
  exists: boolean;
}

export interface ProjectInfo {
  id: string;
  path: string;
  exists: boolean;
  registeredAt: string;
  name: string;
  nameKo?: string;
  yaml?: ProjectYaml;
  yamlError?: string;
  git?: GitInfo;
  run?: RunStatus;
  compliance?: Compliance;
  docs?: DocEntry[];
  lastModifiedAt?: string;
  lastRun?: LastRun;
  portInjectable: boolean;
  hostInjectable: boolean;
}

export interface Listener {
  address: string;
  port: number;
  pid: number;
  processName?: string;
}

export interface PortRow {
  id: string;
  name: string;
  declaredPort?: number;
  runningPort?: number;
  mode?: RunMode;
  running: boolean;
  urls: string[];
  portInjectable: boolean;
  hostInjectable: boolean;
  occupant?: Listener;
}

export interface OrphanProc {
  projectId: string;
  pid: number;
  port?: number;
  command: string;
  startedAt: string;
  alive: boolean;
}

export interface SystemInfo {
  version: string;
  port: number;
  lanIp?: string;
  orphans: OrphanProc[];
  projectCount: number;
}

export interface ApiError {
  error: string;
  message: string;
  occupant?: Listener;
  suggestedPort?: number;
  injectable?: boolean;
}
