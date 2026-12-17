import { useEffect, useState } from 'react';
import { Text } from 'react-native';

import { AppScrollView } from '@/design-system/AppScrollView';
import { createStyles, spacing, useColors } from '@/design-system/tokens';

import { runHermesBigIntCheck } from './hermesBigIntCheck';

/**
 * Dev-only D8 probe (005 T061), shown at `nuqta://dev/hermes-bigint`. Logs
 * `HERMES_BIGINT_CHECK <PASS|FAIL> engine=<engine>` for `adb logcat`. Developer text, not
 * user-facing copy. Loaded only by the route file under `__DEV__`, so release bundles leave this
 * module and the check out.
 */
export default function HermesBigIntScreen() {
  const styles = useStyles();
  const colors = useColors();
  const [result] = useState(() => runHermesBigIntCheck());

  useEffect(() => {
    console.log(
      `HERMES_BIGINT_CHECK ${result.pass ? 'PASS' : 'FAIL'} engine=${result.engine}`,
      JSON.stringify(result.cases),
    );
  }, [result]);

  const line = [styles.line, { color: colors.textPrimary }];
  return (
    <AppScrollView contentContainerStyle={[styles.content, { backgroundColor: colors.background }]}>
      <Text style={line}>{`${result.pass ? 'PASS' : 'FAIL'} engine=${result.engine}`}</Text>
      {result.cases.map((c) => (
        <Text key={c.name} style={line}>
          {`${c.pass ? 'PASS' : 'FAIL'} ${c.name}: ${c.actual} (expected ${c.expected})`}
        </Text>
      ))}
    </AppScrollView>
  );
}

const useStyles = createStyles((t) => ({
  content: {
    flexGrow: 1,
    gap: spacing.space2,
    padding: spacing.space6,
  },
  line: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.body.fontSize,
    lineHeight: t.typography.body.lineHeight,
  },
}));
