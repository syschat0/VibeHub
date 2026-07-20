import { useState } from 'react';
import { post } from '../api';
import type { ProjectInfo } from '../types';
import StartDialog from './StartDialog';

interface Props {
  project: ProjectInfo;
  onChanged: () => void;
  compact?: boolean;
}

/** 실행/중지 + 폴더/에디터/터미널/브라우저 열기 버튼 묶음 */
export default function ProjectActions({ project, onChanged, compact }: Props) {
  const [showStart, setShowStart] = useState(false);
  const [busy, setBusy] = useState(false);

  const stop = async () => {
    setBusy(true);
    try {
      await post(`/api/projects/${project.id}/stop`);
      onChanged();
    } catch (e) {
      alert((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const open = async (target: string) => {
    try {
      await post(`/api/projects/${project.id}/open`, { target });
    } catch (e) {
      alert((e as Error).message);
    }
  };

  const size = compact ? 'small' : '';
  const disabled = !project.exists;

  return (
    <div className="row" style={{ flexWrap: 'nowrap' }}>
      {project.run ? (
        <button className={`${size} danger`} onClick={stop} disabled={busy}>
          ■ 중지
        </button>
      ) : (
        <button className={`${size} primary`} onClick={() => setShowStart(true)} disabled={disabled || !project.yaml?.commands?.dev}>
          ▶ 실행
        </button>
      )}
      <button className={size} onClick={() => open('folder')} disabled={disabled} title="폴더 열기">📁</button>
      <button className={size} onClick={() => open('editor')} disabled={disabled} title="에디터 열기">📝</button>
      <button className={size} onClick={() => open('terminal')} disabled={disabled} title="터미널 열기">⌨</button>
      <button
        className={size}
        onClick={() => open('browser')}
        disabled={disabled || (!project.run && !project.lastRun?.url && !project.yaml?.service?.port && !project.yaml?.service?.url)}
        title="브라우저 열기"
      >
        🌐
      </button>
      {showStart && <StartDialog project={project} onClose={() => setShowStart(false)} onStarted={onChanged} />}
    </div>
  );
}
