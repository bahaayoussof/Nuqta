import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Animated,
  type LayoutChangeEvent,
  PanResponder,
  Pressable,
  Text,
  View,
} from 'react-native';

import { Badge } from '@/components/Badge';
import { BottomSheet } from '@/components/BottomSheet';
import { Icon } from '@/components/Icon';
import { IconWords } from '@/components/IconWords';
import { OptionList } from '@/components/OptionList';
import { TextInput } from '@/components/TextInput';
import {
  createStyles,
  hairlineWidth,
  icon,
  radius,
  spacing,
  useCardShadow,
  useColors,
} from '@/theme/tokens';

import {
  assignTarget,
  COLUMN_TARGETS,
  type ColumnTarget,
  columnCounts,
  customNameTaken,
  type ImportColumn,
  moveColumn,
  takenTargets,
} from './plan';

const CUSTOM = 'custom';

interface ColumnsStepProps {
  /** One for each set of headers among the file's tabs; `title`: which tabs, when there are several. */
  groups: readonly { key: string; title: string | null; columns: ImportColumn[] }[];
  onChange: (key: string, columns: ImportColumn[]) => void;
  /** Turns the screen's scroll off while a row is dragged. */
  onDragging: (dragging: boolean) => void;
}

/**
 * Step 2 (owner spec, figures 1, 3, 4, 5): the sheet's columns in file order, each with its header
 * as written, its detected type, and its meaning on the end side. A meaning another column has is
 * greyed and tagged "مستخدم". The last menu item takes a typed column name. The ⠿ handle drags a
 * row to reorder the columns (the review uses that order); screen readers get move actions. Tabs
 * whose headers differ have a list each, under their names (Zaki's drawing, Jan 2).
 */
export function ColumnsStep({ groups, onChange, onDragging }: ColumnsStepProps) {
  const styles = useStyles();
  const colors = useColors();
  const { t } = useTranslation();
  const counts = columnCounts(groups.flatMap((g) => g.columns));
  return (
    <View style={styles.body}>
      <View style={styles.chips}>
        <Badge tone="info" label={t('settings:sheetImport.columns.mapped', { n: counts.mapped })} />
        <Badge
          tone="neutral"
          label={t('settings:sheetImport.columns.ignored', { n: counts.ignored })}
        />
      </View>
      <Text style={[styles.text, { color: colors.textSecondary }]}>
        {t('settings:sheetImport.columns.hint')}
      </Text>
      {groups.map(({ key, title, columns }) => (
        <View key={key} style={styles.list}>
          {title !== null ? (
            <Text
              accessibilityRole="header"
              style={[styles.caption, { color: colors.textSecondary }]}
            >
              {title}
            </Text>
          ) : null}
          <ColumnList
            columns={columns}
            onChange={(next) => onChange(key, next)}
            onDragging={onDragging}
          />
        </View>
      ))}
    </View>
  );
}

