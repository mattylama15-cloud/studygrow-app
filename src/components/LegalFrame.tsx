import React from 'react';
import { WebView } from 'react-native-webview';

// iOS/Android: stránku s podmínkami zobrazíme ve WebView uvnitř appky.
export function LegalFrame({ url }: { url: string }) {
  return <WebView source={{ uri: url }} style={{ flex: 1, backgroundColor: 'transparent' }} />;
}
