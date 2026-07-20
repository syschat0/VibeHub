import { useState } from 'react';
import { post, ApiRequestError } from '../api';
import type { ProjectInfo, RunStatus, RunMode, Listener } from '../types';

interface Props {
  project: ProjectInfo;
  onClose: () => void;
  onStarted: (run: RunStatus) => void;
}

export default function StartDialog({ project, onClose, onStarted }: Props) {
  const declaredPort = project.yaml?.service?.port;
  const lastRun = project.lastRun;
  const initialMode: RunMode =
    lastRun?.mode === 'external' && !project.hostInjectable ? 'local' : lastRun?.mode ?? project.yaml?.defaultMode ?? 'local';
  const initialPort = project.portInjectable ? lastRun?.port ?? declaredPort : declaredPort;
  const [mode, setMode] = useState<RunMode>(initialMode);
  const [port, setPort] = useState<string>(initialPort !== undefined ? String(initialPort) : '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const [occupant, setOccupant] = useState<Listener | undefined>();
  const [suggestedPort, setSuggestedPort] = useState<number | undefined>();

  const start = async (overridePort?: number) => {
    setBusy(true);
    setError(undefined);
    setOccupant(undefined);
    setSuggestedPort(undefined);
    try {
      const body: { mode: RunMode; port?: number } = { mode };
      const p = overridePort ?? (port.trim() ? Number(port) : undefined);
      if (p !== undefined && p !== declaredPort) body.port = p;
      if (overridePort !== undefined) body.port = overridePort;
      const res = await post<{ run: RunStatus }>(`/api/projects/${project.id}/start`, body);
      onStarted(res.run);
      onClose();
    } catch (e) {
      if (e instanceof ApiRequestError) {
        setError(e.message);
        setOccupant(e.data.occupant);
        setSuggestedPort(e.data.suggestedPort);
      } else {
        setError((e as Error).message);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h3>{project.name} 실행</h3>

        {error && (
          <div className="alert">
            {error}
            {occupant && (
              <div className="muted" style={{ marginTop: 6 }}>
                점유 프로세스: {occupant.processName ?? '알 수 없음'} (PID {occupant.pid}, {occupant.address}:{occupant.port})
              </div>
            )}
            {suggestedPort !== undefined && (
              <div style={{ marginTop: 8 }}>
                <button className="small primary" disabled={busy} onClick={() => start(suggestedPort)}>
                  빈 포트 {suggestedPort}(으)로 실행
                </button>
              </div>
            )}
          </div>
        )}

        <div className="field">
          <label>실행 모드</label>
          <div className="row">
            <label className="row" style={{ gap: 4 }}>
              <input type="radio" checked={mode === 'local'} onChange={() => setMode('local')} />
              로컬 (127.0.0.1, 이 PC에서만)
            </label>
            <label className="row" style={{ gap: 4, opacity: project.hostInjectable ? 1 : 0.5 }}>
              <input
                type="radio"
                checked={mode === 'external'}
                disabled={!project.hostInjectable}
                onChange={() => setMode('external')}
              />
              외부 (0.0.0.0, 네트워크 공개)
            </label>
          </div>
          {!project.hostInjectable && (
            <div className="muted" style={{ marginTop: 4 }}>
              호스트를 주입할 수 없는 프로젝트라 외부 모드를 사용할 수 없습니다.
            </div>
          )}
        </div>

        <div className="field">
          <label>포트 {project.portInjectable ? '(주입 가능)' : '(고정 — 변경 불가)'}</label>
          <input
            type="number"
            value={port}
            disabled={!project.portInjectable}
            onChange={(e) => setPort(e.target.value)}
            placeholder="선언된 포트 없음"
            style={{ width: 140 }}
          />
        </div>

        <div className="row" style={{ justifyContent: 'flex-end', marginTop: 16 }}>
          <button onClick={onClose} disabled={busy}>취소</button>
          <button className="primary" onClick={() => start()} disabled={busy}>
            {busy ? '실행 중…' : '▶ 실행'}
          </button>
        </div>
      </div>
    </div>
  );
}
