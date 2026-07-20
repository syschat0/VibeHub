import { useState } from 'react';
import { Link } from 'react-router-dom';
import { get, post, del } from '../api';
import { usePolling } from '../hooks';
import type { ProjectInfo, SystemInfo } from '../types';
import ProjectActions from '../components/ProjectActions';
import { timeAgo } from '../util';

function StatusDot({ p }: { p: ProjectInfo }) {
  if (!p.exists) return <span className="dot disconnected" title="연결 끊김 (경로 없음)" />;
  if (p.run) return <span className={`dot ${p.run.mode === 'external' ? 'external' : 'running'}`} title={p.run.mode === 'external' ? '외부 공개 중' : '실행 중'} />;
  return <span className="dot stopped" title="중지됨" />;
}

function ComplianceBadge({ p }: { p: ProjectInfo }) {
  if (!p.compliance) return null;
  const c = p.compliance;
  const cls = c.ok ? 'ok' : c.items.some((i) => !i.ok && i.level === 'error') ? 'err' : 'warn';
  return (
    <span className={`badge ${cls}`} title="호환 규격 검사">
      규격 {c.passed}/{c.total}
    </span>
  );
}

export default function Dashboard() {
  const { data, error, refresh } = usePolling(() => get<{ projects: ProjectInfo[] }>('/api/projects'), 4000);
  const system = usePolling(() => get<SystemInfo>('/api/system'), 10000);
  const [newPath, setNewPath] = useState('');
  const [adding, setAdding] = useState(false);
  const [picking, setPicking] = useState(false);
  const [addError, setAddError] = useState<string | undefined>();

  const browseFolder = async () => {
    setPicking(true);
    setAddError(undefined);
    try {
      const { path } = await post<{ path: string | null }>('/api/system/pick-folder');
      if (path) setNewPath(path);
    } catch (e) {
      setAddError((e as Error).message);
    } finally {
      setPicking(false);
    }
  };

  const addProject = async () => {
    if (!newPath.trim()) return;
    setAdding(true);
    setAddError(undefined);
    try {
      await post('/api/projects', { path: newPath.trim() });
      setNewPath('');
      refresh();
    } catch (e) {
      setAddError((e as Error).message);
    } finally {
      setAdding(false);
    }
  };

  const removeProject = async (p: ProjectInfo) => {
    if (!confirm(`'${p.name}' 등록을 해제할까요? (폴더와 파일은 삭제되지 않습니다)`)) return;
    try {
      await del(`/api/projects/${p.id}`);
      refresh();
    } catch (e) {
      alert((e as Error).message);
    }
  };

  const killOrphan = async (pid: number) => {
    try {
      await post(`/api/system/orphans/${pid}/kill`);
      system.refresh();
    } catch (e) {
      alert((e as Error).message);
    }
  };

  const dismissOrphan = async (pid: number) => {
    await post(`/api/system/orphans/${pid}/dismiss`).catch(() => undefined);
    system.refresh();
  };

  const orphans = system.data?.orphans ?? [];
  const projects = data?.projects ?? [];

  return (
    <div>
      <div className="row" style={{ marginBottom: 16 }}>
        <h1 className="grow" style={{ margin: 0 }}>대시보드</h1>
        <button onClick={() => { refresh(); system.refresh(); }}>⟳ 새로고침</button>
      </div>

      {error && <div className="alert">서버에 연결할 수 없습니다: {error}</div>}

      {orphans.length > 0 && (
        <div className="alert warn">
          이전 세션이 남긴 프로세스가 감지되었습니다.
          {orphans.map((o) => (
            <div key={o.pid} className="row" style={{ marginTop: 6 }}>
              <span className="mono">
                {o.projectId} — PID {o.pid}
                {o.port !== undefined ? `, 포트 ${o.port}` : ''} ({o.command})
              </span>
              <button className="small" onClick={() => killOrphan(o.pid)}>종료</button>
              <button className="small" onClick={() => dismissOrphan(o.pid)}>무시</button>
            </div>
          ))}
        </div>
      )}

      <div className="panel">
        <div className="row">
          <input
            type="text"
            className="grow mono"
            placeholder="프로젝트 폴더 경로 — 직접 입력하거나 오른쪽 [폴더 선택]으로 선택"
            value={newPath}
            onChange={(e) => setNewPath(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && addProject()}
          />
          <button onClick={browseFolder} disabled={picking} title="폴더 선택 대화상자 열기">
            {picking ? '선택 중…' : '📂 폴더 선택'}
          </button>
          <button className="primary" onClick={addProject} disabled={adding || !newPath.trim()}>
            {adding ? '분석 중…' : '+ 프로젝트 등록'}
          </button>
        </div>
        {addError && <div className="alert" style={{ marginTop: 10, marginBottom: 0 }}>{addError}</div>}
        <div className="muted" style={{ marginTop: 8 }}>
          등록 시 package.json 등을 분석해 project.yaml 초안을 자동 생성합니다. (기존 project.yaml이 있으면 그대로 사용)
        </div>
      </div>

      {projects.length === 0 && !error && (
        <div className="panel muted">등록된 프로젝트가 없습니다. 위에서 프로젝트 폴더 경로를 입력해 등록하세요.</div>
      )}

      {projects.map((p) => (
        <div className="project-card" key={p.id}>
          <StatusDot p={p} />
          <div className="info">
            <div className="row">
              <Link to={`/projects/${p.id}`} className="name">
                {p.name}
                {p.nameKo && <span className="name-ko"> {p.nameKo}</span>}
              </Link>
              {p.run && (
                <span className="muted">
                  {p.run.mode === 'external' ? '🌍 외부 공개 중' : '실행 중'}
                  {p.run.port !== undefined && ` : ${p.run.port}`}
                </span>
              )}
              {!p.exists && <span className="badge err">연결 끊김</span>}
            </div>
            <div className="path">{p.path}</div>
            <div className="row" style={{ marginTop: 6 }}>
              {(p.yaml?.stack ?? []).map((s) => <span className="chip" key={s}>{s}</span>)}
              {p.git?.isRepo && (
                <span className="chip">
                  {p.git.branch ?? 'git'}
                  {p.git.changedFiles ? ` · 변경 ${p.git.changedFiles}` : ' · clean'}
                </span>
              )}
              <ComplianceBadge p={p} />
              <span className="muted">최근 작업 {timeAgo(p.lastModifiedAt)}</span>
            </div>
          </div>
          <ProjectActions project={p} onChanged={refresh} compact />
          <button className="small danger" title="등록 해제" onClick={() => removeProject(p)}>✕</button>
        </div>
      ))}
    </div>
  );
}
