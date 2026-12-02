import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './ui/theme.css';
import { loadContent } from './content/load';
import { loadCommentary } from './audio/commentator';
import type { Content } from './engine/types';
import { TvApp } from './views/tv/TvApp';
import { PhoneApp } from './views/play/PhoneApp';
import { HostApp } from './views/host/HostApp';
import { BRAND } from './config/brand';

type Route = { view: 'tv' | 'play' | 'host'; params: URLSearchParams };

function parse(): Route {
  const h = location.hash.replace(/^#\/?/, '');
  const [path, q] = h.split('?');
  const params = new URLSearchParams(q ?? '');
  const view = path === 'play' ? 'play' : path === 'host' ? 'host' : 'tv';
  return { view, params };
}

function EnterRoom() {
  const [code, setCode] = useState('');
  return (
    <div className="phone"><div className="phone-body">
      <div className="logo" style={{ fontSize: 30 }}>{BRAND.title}</div>
      <h2>Введите код комнаты</h2>
      <input className="input digit" style={{ fontSize: 26, textAlign: 'center', letterSpacing: 8 }} maxLength={4} value={code} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} />
      <button type="button" className="btn" disabled={code.length !== 4} onClick={() => { location.hash = `#/play?r=${code}`; }}>ВОЙТИ</button>
    </div></div>
  );
}

function App() {
  const [route, setRoute] = useState(parse);
  const [content, setContent] = useState<Content | null>(null);
  useEffect(() => {
    const on = () => setRoute(parse());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  useEffect(() => {
    document.title = BRAND.title;
    if (route.view === 'tv') {
      loadContent().then(setContent);
      loadCommentary();
    }
  }, [route.view]);
  if (route.view === 'play') {
    const r = (route.params.get('r') ?? '').toUpperCase();
    return r ? <PhoneApp room={r} /> : <EnterRoom />;
  }
  if (route.view === 'host') return <HostApp room={(route.params.get('r') ?? '').toUpperCase()} hostKey={route.params.get('k') ?? ''} />;
  if (!content) return <div style={{ display: 'flex', height: '100%', alignItems: 'center', justifyContent: 'center' }}><div className="logo" style={{ fontSize: 48 }}>{BRAND.title}</div></div>;
  return <TvApp content={content} />;
}

createRoot(document.getElementById('root')!).render(<App />);
