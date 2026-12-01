// Updates without a new install file: the app checks for a newer version of its own code and
// pictures when it opens and when it comes back to the screen, downloads it quietly, and runs it
// the next time it starts (or when it is opened again after a while away). Progress and
// settings stay on the phone. A change to the app's native parts still needs a new install file;
// the "new version" notice (core/update) covers that.
import * as Updates from 'expo-updates';
import { AppState } from 'react-native';

let started = false;
export function startOta(canReload: () => boolean = () => true) {
  if (started || __DEV__ || !Updates.isEnabled) return;
  started = true;
  let ready = false; let busy = false; let away = 0;
  const check = async () => {
    if (busy || ready) return; busy = true;
    try {
      const r = await Updates.checkForUpdateAsync();
      if (r.isAvailable) { await Updates.fetchUpdateAsync(); ready = true; }
    } catch { /* offline or the update server is unreachable: try again next time */ }
    busy = false;
  };
  check();
  AppState.addEventListener('change', (st) => {
    if (st === 'background') away = Date.now();
    if (st !== 'active') return;
    // back after ten minutes or more, with a newer version waiting: start it now
    if (ready && away && Date.now() - away > 10 * 60000 && canReload()) { Updates.reloadAsync().catch(() => {}); return; }
    check();
  });
}
