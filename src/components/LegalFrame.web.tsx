import React from 'react';

// Web: stránku s podmínkami zobrazíme přes <iframe>.
export function LegalFrame({ url }: { url: string }) {
  return React.createElement('iframe', {
    src: url,
    title: url,
    style: { border: 0, width: '100%', height: '100%', flex: 1, backgroundColor: 'transparent' },
  });
}