function ColumnList({
  columns,
  onChange,
  onDragging,
}: {
  columns: ImportColumn[];
  onChange: (columns: ImportColumn[]) => void;
  onDragging: (dragging: boolean) => void;
}) {
  const styles = useStyles();
  const colors = useColors();
  const shadow = useCardShadow();
  const { t, i18n } = useTranslation();
  const [menuFor, setMenuFor] = useState<number | null>(null);
  const [typing, setTyping] = useState(false);
  const [customName, setCustomName] = useState('');

  // Drag: the row's position at the start and where it would land; the offset moves the row.
  // Handlers read refs (kept current after each render), so the handle's responder never changes.
  const [drag, setDrag] = useState<{ from: number; to: number } | null>(null);
  const [offset] = useState(() => new Animated.Value(0));
  const [rowHeight, setRowHeight] = useState(0);
  const dragRef = useRef<{ from: number; to: number } | null>(null);
  const latest = useRef({ columns, onChange, onDragging, rowHeight });
  useEffect(() => {
    latest.current = { columns, onChange, onDragging, rowHeight };
  });

  const startDrag = useCallback(
    (from: number) => {
      dragRef.current = { from, to: from };
      offset.setValue(0);
      setDrag(dragRef.current);
      latest.current.onDragging(true);
    },
    [offset],
  );
  const moveDrag = useCallback(
    (dy: number) => {
      const current = dragRef.current;
      const height = latest.current.rowHeight;
      if (!current || height === 0) return;
      offset.setValue(dy);
      const last = latest.current.columns.length - 1;
      const to = Math.max(0, Math.min(last, current.from + Math.round(dy / height)));
      if (to !== current.to) {
        dragRef.current = { ...current, to };
        setDrag(dragRef.current);
      }
    },
    [offset],
  );
  const endDrag = useCallback(() => {
    const current = dragRef.current;
    dragRef.current = null;
    setDrag(null);
    offset.setValue(0);
    const { columns: now, onChange: change, onDragging: dragging } = latest.current;
    dragging(false);
    if (current && current.to !== current.from) change(moveColumn(now, current.from, current.to));
  }, [offset]);

  const column = columns.find((c) => c.index === menuFor) ?? null;
  const taken = column ? takenTargets(columns, column.index) : new Set<ColumnTarget>();
  const nameTaken = column ? customNameTaken(columns, column.index, customName) : false;

  const closeMenu = () => {
    setMenuFor(null);
    setTyping(false);
  };
  const choose = (target: ColumnTarget, name: string | null = null) => {
    if (column) onChange(assignTarget(columns, column.index, target, name));
    closeMenu();
  };

  /** A column with no header goes by its place in the sheet. */
  const columnName = (c: ImportColumn) => c.header || `${c.index + 1}`;
  const targetLabel = (c: ImportColumn) =>
    c.target === 'custom'
      ? (c.customName ?? c.header)
      : t(`settings:sheetImport.targets.${c.target}`);

  return (
    <>
      <View style={[styles.group, { backgroundColor: colors.surface, ...shadow }]}>
        {columns.map((c, position) => {
          let shift = 0;
          if (drag && position !== drag.from) {
            if (drag.from < position && position <= drag.to) shift = -rowHeight;
            if (drag.to <= position && position < drag.from) shift = rowHeight;
          }
          const dragged = drag?.from === position;
          return (
            <Animated.View
              key={c.index}
              onLayout={
                position === 0
                  ? (e: LayoutChangeEvent) => setRowHeight(e.nativeEvent.layout.height)
                  : undefined
              }
              style={[
                styles.row,
                position > 0 && { borderTopWidth: hairlineWidth, borderTopColor: colors.divider },
                dragged && [styles.dragged, { backgroundColor: colors.surfaceElevated }],
                {
                  transform: [{ translateY: dragged ? offset : shift }],
                },
              ]}
            >
              <DragHandle
                label={t('settings:sheetImport.columns.drag')}
                moveUpLabel={t('settings:sheetImport.columns.moveUp')}
                moveDownLabel={t('settings:sheetImport.columns.moveDown')}
                color={colors.textMuted}
                position={position}
                onStart={startDrag}
                onMove={moveDrag}
                onEnd={endDrag}
                onMoveBy={(step) => {
                  const to = position + step;
                  if (to >= 0 && to < columns.length) onChange(moveColumn(columns, position, to));
                }}
              />
              <View style={styles.rowText}>
                <Text
                  style={[styles.strong, { color: colors.textPrimary }]}
                  numberOfLines={1}
                  ellipsizeMode="middle"
                >
                  {columnName(c)}
                </Text>
                <Text style={[styles.caption, { color: colors.textMuted }]}>
                  {t(`settings:sheetImport.types.${c.type}`)}
                </Text>
              </View>
              <Pressable
                onPress={() => {
                  setCustomName(c.target === 'custom' ? (c.customName ?? '') : '');
                  setTyping(false);
                  setMenuFor(c.index);
                }}
                accessibilityRole="button"
                accessibilityLabel={`${columnName(c)}, ${targetLabel(c)}`}
                hitSlop={spacing.space2}
                style={[
                  styles.dropdown,
                  {
                    borderColor: colors.borderDefault,
                    backgroundColor: c.target === 'ignore' ? undefined : colors.primarySubtle,
                  },
                ]}
              >
                <IconWords
                  end={
                    <Icon
                      name={i18n.dir() === 'rtl' ? 'chevronLeft' : 'chevronRight'}
                      size={icon.size - spacing.space2}
                      color={colors.textMuted}
                    />
                  }
                  numberOfLines={1}
                  style={[
                    styles.dropdownText,
                    { color: c.target === 'ignore' ? colors.textMuted : colors.textPrimary },
                  ]}
                >
                  {targetLabel(c)}
                </IconWords>
              </Pressable>
            </Animated.View>
          );
        })}
      </View>

      <BottomSheet
        compact
        visible={column !== null}
        title={
          typing ? t('settings:sheetImport.columns.customTitle') : column ? columnName(column) : ''
        }
        subtitle={column ? t(`settings:sheetImport.types.${column.type}`) : undefined}
        closeAccessibilityLabel={t('settings:sheetImport.close')}
        onClose={closeMenu}
        primaryAction={
          typing
            ? {
                label: t('settings:sheetImport.columns.customConfirm'),
                disabled: customName.trim() === '' || nameTaken,
                onPress: () => choose('custom', customName.trim()),
              }
            : undefined
        }
      >
        {typing ? (
          <View style={styles.custom}>
            <Text style={[styles.text, { color: colors.textSecondary }]}>
              {t('settings:sheetImport.columns.customHint')}
            </Text>
            <TextInput
              label={t('settings:sheetImport.columns.customTitle')}
              placeholder={t('settings:sheetImport.columns.customPlaceholder')}
              value={customName}
              onChangeText={setCustomName}
              errorText={nameTaken ? t('settings:sheetImport.columns.customTaken') : undefined}
            />
          </View>
        ) : (
          <OptionList
            options={[
              ...COLUMN_TARGETS.map((target) => ({
                value: target as ColumnTarget,
                label: t(`settings:sheetImport.targets.${target}`),
                disabled: taken.has(target),
                tag: taken.has(target) ? t('settings:sheetImport.columns.taken') : null,
              })),
              {
                value: CUSTOM as ColumnTarget,
                label: t('settings:sheetImport.columns.custom'),
                caption: column?.target === 'custom' ? column.customName : null,
              },
            ]}
            selected={column?.target ?? null}
            onSelect={(value) => (value === CUSTOM ? setTyping(true) : choose(value))}
          />
        )}
      </BottomSheet>
    </>
  );
}

