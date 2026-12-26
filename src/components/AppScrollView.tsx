import { type ComponentPropsWithRef, useCallback, useImperativeHandle, useRef } from 'react';
import { ScrollView, type ScrollViewInstance, type ViewInstance } from 'react-native';

import { BringIntoView } from './errorInView';
import { spacing } from '@/theme/tokens';

/**
 * `ScrollView` with the app's defaults: no scroll indicators. Every prop (and `ref`) can be passed.
 * Saving a form inside it with a wrong field scrolls to that field (`errorInView`).
 */
export function AppScrollView({ ref, ...props }: ComponentPropsWithRef<typeof ScrollView>) {
  const scroller = useRef<ScrollViewInstance>(null);
  useImperativeHandle(ref, () => scroller.current as ScrollViewInstance);
  // One save, one scroll: the fields ask from top to bottom, and the first one counts.
  const asked = useRef(false);
  const bringIntoView = useCallback((view: ViewInstance) => {
    if (asked.current) return;
    asked.current = true;
    requestAnimationFrame(() => {
      asked.current = false;
      const list = scroller.current;
      const content = list?.getInnerViewRef();
      if (!list || !content) return;
      list.measureInWindow((_x, top, _width, height) =>
        view.measureInWindow((_vx, y, _vWidth, viewHeight) => {
          if (y >= top && y + viewHeight <= top + height) return;
          view.measureLayout(content, (_left, contentY) =>
            // Taller than what the keyboard leaves: its end, where the error is.
            list.scrollTo({
              y: Math.max(0, contentY - spacing.space4, contentY + viewHeight - height),
            }),
          );
        }),
      );
    });
  }, []);
  return (
    <BringIntoView.Provider value={bringIntoView}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
        {...props}
        ref={scroller}
      />
    </BringIntoView.Provider>
  );
}
