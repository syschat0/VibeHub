import { useEffect, useRef, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { get, put, post, getToken } from '../api';
import { usePolling } from '../hooks';
import type { ProjectInfo, RunMeta } from '../types';
import ProjectActions from '../components/ProjectActions';
import Markdown from '../components/Markdown';
import { formatDateTime, timeAgo } from '../util';

type Tab = 'overview' | 'logs' | 'docs' | 'yaml' | 'agents' | 'task';

const TABS: { key: Tab; label: string }[] = [
  { key: 'overview', label: '개요' },
  { key: 'logs', label: '로그' },
  { key: 'docs', label: '문서' },
  { key: 'yaml', label: 'project.yaml' },
  { key: 'agents', label: 'AI 규칙' },
  { key: 'task', label: '현재 작업' },
];

export default function ProjectDetail() {
  const { id } = useParams<{ id: string }>();
  const [tab, setTab] = useState<Tab>('overview');
  const { data, error, refresh } = usePolling(
    () => get<{ project: ProjectInfo; yamlRaw?: string }>(`/api/projects/${id}`),
    4000,
    [id],
  );
  const p = data?.project;

  if (error) return <div className="alert">불러오기 실패: {error}</div>;
  if (!p) return <div className="muted">불러오는 중…</div>;

  return (
    <div>
      <div className="row" style={{ marginBottom: 4 }}>
        <Link to="/" className="muted">← 대시보드</Link>
      </div>
      <div className="row" style={{ marginBottom: 16 }}>
        <h1 className="grow" style={{ margin: 0 }}>
          {p.name}
          {p.nameKo && <span className="name-ko" style={{ marginLeft: 8 }}>{p.nameKo}</span>}{' '}
          {p.run && (
            <span className={`badge ${p.run.mode === 'external' ? 'warn' : 'ok'}`} style={{ verticalAlign: 'middle' }}>
              {p.run.mode === 'external' ? '🌍 외부 공개 중' : '실행 중'}
              {p.run.port !== undefined && ` : ${p.run.port}`}
            </span>
          )}
          {!p.exists && <span className="badge err" style={{ verticalAlign: 'middle' }}>연결 끊김</span>}
        </h1>
        <ProjectActions project={p} onChanged={refresh} />
      </div>
      <div className="path mono muted" style={{ marginBottom: 16 }}>{p.path}</div>

      {!p.exists && (
        <div className="alert">
          프로젝트 경로가 존재하지 않습니다. 폴더가 이동·삭제되었다면 등록을 해제하고 새 경로로 다시 등록하세요.
        </div>
      )}

      <div className="tabs">
        {TABS.map((t) => (
          <button key={t.key} className={tab === t.key ? 'active' : ''} onClick={() => setTab(t.key)}>
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'overview' && <Overview p={p} />}
      {tab === 'logs' && <LogsTab p={p} />}
      {tab === 'docs' && <DocTab projectId={p.id} file="README.md" docs={p.docs} />}
      {tab === 'yaml' && <YamlTab projectId={p.id} initial={data?.yamlRaw ?? ''} yamlError={p.yamlError} onSaved={refresh} />}
      {tab === 'agents' && <DocTab projectId={p.id} file="AGENTS.md" readOnlyNote="AI 코드 어시스턴트 작업 규칙 (읽기 전용)" />}
      {tab === 'task' && <DocTab projectId={p.id} file="TASK.md" readOnlyNote="현재 작업 / 남은 문제 / 다음 작업 (읽기 전용)" />}
    </div>
  );
}

function Overview({ p }: { p: ProjectInfo }) {
  const y = p.yaml;
  return (
    <div>
      {p.yamlError && <div className="alert">project.yaml 오류: {p.yamlError}</div>}
      {y?.description && <div className="panel">{y.description}</div>}

      <div className="panel">
        <dl className="kv">
          <dt>기술 스택</dt>
          <dd>{(y?.stack ?? []).map((s) => <span className="chip" key={s} style={{ marginRight: 4 }}>{s}</span>)}</dd>
          <dt>dev 명령</dt>
          <dd className="mono">{y?.commands?.dev ?? '-'}</dd>
          <dt>build 명령</dt>
          <dd className="mono">{y?.commands?.build ?? '-'}</dd>
          <dt>test 명령</dt>
          <dd className="mono">{y?.commands?.test ?? '-'}</dd>
          <dt>선언 포트</dt>
          <dd className="mono">{y?.service?.port ?? '-'}</dd>
          <dt>포트 주입</dt>
          <dd>{p.portInjectable ? (y?.inject?.port?.env ? `환경변수 ${y.inject.port.env}` : '명령 인자 {port}') : '불가 (고정 포트)'}</dd>
          <dt>호스트 주입</dt>
          <dd>{p.hostInjectable ? (y?.inject?.host?.env ? `환경변수 ${y.inject.host.env}` : '명령 인자 {host}') : '불가 (로컬 전용)'}</dd>
          <dt>기본 실행 모드</dt>
          <dd>{y?.defaultMode === 'external' ? '외부' : '로컬'}</dd>
          <dt>Git</dt>
          <dd>
            {p.git?.isRepo
              ? `${p.git.branch ?? '?'} 브랜치 · 변경 파일 ${p.git.changedFiles ?? 0}개${p.git.lastCommitMessage ? ` · 최근 커밋: ${p.git.lastCommitMessage}` : ''}`
              : 'Git 저장소 아님'}
          </dd>
          <dt>최근 작업</dt>
          <dd>{timeAgo(p.lastModifiedAt)}</dd>
          <dt>등록일</dt>
          <dd>{formatDateTime(p.registeredAt)}</dd>
        </dl>
      </div>

      {p.run && (
        <div className="panel">
          <h2 style={{ marginTop: 0 }}>실행 정보</h2>
          <dl className="kv">
            <dt>명령</dt>
            <dd className="mono">{p.run.command}</dd>
            <dt>PID</dt>
            <dd className="mono">{p.run.pid}</dd>
            <dt>모드</dt>
            <dd>{p.run.mode === 'external' ? '외부 (0.0.0.0)' : '로컬 (127.0.0.1)'}</dd>
            <dt>시작</dt>
            <dd>{formatDateTime(p.run.startedAt)}</dd>
            <dt>접속 주소</dt>
            <dd>
              {p.run.urls.map((u) => (
                <div key={u}><a href={u} target="_blank" rel="noreferrer" className="mono">{u}</a></div>
              ))}
            </dd>
          </dl>
        </div>
      )}

      {p.compliance && (
        <div className="panel">
          <h2 style={{ marginTop: 0 }}>
            호환 규격 검사{' '}
            <span className={`badge ${p.compliance.ok ? 'ok' : 'warn'}`}>{p.compliance.passed}/{p.compliance.total}</span>
          </h2>
          <ul className="check-list">
            {p.compliance.items.map((item) => (
              <li key={item.key}>
                <span className={`mark ${item.ok ? 'ok' : `fail-${item.level}`}`}>{item.ok ? '✓' : item.level === 'info' ? 'ℹ' : '✗'}</span>
                <span>
                  {item.label}
                  {!item.ok && item.detail && <span className="muted"> — {item.detail}</span>}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function LogsTab({ p }: { p: ProjectInfo }) {
  const { data, refresh } = usePolling(() => get<{ runs: RunMeta[] }>(`/api/projects/${p.id}/runs`), 6000, [p.id]);
  const [selected, setSelected] = useState<string | 'live'>('live');
  const [staticLog, setStaticLog] = useState('');
  const runs = data?.runs ?? [];
  const isRunning = !!p.run;

  // 실행 중이 아니면 '실시간' 대신 가장 최근 실행 로그를 보여준다 (즉시 실패한 실행도 바로 보이게)
  const effective = selected === 'live' && !isRunning && runs.length ? runs[0].file : selected;

  useEffect(() => {
    if (effective !== 'live') {
      get<{ content: string }>(`/api/projects/${p.id}/runs/${effective}`)
        .then((d) => setStaticLog(d.content))
        .catch((e) => setStaticLog(`로그를 불러오지 못했습니다: ${(e as Error).message}`));
    }
  }, [effective, p.id]);

  useEffect(() => {
    // 실행이 새로 시작되면 라이브 탭으로 전환
    if (isRunning) setSelected('live');
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isRunning]);

  const selectedMeta = effective === 'live' ? undefined : runs.find((r) => r.file === effective);

  return (
    <div>
      <div className="row" style={{ marginBottom: 12 }}>
        <select value={effective} onChange={(e) => setSelected(e.target.value)}>
          {(isRunning || runs.length === 0) && (
            <option value="live">{isRunning ? '● 실시간 (실행 중)' : '실시간 (중지됨)'}</option>
          )}
          {runs.map((r) => (
            <option key={r.file} value={r.file}>
              {formatDateTime(r.startedAt)} —{' '}
              {r.stopped ? '중지됨' : r.exitCode === undefined || r.exitCode === null ? (r.endedAt ? '종료' : '실행') : `exit ${r.exitCode}`}
              {r.port !== undefined ? ` · 포트 ${r.port}` : ''}
            </option>
          ))}
        </select>
        <span className="muted">최근 {runs.length}회 실행 기록</span>
      </div>
      {effective === 'live' && isRunning && (
        <RunInfo command={p.run!.command} mode={p.run!.mode} port={p.run!.port} startedAt={p.run!.startedAt} live />
      )}
      {selectedMeta && (
        <RunInfo
          command={selectedMeta.command}
          mode={selectedMeta.mode}
          port={selectedMeta.port}
          startedAt={selectedMeta.startedAt}
          endedAt={selectedMeta.endedAt}
          exitCode={selectedMeta.exitCode}
          stopped={selectedMeta.stopped}
        />
      )}
      {effective === 'live' ? (
        isRunning ? (
          <LiveLog projectId={p.id} runKey={p.run!.startedAt} />
        ) : (
          <div className="log-view muted">아직 실행 기록이 없습니다. 프로젝트를 실행하면 로그가 여기에 표시됩니다.</div>
        )
      ) : (
        <StaticLog content={staticLog} />
      )}
    </div>
  );
}

function RunInfo({ command, mode, port, startedAt, endedAt, exitCode, stopped, live }: {
  command: string;
  mode: string;
  port?: number;
  startedAt: string;
  endedAt?: string;
  exitCode?: number | null;
  stopped?: boolean;
  live?: boolean;
}) {
  // 사용자가 중지한 실행은 taskkill 때문에 0이 아닌 코드로 끝나므로 실패로 표시하지 않는다.
  const failed = !stopped && exitCode !== undefined && exitCode !== null && exitCode !== 0;
  return (
    <div className="panel" style={{ padding: '8px 12px', marginBottom: 12 }}>
      <div className="mono" style={{ marginBottom: 4, wordBreak: 'break-all' }}>$ {command}</div>
      <div className="muted">
        {mode === 'external' ? '외부' : '로컬'} 모드
        {port !== undefined && ` · 포트 ${port}`}
        {` · 시작 ${formatDateTime(startedAt)}`}
        {endedAt && ` · 종료 ${formatDateTime(endedAt)}`}
        {live && ' · 실행 중'}
        {exitCode !== undefined && exitCode !== null && (
          <>
            {' · '}
            <span className={`badge ${failed ? 'err' : 'ok'}`}>{stopped ? '중지됨' : `exit ${exitCode}`}</span>
          </>
        )}
      </div>
    </div>
  );
}

function StaticLog({ content }: { content: string }) {
  return <div className="log-view">{content || '(비어 있음)'}</div>;
}

function LiveLog({ projectId, runKey }: { projectId: string; runKey: string }) {
  const [lines, setLines] = useState<string[]>([]);
  const viewRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setLines([]);
    let es: EventSource | undefined;
    let closed = false;
    getToken().then((t) => {
      if (closed) return;
      es = new EventSource(`/api/projects/${projectId}/logs/stream?token=${encodeURIComponent(t)}`);
      es.addEventListener('line', (e) => {
        const line = JSON.parse((e as MessageEvent).data) as string;
        setLines((prev) => (prev.length >= 2000 ? [...prev.slice(-1500), line] : [...prev, line]));
      });
      es.addEventListener('exit', () => es?.close());
      es.onerror = () => {
        // 프로세스 종료 후 스트림이 닫히면 재연결하지 않는다.
        es?.close();
      };
    });
    return () => {
      closed = true;
      es?.close();
    };
  }, [projectId, runKey]);

  useEffect(() => {
    const el = viewRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [lines]);

  return (
    <div className="log-view" ref={viewRef}>
      {lines.length ? lines.join('\n') : '(출력 대기 중…)'}
    </div>
  );
}

function YamlTab({ projectId, initial, yamlError, onSaved }: { projectId: string; initial: string; yamlError?: string; onSaved: () => void }) {
  const [content, setContent] = useState(initial);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const [savedAt, setSavedAt] = useState<string | undefined>();

  useEffect(() => {
    // 외부(에디터)에서 수정된 내용 반영 — 편집 중이 아닐 때만 (진실의 원천: 파일)
    if (!dirty) setContent(initial);
  }, [initial, dirty]);

  const save = async () => {
    setSaving(true);
    setError(undefined);
    try {
      await put(`/api/projects/${projectId}/yaml`, { content });
      setDirty(false);
      setSavedAt(new Date().toLocaleTimeString('ko-KR'));
      onSaved();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const regenerate = async () => {
    if (!confirm('프로젝트 파일을 다시 분석해 project.yaml을 새로 생성합니다. 현재 내용은 덮어써집니다. 계속할까요?')) return;
    setRegenerating(true);
    setError(undefined);
    try {
      const d = await post<{ yamlRaw?: string }>(`/api/projects/${projectId}/yaml/regenerate`);
      setContent(d.yamlRaw ?? '');
      setDirty(false);
      setSavedAt(new Date().toLocaleTimeString('ko-KR'));
      onSaved();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setRegenerating(false);
    }
  };

  return (
    <div>
      {yamlError && !dirty && <div className="alert">현재 파일 오류: {yamlError}</div>}
      {error && <div className="alert">저장 실패: {error}</div>}
      <textarea
        className="code"
        style={{ width: '100%', height: 420 }}
        value={content}
        onChange={(e) => {
          setContent(e.target.value);
          setDirty(true);
        }}
        spellCheck={false}
      />
      <div className="row" style={{ marginTop: 10 }}>
        <button className="primary" onClick={save} disabled={saving || !dirty}>
          {saving ? '저장 중…' : '저장'}
        </button>
        <button onClick={regenerate} disabled={saving || regenerating}>
          {regenerating ? '재생성 중…' : '자동 추론으로 재생성'}
        </button>
        {dirty && <span className="muted">저장되지 않은 변경이 있습니다.</span>}
        {!dirty && savedAt && <span className="muted">저장됨 ({savedAt})</span>}
        <span className="grow" />
        <span className="muted">파일이 진실의 원천입니다. 에디터에서 수정해도 자동 반영됩니다.</span>
      </div>
    </div>
  );
}

function DocTab({ projectId, file, docs, readOnlyNote }: { projectId: string; file: string; docs?: { file: string; exists: boolean }[]; readOnlyNote?: string }) {
  const selectable = (docs ?? []).filter((d) => d.exists && d.file.endsWith('.md'));
  const [selected, setSelected] = useState(file);
  const [content, setContent] = useState<string | undefined>();
  const [error, setError] = useState<string | undefined>();

  useEffect(() => {
    setContent(undefined);
    setError(undefined);
    get<{ content: string }>(`/api/projects/${projectId}/file?name=${encodeURIComponent(selected)}`)
      .then((d) => setContent(d.content))
      .catch((e) => setError((e as Error).message));
  }, [projectId, selected]);

  return (
    <div>
      {readOnlyNote && <div className="muted" style={{ marginBottom: 10 }}>{readOnlyNote}</div>}
      {selectable.length > 1 && (
        <div className="row" style={{ marginBottom: 12 }}>
          {selectable.map((d) => (
            <button key={d.file} className={`small ${selected === d.file ? 'primary' : ''}`} onClick={() => setSelected(d.file)}>
              {d.file}
            </button>
          ))}
        </div>
      )}
      {error && <div className="alert warn">{selected} — {error}</div>}
      {content !== undefined && (
        <div className="panel">
          <Markdown content={content} />
        </div>
      )}
      {content === undefined && !error && <div className="muted">불러오는 중…</div>}
    </div>
  );
}
