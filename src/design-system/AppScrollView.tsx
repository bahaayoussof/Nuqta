import { type ComponentPropsWithRef } from 'react';
import { ScrollView } from 'react-native';

/** `ScrollView` with the app's defaults: no scroll indicators. Every prop (and `ref`) can be passed. */
export function AppScrollView(props: ComponentPropsWithRef<typeof ScrollView>) {
  return (
    <ScrollView
      showsVerticalScrollIndicator={false}
      showsHorizontalScrollIndicator={false}
      {...props}
    />
  );
}
