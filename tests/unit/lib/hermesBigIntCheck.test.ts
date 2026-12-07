// 005 T061: keeps the D8 harness's literal expectations consistent with T022 under Jest.
// Not evidence of Hermes compatibility (that is the [GATED] D8 device run, T073).
import { runHermesBigIntCheck } from '@/dev/hermesBigIntCheck';

test('every harness case passes under Jest; engine is not hermes here', () => {
  const { pass, cases, engine } = runHermesBigIntCheck();
  expect(cases.filter((c) => !c.pass)).toEqual([]);
  expect(cases).toHaveLength(5);
  expect(pass).toBe(true);
  expect(engine).toBe('other');
});
