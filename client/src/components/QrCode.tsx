import React, { useMemo } from 'react';
import qrcode from 'qrcode-generator';

/** A QR code drawn as one shape, so it prints sharp on any printer. The white edge around it is part of the code. */
export const QrCode: React.FC<{ value: string; className?: string }> = ({ value, className }) => {
  const { size, path } = useMemo(() => {
    const code = qrcode(0, 'M');
    code.addData(value);
    code.make();
    const n = code.getModuleCount();
    let d = '';
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (code.isDark(y, x)) d += `M${x + 4} ${y + 4}h1v1h-1z`;
    return { size: n + 8, path: d };
  }, [value]);
  return <svg viewBox={`0 0 ${size} ${size}`} className={className} role="img" aria-label={`QR code of ${value}`} shapeRendering="crispEdges"><path d={`M0 0h${size}v${size}H0z`} fill="#fff" /><path d={path} fill="#000" /></svg>;
};
