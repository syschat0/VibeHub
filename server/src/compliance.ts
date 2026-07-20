import fs from 'node:fs';
import path from 'node:path';
import type { Compliance, ComplianceItem, ProjectYaml } from './types.js';
import { portInjectable, hostInjectable } from './procman.js';

/**
 * VibeHub 호환 규격 검사 (PRD 4.6)
 */
export function checkCompliance(
  projectDir: string,
  yaml: ProjectYaml | undefined,
  yamlError: string | undefined,
  otherDeclaredPorts: Map<number, string>,
): Compliance {
  const items: ComplianceItem[] = [];

  items.push({
    key: 'yaml-valid',
    label: 'project.yaml 유효성',
    ok: !!yaml && !yamlError,
    level: 'error',
    detail: yamlError,
  });

  items.push({
    key: 'dev-command',
    label: 'dev 실행 명령 정의',
    ok: !!yaml?.commands?.dev,
    level: 'error',
    detail: yaml?.commands?.dev ? undefined : 'commands.dev가 없습니다.',
  });

  items.push({
    key: 'build-test-commands',
    label: 'build/test 명령 정의',
    ok: !!yaml?.commands?.build || !!yaml?.commands?.test,
    level: 'info',
    detail: yaml?.commands?.build || yaml?.commands?.test ? undefined : 'build/test 명령이 없습니다.',
  });

  const port = yaml?.service?.port;
  items.push({
    key: 'port-declared',
    label: '포트 선언',
    ok: port !== undefined,
    level: 'warn',
    detail: port !== undefined ? undefined : 'service.port가 선언되어 있지 않습니다.',
  });

  if (port !== undefined) {
    const conflictWith = otherDeclaredPorts.get(port);
    items.push({
      key: 'port-conflict',
      label: '다른 프로젝트와 포트 충돌 없음',
      ok: !conflictWith,
      level: 'warn',
      detail: conflictWith ? `포트 ${port}이(가) '${conflictWith}' 프로젝트와 겹칩니다.` : undefined,
    });
  }

  items.push({
    key: 'port-injectable',
    label: '포트 파라미터화 (자동 할당 가능)',
    ok: portInjectable(yaml),
    level: 'info',
    detail: portInjectable(yaml) ? undefined : '포트를 주입할 수 없어 충돌 시 자동 할당이 불가합니다.',
  });

  items.push({
    key: 'host-injectable',
    label: '호스트 파라미터화 (로컬/외부 전환 가능)',
    ok: hostInjectable(yaml),
    level: 'info',
    detail: hostInjectable(yaml) ? undefined : '호스트를 주입할 수 없어 외부 모드 전환이 불가합니다.',
  });

  for (const doc of ['README.md', 'TASK.md']) {
    items.push({
      key: `doc-${doc.toLowerCase().replace('.md', '')}`,
      label: `${doc} 존재`,
      ok: fs.existsSync(path.join(projectDir, doc)),
      level: 'warn',
      detail: fs.existsSync(path.join(projectDir, doc)) ? undefined : `${doc} 파일이 없습니다.`,
    });
  }

  const required = items.filter((i) => i.level !== 'info');
  return {
    ok: required.every((i) => i.ok),
    passed: items.filter((i) => i.ok).length,
    total: items.length,
    items,
  };
}