interface DragHandleProps {
  position: number;
  label: string;
  moveUpLabel: string;
  moveDownLabel: string;
  color: string;
  /** Stable callbacks: the responder is made again only when the row moves. */
  onStart: (position: number) => void;
  onMove: (dy: number) => void;
  onEnd: () => void;
  onMoveBy: (step: -1 | 1) => void;
}

/** The ⠿ handle: a drag moves its row; screen readers get "move up" and "move down". */
function DragHandle({
  position,
  label,
  moveUpLabel,
  moveDownLabel,
  color,
  onStart,
  onMove,
  onEnd,
  onMoveBy,
}: DragHandleProps) {
  const styles = useStyles();
  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onShouldBlockNativeResponder: () => true,
        onPanResponderGrant: () => onStart(position),
        onPanResponderMove: (_, g) => onMove(g.dy),
        onPanResponderRelease: () => onEnd(),
        onPanResponderTerminate: () => onEnd(),
      }),
    [position, onStart, onMove, onEnd],
  );
  return (
    <View
      {...responder.panHandlers}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityActions={[
        { name: 'increment', label: moveDownLabel },
        { name: 'decrement', label: moveUpLabel },
      ]}
      onAccessibilityAction={(e) => onMoveBy(e.nativeEvent.actionName === 'increment' ? 1 : -1)}
      hitSlop={spacing.space2}
      style={styles.handle}
    >
      <Text style={[styles.handleText, { color }]}>⠿</Text>
    </View>
  );
}

const useStyles = createStyles((t) => ({
  body: { padding: spacing.space4, gap: spacing.space4 },
  // The rows' own group (not FormGroup): its dividers would stay put while a row is dragged.
  group: { borderRadius: radius.lg },
  list: { gap: spacing.space2 },
  chips: { flexDirection: 'row', gap: spacing.space2, flexWrap: 'wrap' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.space3,
    paddingHorizontal: spacing.space3,
    paddingVertical: spacing.space3,
    minHeight: spacing.space10 + spacing.space4,
  },
  dragged: { zIndex: 1, elevation: 4, opacity: 0.95 },
  // Stretched text, start-aligned under the root direction (bug-007 / bug-035).
  rowText: { flex: 1, gap: 2, alignItems: 'flex-start' },
  handle: { paddingHorizontal: spacing.space1, paddingVertical: spacing.space2 },
  handleText: { fontSize: 20, lineHeight: 24 },
  dropdown: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.space1,
    maxWidth: '45%',
    borderWidth: hairlineWidth,
    borderRadius: spacing.space3,
    paddingHorizontal: spacing.space3,
    paddingVertical: spacing.space2,
  },
  dropdownText: {
    flexShrink: 1,
    fontFamily: t.fontFamily,
    ...t.typography.secondary,
    fontWeight: t.typography.bodyStrong.fontWeight,
  },
  // The sheet's card adds no padding.
  custom: { padding: spacing.space4, gap: spacing.space4 },
  text: { fontFamily: t.fontFamily, ...t.typography.body, textAlign: 'auto' },
  caption: { fontFamily: t.fontFamily, ...t.typography.caption, textAlign: 'auto' },
  strong: { fontFamily: t.fontFamily, ...t.typography.bodyStrong, textAlign: 'auto' },
}));
