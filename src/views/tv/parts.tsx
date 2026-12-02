import type { ReactNode } from 'react';
import { BoltIcon, NoteIcon, StarIcon, ThemeIcon } from '../../ui/Icons';
import { MODIFIER_NAMES, modifierEffect } from '../../engine/scoring';
import type { Config } from '../../config/defaults';
import type { ModifierKind } from '../../engine/types';
import { THEME_NAMES } from '../../engine/deck';

export const KIND_COLORS = { song: '#9B5CFF', event: '#23E5DB', video: '#FF3EA5', special: '#FFD23F' } as const;

export function CardFrame({ kind, title, right, children, width = 760, theme, slim = false }: { kind: keyof typeof KIND_COLORS; title?: string; right?: ReactNode; children: ReactNode; width?: number | string; theme?: string; slim?: boolean }) {
  const c = KIND_COLORS[kind];
  const icon = kind === 'song' ? <NoteIcon size={26} color={kind === 'song' ? '#fff' : '#0A0A26'} /> : kind === 'special' ? <StarIcon size={26} color="#0A0A26" /> : <ThemeIcon theme={theme} size={26} color="#0A0A26" />;
  const label = title ?? (kind === 'song' ? 'ПЕСНЯ' : kind === 'event' ? `СОБЫТИЕ · ${(THEME_NAMES as any)[theme ?? 'pop']?.toUpperCase() ?? ''}` : kind === 'video' ? 'ВИДЕО' : 'ОСОБАЯ КАРТОЧКА');
  return (
    <div style={{ width, background: '#16164A', borderRadius: 22, border: `3px solid ${c}`, boxShadow: `0 0 50px ${c}88`, overflow: 'hidden', animation: 'pop .45s ease-out' }}>
      <div style={{ background: c, color: kind === 'song' ? '#fff' : '#0A0A26', padding: slim ? '6px 18px' : '12px 22px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div className="head" style={{ display: 'flex', alignItems: 'center', gap: 12, fontSize: 24 }}>{icon}{label}</div>
        <div className="digit" style={{ fontSize: 20 }}>{right ?? '????'}</div>
      </div>
      <div style={{ padding: slim ? '10px 18px 12px' : '22px 26px 24px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: slim ? 6 : 16 }}>{children}</div>
    </div>
  );
}

export function ModifierBadge({ m, cfg, final, small = false }: { m: ModifierKind | null; cfg: Config; final: boolean; small?: boolean }) {
  if (!m || m === 'skip') return null;
  const stake = cfg.score.placement * modifierEffect(cfg, m).stake * (final ? cfg.final.roundMultiplier : 1);
  return (
    <div className="badge-mod" style={small ? { fontSize: 18, padding: '7px 14px' } : undefined}>
      <BoltIcon size={small ? 18 : 26} />{MODIFIER_NAMES[m].toUpperCase()} · на кону {stake}
    </div>
  );
}

export function FlipYear({ year, size = 110 }: { year: number | string; size?: number }) {
  return (
    <div style={{ display: 'flex', gap: 12, perspective: 600 }}>
      {String(year).split('').map((d, i) => (
        <div key={i} className="digit" style={{
          width: size, height: size * 1.36, borderRadius: 14, background: 'linear-gradient(180deg,#1E1E55 50%,#15153F 50%)', border: '3px solid #FFD23F',
          display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: size * 0.58, color: '#FFD23F', textShadow: '0 0 18px rgba(255,210,63,.7)',
          boxShadow: '0 0 30px rgba(255,210,63,.35)', animation: `flip .5s ease-out ${i * 0.18}s both`,
        }}>{d}</div>
      ))}
    </div>
  );
}

export function Mark({ ok }: { ok: boolean | undefined }) {
  if (ok === undefined) return <span style={{ width: 30 }} />;
  return (
    <span style={{ width: 30, height: 30, borderRadius: 8, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: 18, color: ok ? '#0A0A26' : '#fff', background: ok ? '#23E5DB' : '#FF2E4D', flex: 'none' }}>{ok ? '✓' : '✕'}</span>
  );
}

export function Bubble({ text }: { text: string }) {
  return (
    <div style={{ background: '#fff', color: '#1a1030', borderRadius: 18, padding: '16px 20px', fontWeight: 600, fontSize: 24, lineHeight: 1.35, boxShadow: '0 10px 40px rgba(0,0,0,.5)', animation: 'bubble .3s ease-out', maxWidth: 620 }}>{text}</div>
  );
}
