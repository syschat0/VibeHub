import fs from 'node:fs';
import path from 'node:path';
import type { ProjectYaml } from './types.js';

function readJson(file: string): Record<string, unknown> | undefined {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return undefined;
  }
}

function exists(dir: string, name: string): boolean {
  return fs.existsSync(path.join(dir, name));
}

function readText(dir: string, name: string): string {
  try {
    return fs.readFileSync(path.join(dir, name), 'utf8');
  } catch {
    return '';
  }
}

/** 프로젝트 가상환경의 python 경로 (있으면 전역 대신 이걸로 실행) */
function venvPython(dir: string): string | undefined {
  for (const p of [path.join('.venv', 'Scripts', 'python.exe'), path.join('.venv', 'bin', 'python'), path.join('venv', 'Scripts', 'python.exe'), path.join('venv', 'bin', 'python')]) {
    if (exists(dir, p)) return p;
  }
  return undefined;
}

/** FastAPI 진입 모듈 추론: 흔한 배치 순서대로 확인 */
function fastapiModule(dir: string): string {
  if (exists(dir, 'main.py')) return 'main:app';
  if (exists(dir, path.join('app', 'main.py'))) return 'app.main:app';
  if (exists(dir, path.join('src', 'main.py'))) return 'src.main:app';
  if (exists(dir, 'app.py')) return 'app:app';
  return 'main:app';
}

/** 실행 스크립트 문자열에서 포트 번호를 추출한다. */
function portFromScript(script: string): number | undefined {
  const m =
    script.match(/--port[= ](\d{2,5})/) ||
    script.match(/(?:^|\s)-p ?(\d{2,5})/) ||
    script.match(/PORT=(\d{2,5})/) ||
    script.match(/runserver\s+(?:[\d.]+:)?(\d{2,5})/);
  return m ? Number(m[1]) : undefined;
}

/**
 * 프로젝트 폴더의 기존 파일(package.json, pyproject.toml 등)을 분석해
 * 기술 스택과 실행 명령을 추론하고 project.yaml 초안을 만든다.
 *
 * 포트/호스트 주입 방식:
 * - 명령 인자 템플릿: commands.dev 안의 {port}/{host} 자리표시자를 실행 시 치환
 * - 환경변수: inject.port.env / inject.host.env에 선언한 변수명으로 주입
 */
export function inferProject(dir: string): ProjectYaml {
  const name = path.basename(dir);
  const stack: string[] = [];
  const commands: { dev?: string; build?: string; test?: string } = {};
  let description: string | undefined;
  let port: number | undefined;
  let inject: ProjectYaml['inject'];

  const pkg = readJson(path.join(dir, 'package.json'));
  if (pkg) {
    stack.push('node');
    if (exists(dir, 'tsconfig.json')) stack.push('typescript');
    const deps: Record<string, string> = {
      ...(pkg.dependencies as Record<string, string> | undefined),
      ...(pkg.devDependencies as Record<string, string> | undefined),
    };
    const scripts = (pkg.scripts as Record<string, string> | undefined) ?? {};
    if (typeof pkg.description === 'string' && pkg.description) description = pkg.description;

    const hasDevScript = !!scripts['dev'];
    const npmDev = hasDevScript ? 'npm run dev' : scripts['start'] ? 'npm start' : undefined;

    if (deps['next']) {
      stack.push('next');
      port = 3000;
      if (npmDev) commands.dev = `${npmDev} -- -p {port} -H {host}`;
    } else if (deps['nuxt']) {
      stack.push('nuxt');
      port = 3000;
      if (npmDev) commands.dev = npmDev;
      inject = { port: { env: 'PORT' }, host: { env: 'HOST' } };
    } else if (deps['astro']) {
      stack.push('astro');
      port = 4321;
      if (npmDev) commands.dev = `${npmDev} -- --port {port} --host {host}`;
    } else if (deps['@sveltejs/kit']) {
      stack.push('sveltekit');
      port = 5173;
      if (npmDev) commands.dev = `${npmDev} -- --port {port} --host {host}`;
    } else if (deps['vite']) {
      stack.push('vite');
      if (deps['react']) stack.push('react');
      if (deps['vue']) stack.push('vue');
      port = 5173;
      if (npmDev) commands.dev = `${npmDev} -- --port {port} --host {host}`;
    } else if (deps['react-scripts']) {
      stack.push('react');
      port = 3000;
      if (npmDev) commands.dev = npmDev;
      inject = { port: { env: 'PORT' }, host: { env: 'HOST' } };
    } else if (deps['express'] || deps['fastify'] || deps['koa']) {
      stack.push(deps['express'] ? 'express' : deps['fastify'] ? 'fastify' : 'koa');
      port = 3000;
      if (npmDev) commands.dev = npmDev;
      inject = { port: { env: 'PORT' }, host: { env: 'HOST' } };
    } else {
      if (deps['react']) stack.push('react');
      if (deps['electron']) stack.push('electron');
      if (npmDev) commands.dev = npmDev;
    }

    if (scripts['build']) commands.build = 'npm run build';
    if (scripts['test'] && !/no test specified/.test(scripts['test'])) commands.test = 'npm test';

    const scriptPort = portFromScript(scripts['dev'] ?? scripts['start'] ?? '');
    if (scriptPort) port = scriptPort;
  }

  const hasPyproject = exists(dir, 'pyproject.toml');
  const hasRequirements = exists(dir, 'requirements.txt');
  if (hasPyproject || hasRequirements) {
    stack.push('python');
    const pyText = readText(dir, 'pyproject.toml') + readText(dir, 'requirements.txt');
    const py = venvPython(dir);
    if (exists(dir, 'manage.py')) {
      stack.push('django');
      commands.dev ??= `${py ?? 'python'} manage.py runserver {host}:{port}`;
      port ??= 8000;
    } else if (/fastapi|uvicorn/.test(pyText)) {
      stack.push('fastapi');
      commands.dev ??= `${py ? `${py} -m uvicorn` : 'uvicorn'} ${fastapiModule(dir)} --reload --port {port} --host {host}`;
      port ??= 8000;
    } else if (/flask/i.test(pyText)) {
      stack.push('flask');
      commands.dev ??= `${py ? `${py} -m flask` : 'flask'} run --port {port} --host {host}`;
      port ??= 5000;
    }
  }

  if (exists(dir, 'Cargo.toml')) {
    stack.push('rust');
    commands.dev ??= 'cargo run';
    commands.build ??= 'cargo build';
    commands.test ??= 'cargo test';
  }
  if (exists(dir, 'go.mod')) {
    stack.push('go');
    commands.dev ??= 'go run .';
    commands.build ??= 'go build ./...';
    commands.test ??= 'go test ./...';
  }

  if (!description) {
    const readme = readText(dir, 'README.md');
    const para = readme
      .split(/\r?\n/)
      .map((l) => l.trim())
      .find((l) => l && !l.startsWith('#') && !l.startsWith('!') && !l.startsWith('<'));
    if (para) description = para.slice(0, 200);
  }

  return {
    name,
    ...(description ? { description } : {}),
    stack: [...new Set(stack)],
    commands,
    ...(port ? { service: { port, url: `http://127.0.0.1:${port}` } } : {}),
    ...(inject ? { inject } : {}),
    defaultMode: 'local',
    docs: ['README.md', 'TASK.md', 'AGENTS.md'].filter((f) => exists(dir, f)),
  };
}
