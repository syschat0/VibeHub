import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';
import type { ProjectYaml } from './types.js';

export const YAML_FILE = 'project.yaml';

export function yamlPath(projectDir: string): string {
  return path.join(projectDir, YAML_FILE);
}

export function readYamlRaw(projectDir: string): string | undefined {
  try {
    return fs.readFileSync(yamlPath(projectDir), 'utf8');
  } catch {
    return undefined;
  }
}

/** project.yaml 유효성 검사. 오류 메시지 배열을 반환한다(빈 배열 = 유효). */
export function validateYaml(data: unknown): string[] {
  const errors: string[] = [];
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return ['최상위는 객체(맵)여야 합니다.'];
  }
  const y = data as Record<string, unknown>;
  if (!y.name || typeof y.name !== 'string') errors.push('name(문자열)은 필수입니다.');
  if (y.nameKo !== undefined && typeof y.nameKo !== 'string') errors.push('nameKo는 문자열이어야 합니다.');
  if (y.description !== undefined && typeof y.description !== 'string') errors.push('description은 문자열이어야 합니다.');
  if (y.stack !== undefined && (!Array.isArray(y.stack) || y.stack.some((s) => typeof s !== 'string')))
    errors.push('stack은 문자열 배열이어야 합니다.');
  if (y.commands !== undefined) {
    if (typeof y.commands !== 'object' || y.commands === null) errors.push('commands는 객체여야 합니다.');
    else {
      for (const k of ['dev', 'build', 'test']) {
        const v = (y.commands as Record<string, unknown>)[k];
        if (v !== undefined && typeof v !== 'string') errors.push(`commands.${k}는 문자열이어야 합니다.`);
      }
    }
  }
  if (y.service !== undefined) {
    const s = y.service as Record<string, unknown>;
    if (typeof s !== 'object' || s === null) errors.push('service는 객체여야 합니다.');
    else {
      if (s.port !== undefined && (typeof s.port !== 'number' || !Number.isInteger(s.port) || s.port < 1 || s.port > 65535))
        errors.push('service.port는 1~65535 정수여야 합니다.');
      if (s.url !== undefined && typeof s.url !== 'string') errors.push('service.url은 문자열이어야 합니다.');
    }
  }
  if (y.inject !== undefined) {
    const inj = y.inject as Record<string, unknown>;
    if (typeof inj !== 'object' || inj === null) errors.push('inject는 객체여야 합니다.');
    else {
      for (const k of ['port', 'host']) {
        const spec = inj[k] as Record<string, unknown> | undefined;
        if (spec === undefined) continue;
        if (typeof spec !== 'object' || spec === null) {
          errors.push(`inject.${k}는 객체여야 합니다.`);
          continue;
        }
        if (spec.env !== undefined && typeof spec.env !== 'string') errors.push(`inject.${k}.env는 문자열이어야 합니다.`);
      }
    }
  }
  if (y.defaultMode !== undefined && y.defaultMode !== 'local' && y.defaultMode !== 'external')
    errors.push("defaultMode는 'local' 또는 'external'이어야 합니다.");
  if (y.docs !== undefined && (!Array.isArray(y.docs) || y.docs.some((d) => typeof d !== 'string')))
    errors.push('docs는 문자열 배열이어야 합니다.');
  return errors;
}

export function parseYaml(raw: string): { yaml?: ProjectYaml; error?: string } {
  let data: unknown;
  try {
    data = YAML.parse(raw);
  } catch (e) {
    return { error: `YAML 구문 오류: ${(e as Error).message}` };
  }
  const errors = validateYaml(data);
  if (errors.length) return { error: errors.join(' / ') };
  return { yaml: data as ProjectYaml };
}

export function loadYaml(projectDir: string): { raw?: string; yaml?: ProjectYaml; error?: string } {
  const raw = readYamlRaw(projectDir);
  if (raw === undefined) return { error: 'project.yaml 파일이 없습니다.' };
  return { raw, ...parseYaml(raw) };
}

export function saveYamlRaw(projectDir: string, content: string): { yaml?: ProjectYaml; error?: string } {
  const parsed = parseYaml(content);
  if (parsed.error) return parsed;
  fs.writeFileSync(yamlPath(projectDir), content, 'utf8');
  return parsed;
}

export function writeYamlDraft(projectDir: string, yaml: ProjectYaml) {
  const header = '# VibeHub가 자동 추론으로 생성한 초안입니다. 필요에 맞게 수정하세요.\n';
  fs.writeFileSync(yamlPath(projectDir), header + YAML.stringify(yaml), 'utf8');
}
