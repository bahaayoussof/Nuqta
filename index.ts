// The app's entry. Android can start the JS only to run the background update check (1.2.0),
// with no screen, so the task is defined here, before the router loads, and not in a screen.
import './src/services/notifications/updateCheckTask';
import 'expo-router/entry';
