import { type Ref } from 'react';
import { FlatList, type FlatListProps } from 'react-native';

/** `FlatList` with the app's defaults: no scroll indicators. Every prop can be overridden. */
export function AppFlatList<T>(props: FlatListProps<T> & { ref?: Ref<FlatList<T>> }) {
  return (
    <FlatList
      showsVerticalScrollIndicator={false}
      showsHorizontalScrollIndicator={false}
      {...props}
    />
  );
}
