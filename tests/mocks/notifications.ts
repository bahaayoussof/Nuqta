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
  channels: new Map<string, unknown>(),
  tasks: new Set<string>(),
  definitions: new Map<string, () => Promise<unknown>>(),
  lastResponse: null as unknown,
};

export function resetNotificationsMock() {
  state.permission = { granted: false, canAskAgain: true, status: 'undetermined' };
  state.requestAnswer = 'grant';
  state.scheduled.clear();
  state.channels.clear();
  state.tasks.clear();
  state.lastResponse = null;
}

export const notificationsState = state;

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
  addNotificationResponseReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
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
