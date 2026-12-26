import { AppState } from 'react-native';

/**
 * Android screens the app puts over itself (folder and file pickers, the share sheet, Google's
 * sign-in, a permission prompt) send the app to the background the same way leaving it does. While
 * one is up the user hasn't left, so no update may restart or reinstall the app: a ready update
 * used to reload it under the folder picker and lose the export (Zaki, Dec 26).
 */
let open = 0;

export function systemScreenOpen(): boolean {
  return open > 0;
}

/** Runs a call that shows such a screen and answers once it is closed. */
export async function withSystemScreen<T>(show: () => Promise<T>): Promise<T> {
  open += 1;
  try {
    return await show();
  } finally {
    open -= 1;
  }
}

/**
 * For a screen that doesn't answer when it closes (an Android settings page): call right before
 * opening it. It counts as open until the app is next in front.
 */
export function expectSystemScreen(): void {
  open += 1;
  const sub = AppState.addEventListener('change', (next) => {
    if (next !== 'active') return;
    sub.remove();
    open -= 1;
  });
}
