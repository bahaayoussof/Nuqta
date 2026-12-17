import { Redirect } from 'expo-router';

// The `(app)` group opens the device's store and sends a first run to the start screen.
export default function Index() {
  return <Redirect href="/(app)/(tabs)" />;
}
