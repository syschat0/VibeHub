import { Routes, Route, NavLink } from 'react-router-dom';
import Dashboard from './pages/Dashboard';
import ProjectDetail from './pages/ProjectDetail';
import Ports from './pages/Ports';
import Guidelines from './pages/Guidelines';
import { THEMES, useTheme } from './themes';

export default function App() {
  const { theme, setTheme } = useTheme();
  return (
    <div className="layout">
      <nav className="sidebar">
        <div className="logo">
          Vibe<span>Hub</span>
        </div>
        <NavLink to="/" end className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
          대시보드
        </NavLink>
        <NavLink to="/ports" className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
          포트 현황
        </NavLink>
        <NavLink to="/guidelines" className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
          공통 지침
        </NavLink>
        <div className="theme-picker">
          <label htmlFor="theme-select">테마</label>
          <select id="theme-select" value={theme} onChange={(e) => setTheme(e.target.value)}>
            {THEMES.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </select>
        </div>
      </nav>
      <main className="content">
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/projects/:id" element={<ProjectDetail />} />
          <Route path="/ports" element={<Ports />} />
          <Route path="/guidelines" element={<Guidelines />} />
        </Routes>
      </main>
    </div>
  );
}
