/**
 * In-memory stand-ins for expo-notifications, expo-background-task and expo-task-manager (native
 * modules absent in Jest). `resetNotificationsMock()` in a `beforeEach` starts each test from
 * "not asked yet", with nothing scheduled and no background task.
 */

type Permission = { granted: boolean; canAskAgain: boolean; status: string };

const state = {
  permission: { granted: false, canAskAgain: true, status: 'undetermined' } as Permission,
  /** What a request answers: grant, or refuse (and whether Android can ask again). */
  requestAnswer: 'grant' as 'grant' | 'deny' | 'block',
  scheduled: new Map<string, { content: unknown; trigger: unknown }>(),
  /** On screen now, by id, with when each came. */
  shown: new Map<string, { content: unknown; date: number }>(),
  channels: new Map<string, unknown>(),
  tasks: new Set<string>(),
  definitions: new Map<string, () => Promise<unknown>>(),
  lastResponse: null as unknown,
  listeners: new Set<(response: unknown) => void>(),
};

export function resetNotificationsMock() {
  state.permission = { granted: false, canAskAgain: true, status: 'undetermined' };
  state.requestAnswer = 'grant';
  state.scheduled.clear();
  state.shown.clear();
  state.listeners.clear();
  state.channels.clear();
  state.tasks.clear();
  state.lastResponse = null;
}

export const notificationsState = state;

/** Android's clock reaches `now`: every booked reminder that is due goes on screen. */
export function deliverDue(now: number) {
  for (const [id, { content, trigger }] of [...state.scheduled]) {
    const date = (trigger as { date?: number }).date;
    if (date === undefined || date > now) continue;
    state.scheduled.delete(id);
    state.shown.set(id, { content, date });
  }
}

/** The user taps a notification that holds `data`, with the app running. */
export function tapNotification(data: unknown, identifier = 'tapped') {
  const response = { notification: { date: 0, request: { identifier, content: { data } } } };
  state.lastResponse = response;
  for (const listener of [...state.listeners]) listener(response);
}

export const notificationsMock = {
  AndroidImportance: { DEFAULT: 5, HIGH: 6, LOW: 3 },
  SchedulableTriggerInputTypes: { DATE: 'date', TIME_INTERVAL: 'timeInterval' },
  setNotificationHandler: jest.fn(),
  setNotificationChannelAsync: jest.fn(async (id: string, channel: unknown) => {
    state.channels.set(id, channel);
    return channel;
  }),
  getPermissionsAsync: jest.fn(async () => ({ ...state.permission })),
  requestPermissionsAsync: jest.fn(async () => {
    if (state.permission.granted || !state.permission.canAskAgain) return { ...state.permission };
    state.permission =
      state.requestAnswer === 'grant'
        ? { granted: true, canAskAgain: true, status: 'granted' }
        : { granted: false, canAskAgain: state.requestAnswer === 'deny', status: 'denied' };
    return { ...state.permission };
  }),
  scheduleNotificationAsync: jest.fn(
    async ({
      identifier,
      content,
      trigger,
    }: {
      identifier?: string;
      content: unknown;
      trigger: unknown;
    }) => {
      const id = identifier ?? `n${state.scheduled.size + 1}`;
      state.scheduled.set(id, { content, trigger });
      return id;
    },
  ),
  cancelScheduledNotificationAsync: jest.fn(async (id: string) => {
    state.scheduled.delete(id);
  }),
  cancelAllScheduledNotificationsAsync: jest.fn(async () => state.scheduled.clear()),
  getAllScheduledNotificationsAsync: jest.fn(async () =>
    [...state.scheduled].map(([identifier, { content, trigger }]) => ({
      identifier,
      content,
      trigger,
    })),
  ),
  getPresentedNotificationsAsync: jest.fn(async () =>
    [...state.shown].map(([identifier, { content, date }]) => ({
      date,
      request: { identifier, content, trigger: null },
    })),
  ),
  dismissNotificationAsync: jest.fn(async (id: string) => {
    state.shown.delete(id);
  }),
  dismissAllNotificationsAsync: jest.fn(async () => state.shown.clear()),
  addNotificationResponseReceivedListener: jest.fn((listener: (response: unknown) => void) => {
    state.listeners.add(listener);
    return { remove: () => void state.listeners.delete(listener) };
  }),
  getLastNotificationResponse: jest.fn(() => state.lastResponse),
  clearLastNotificationResponse: jest.fn(() => {
    state.lastResponse = null;
  }),
};

export const backgroundTaskMock = {
  BackgroundTaskResult: { Success: 1, Failed: 2 },
  registerTaskAsync: jest.fn(async (name: string) => {
    state.tasks.add(name);
  }),
  unregisterTaskAsync: jest.fn(async (name: string) => {
    state.tasks.delete(name);
  }),
  triggerTaskWorkerForTestingAsync: jest.fn(async () => true),
};

export const taskManagerMock = {
  defineTask: jest.fn((name: string, run: () => Promise<unknown>) => {
    state.definitions.set(name, run);
  }),
  isTaskRegisteredAsync: jest.fn(async (name: string) => state.tasks.has(name)),
};
