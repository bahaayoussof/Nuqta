import { Redirect } from 'expo-router';
import type { ComponentType } from 'react';

/**
 * Dev-only D8 probe (005 T061): `nuqta://dev/hermes-bigint`. Release builds redirect to Home.
 * The screen and the check are required only under `__DEV__`: Metro replaces `__DEV__` with
 * `false` in a release bundle and drops the dead branch before it collects dependencies, so
 * neither module ships. A static import would bundle both even though release never runs them.
 */
const DevScreen: ComponentType | null = __DEV__
  ? // eslint-disable-next-line @typescript-eslint/no-require-imports
    (require('@/dev/HermesBigIntScreen') as typeof import('@/dev/HermesBigIntScreen')).default
  : null;

export default function HermesBigIntRoute() {
  return DevScreen ? <DevScreen /> : <Redirect href="/(app)/(tabs)" />;
}
