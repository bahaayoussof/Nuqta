import { Redirect } from 'expo-router';

// Entry point defers to the `(auth)` group's guard (T022), which redirects into `(app)` itself
// when a valid session already exists — this route never renders UI of its own.
export default function Index() {
  return <Redirect href="/(auth)/welcome" />;
}
