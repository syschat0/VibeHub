import { useCallback, useState } from 'react';

// 테마 CSS를 여기서 로드한다. 새 테마 추가 = CSS 파일 1개 + THEMES 항목 1개.
import './default.css';
import './simpsons.css';
import './newspaper.css';
import './fintech.css';

export interface ThemeMeta {
  id: string;
  label: string;
}

export const THEMES: ThemeMeta[] = [
  { id: 'default', label: '기본 (다크)' },
  { id: 'simpsons', label: '심슨' },
  { id: 'newspaper', label: '뉴스페이퍼' },
  { id: 'fintech', label: '핀테크' },
];

export const DEFAULT_THEME = THEMES[0].id;
const STORAGE_KEY = 'vibehub.theme';

function loadTheme(): string {
  const saved = localStorage.getItem(STORAGE_KEY);
  return saved && THEMES.some((t) => t.id === saved) ? saved : DEFAULT_THEME;
}

function applyTheme(id: string) {
  document.documentElement.dataset.theme = id;
}

/** 렌더 전에 호출해 저장된 테마를 적용한다(깜빡임 방지). */
export function initTheme() {
  applyTheme(loadTheme());
}

export function useTheme() {
  const [theme, setThemeState] = useState(loadTheme);
  const setTheme = useCallback((id: string) => {
    setThemeState(id);
    applyTheme(id);
    localStorage.setItem(STORAGE_KEY, id);
  }, []);
  return { theme, setTheme };
}
