import { type ComponentProps } from 'react';
import { ScrollView } from 'react-native';

/** `ScrollView` with the app's defaults: no scroll indicators. Every prop can be overridden. */
export function AppScrollView(props: ComponentProps<typeof ScrollView>) {
  return (
    <ScrollView
      showsVerticalScrollIndicator={false}
      showsHorizontalScrollIndicator={false}
      {...props}
    />
  );
}
