import { useEffect, useState } from 'react';
import { get } from '../api';
import Markdown from '../components/Markdown';

export default function Guidelines() {
  const [content, setContent] = useState<string>('');
  const [error, setError] = useState<string | undefined>();

  useEffect(() => {
    get<{ content: string }>('/api/guidelines')
      .then((d) => setContent(d.content))
      .catch((e) => setError((e as Error).message));
  }, []);

  return (
    <div>
      <h1>공통 개발지침</h1>
      <div className="muted" style={{ marginBottom: 16 }}>
        모든 프로젝트에 공통 적용되는 규칙입니다. MVP에서는 읽기 전용이며, 편집과 AGENTS.md 자동 병합·배포는 후속 버전에서 제공됩니다.
      </div>
      {error && <div className="alert">{error}</div>}
      <div className="panel">
        <Markdown content={content} />
      </div>
    </div>
  );
}
