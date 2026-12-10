import { Redirect } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, Text } from 'react-native';

import { createStyles, spacing, useColors } from '@/design-system/tokens';
import { runHermesBigIntCheck } from '@/dev/hermesBigIntCheck';

/**
 * Dev-only D8 probe (005 T061): `nuqta://dev/hermes-bigint`. Release builds redirect to Home
 * (was a blank screen with no way back but system Back).
 * Logs `HERMES_BIGINT_CHECK <PASS|FAIL> engine=<engine>` for `adb logcat`. Developer text, not
 * user-facing copy (never shipped: `__DEV__` only).
 */
export default function HermesBigIntScreen() {
  const styles = useStyles();
  const colors = useColors();
  const [result] = useState(() => (__DEV__ ? runHermesBigIntCheck() : null));

  useEffect(() => {
    if (!result) return;
    console.log(
      `HERMES_BIGINT_CHECK ${result.pass ? 'PASS' : 'FAIL'} engine=${result.engine}`,
      JSON.stringify(result.cases),
    );
  }, [result]);

  if (!__DEV__) return <Redirect href="/(app)/(tabs)" />;
  const line = [styles.line, { color: colors.textPrimary }];
  return (
    <ScrollView contentContainerStyle={[styles.content, { backgroundColor: colors.background }]}>
      {result === null ? (
        <Text style={line}>…</Text>
      ) : (
        <>
          <Text style={line}>{`${result.pass ? 'PASS' : 'FAIL'} engine=${result.engine}`}</Text>
          {result.cases.map((c) => (
            <Text key={c.name} style={line}>
              {`${c.pass ? 'PASS' : 'FAIL'} ${c.name}: ${c.actual} (expected ${c.expected})`}
            </Text>
          ))}
        </>
      )}
    </ScrollView>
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
