export type RunMode = 'local' | 'external';

/**
 * 포트/호스트 환경변수 주입 방식. 명령 인자 방식은 commands.dev 안의
 * {port}/{host} 자리표시자로 선언한다.
 */
export interface InjectSpec {
  env?: string;
}

export interface ProjectYaml {
  name: string;
  nameKo?: string;
  description?: string;
  stack?: string[];
  commands?: { dev?: string; build?: string; test?: string };
  service?: { port?: number; url?: string };
  inject?: { port?: InjectSpec; host?: InjectSpec };
  defaultMode?: RunMode;
  docs?: string[];
}

/** 대시보드에서 마지막으로 실행한 설정(포트·모드). 다음 실행의 기본값으로 쓰인다. */
export interface LastRun {
  mode: RunMode;
  port?: number;
  url?: string;
  startedAt: string;
}

export interface RegistryEntry {
  id: string;
  path: string;
  registeredAt: string;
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

export interface OrphanProc {
  projectId: string;
  pid: number;
  port?: number;
  command: string;
  startedAt: string;
  alive: boolean;
}
