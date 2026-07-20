import { useState } from 'react';
import { get, post } from '../api';
import { usePolling } from '../hooks';
import type { PortRow, Listener } from '../types';
import { Link } from 'react-router-dom';

interface PortsData {
  rows: PortRow[];
  listeners: Listener[];
  conflicts: number[];
  managedPids?: { pid: number; name: string }[];
  lanIp?: string;
}

export default function Ports() {
  const { data, error, refresh } = usePolling(() => get<PortsData>('/api/ports'), 5000);
  const [killing, setKilling] = useState<number>();
  const [killError, setKillError] = useState<string>();
  const rows = data?.rows ?? [];
  const conflicts = new Set(data?.conflicts ?? []);
  const managed = new Map((data?.managedPids ?? []).map((m) => [m.pid, m.name]));

  const killPid = async (l: Listener) => {
    const label = l.processName ?? `PID ${l.pid}`;
    const owner = managed.get(l.pid);
    const warning = owner
      ? `'${owner}' 프로젝트를 중지합니다.`
      : 'VibeHub가 실행한 프로세스가 아닙니다. 저장하지 않은 작업이 있으면 유실될 수 있습니다.';
    if (!confirm(`${label} (PID ${l.pid}, 포트 ${l.port})를 강제 종료할까요?\n${warning}`)) return;
    setKilling(l.pid);
    setKillError(undefined);
    try {
      await post(`/api/system/pids/${l.pid}/kill`);
      refresh();
    } catch (e) {
      setKillError((e as Error).message);
    } finally {
      setKilling(undefined);
    }
  };

  return (
    <div>
      <div className="row" style={{ marginBottom: 16 }}>
        <h1 className="grow" style={{ margin: 0 }}>포트 현황</h1>
        {data?.lanIp && <span className="muted">LAN IP: {data.lanIp}</span>}
        <button onClick={refresh}>⟳ 새로고침</button>
      </div>

      {error && <div className="alert">서버에 연결할 수 없습니다: {error}</div>}

      {conflicts.size > 0 && (
        <div className="alert warn">선언 포트 충돌: {[...conflicts].join(', ')} — 여러 프로젝트가 같은 포트를 선언했습니다.</div>
      )}

      <div className="panel">
        <table className="grid">
          <thead>
            <tr>
              <th>프로젝트</th>
              <th>선언 포트</th>
              <th>점유 포트</th>
              <th>상태</th>
              <th>주입 가능</th>
              <th>접속 주소</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr
                key={r.id}
                className={
                  r.mode === 'external' ? 'external-row' : r.declaredPort !== undefined && conflicts.has(r.declaredPort) ? 'conflict' : ''
                }
              >
                <td><Link to={`/projects/${r.id}`}>{r.name}</Link></td>
                <td className="mono">{r.declaredPort ?? '-'}</td>
                <td className="mono">{r.running ? r.runningPort ?? '-' : r.occupant ? `${r.occupant.port} (외부)` : '-'}</td>
                <td>
                  {r.running ? (
                    r.mode === 'external' ? <span className="badge warn">🌍 외부 공개 중</span> : <span className="badge ok">실행 중 (로컬)</span>
                  ) : r.occupant ? (
                    <span className="badge err" title={`PID ${r.occupant.pid}`}>
                      외부 프로세스 점유: {r.occupant.processName ?? `PID ${r.occupant.pid}`}
                    </span>
                  ) : (
                    <span className="muted">중지</span>
                  )}
                </td>
                <td>
                  {r.portInjectable ? <span className="chip accent">포트</span> : <span className="chip">포트 고정</span>}{' '}
                  {r.hostInjectable ? <span className="chip accent">호스트</span> : <span className="chip">호스트 고정</span>}
                </td>
                <td>
                  {r.urls.map((u) => (
                    <div key={u}><a href={u} target="_blank" rel="noreferrer" className="mono">{u}</a></div>
                  ))}
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr><td colSpan={6} className="muted">등록된 프로젝트가 없습니다.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      <h2>시스템 LISTENING 포트 (TCP)</h2>
      {killError && <div className="alert">{killError}</div>}
      <div className="panel" style={{ maxHeight: 320, overflowY: 'auto' }}>
        <table className="grid">
          <thead>
            <tr><th>포트</th><th>바인딩 주소</th><th>프로세스</th><th>PID</th><th>작업</th></tr>
          </thead>
          <tbody>
            {(data?.listeners ?? [])
              .slice()
              .sort((a, b) => a.port - b.port)
              .map((l, i) => (
                <tr key={`${l.port}-${l.pid}-${i}`}>
                  <td className="mono">{l.port}</td>
                  <td className="mono">{l.address}</td>
                  <td>
                    {l.processName ?? '-'}
                    {managed.has(l.pid) && <span className="chip accent" style={{ marginLeft: 6 }}>VibeHub: {managed.get(l.pid)}</span>}
                  </td>
                  <td className="mono">{l.pid}</td>
                  <td>
                    <button className="danger" disabled={killing === l.pid} onClick={() => killPid(l)}>
                      {killing === l.pid ? '종료 중…' : '⛔ 종료'}
                    </button>
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
