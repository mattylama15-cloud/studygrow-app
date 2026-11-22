import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

// Zjisti, jestli je zarizeni online. Na webu ctu navigator.onLine + online/offline
// events; na nativu pouzivam @react-native-community/netinfo. Do prvniho overeni
// vraci true, aby se appka zbytecne neblokovala.
export function useOnline(): boolean {
  const [online, setOnline] = useState<boolean>(() => {
    if (Platform.OS === 'web' && typeof navigator !== 'undefined') {
      return navigator.onLine;
    }
    return true;
  });

  useEffect(() => {
    if (Platform.OS === 'web') {
      const on = () => setOnline(true);
      const off = () => setOnline(false);
      window.addEventListener('online', on);
      window.addEventListener('offline', off);
      return () => {
        window.removeEventListener('online', on);
        window.removeEventListener('offline', off);
      };
    }
    // Nativ: NetInfo je real-time. Dynamicky import, aby web build nespadl.
    let unsub: (() => void) | undefined;
    (async () => {
      try {
        const mod: any = await import('@react-native-community/netinfo');
        const NetInfo = mod.default || mod;
        unsub = NetInfo.addEventListener((s: any) => {
          setOnline(!!s.isConnected && s.isInternetReachable !== false);
        });
      } catch {}
    })();
    return () => { if (unsub) unsub(); };
  }, []);

  return online;
}
