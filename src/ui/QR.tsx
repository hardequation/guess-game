import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

/** QR-код генерируется в браузере. Тёмные модули на белом — читается с 3 м. */
export function QR({ value, size = 280, pad = 14 }: { value: string; size?: number; pad?: number }) {
  const [svg, setSvg] = useState('');
  useEffect(() => {
    let live = true;
    QRCode.toString(value, { type: 'svg', margin: 0, errorCorrectionLevel: 'M', color: { dark: '#0A0A26', light: '#ffffff' } })
      .then((s) => live && setSvg(s)).catch(() => setSvg(''));
    return () => { live = false; };
  }, [value]);
  return (
    <div role="img" aria-label="QR-код" style={{ width: size, height: size, background: '#fff', padding: pad, borderRadius: 12, flex: 'none' }}>
      <div style={{ width: '100%', height: '100%' }} dangerouslySetInnerHTML={{ __html: svg.replace('<svg', '<svg width="100%" height="100%"') }} />
    </div>
  );
}
