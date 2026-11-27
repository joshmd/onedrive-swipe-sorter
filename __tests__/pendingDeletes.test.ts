/// <reference types="jest" />
// The delete queue decides when a photo is really deleted and when the app gives up.

const mockStore = new Map<string, string>();
jest.mock('expo-secure-store', () => ({
  getItemAsync: async (k: string) => mockStore.get(k) ?? null,
  setItemAsync: async (k: string, v: string) => void mockStore.set(k, v),
  deleteItemAsync: async (k: string) => void mockStore.delete(k),
}));

class MockGraphError extends Error {
  constructor(public status: number, public code: string) {
    super(code);
  }
}
const mockDeleteItem = jest.fn();
jest.mock('../src/graph', () => ({ GraphError: MockGraphError, deleteItem: (...a: unknown[]) => mockDeleteItem(...a) }));

// Fresh module each test, because the pending list is cached in memory.
const load = () => require('../src/pendingDeletes') as typeof import('../src/pendingDeletes');

beforeEach(() => {
  mockStore.clear();
  mockDeleteItem.mockReset();
  jest.resetModules();
});

test('a successful delete leaves nothing pending', async () => {
  const pd = load();
  await pd.addPendingDelete('a', 'a.jpg');
  mockDeleteItem.mockResolvedValue(undefined);
  expect(await pd.flushPendingDeletes('root')).toEqual({ failed: 0, otherFailed: 0, gaveUp: [] });
  expect((await pd.getPendingDeletes()).size).toBe(0);
});

test('a network failure stays pending and is not counted as a real failure', async () => {
  const pd = load();
  await pd.addPendingDelete('a', 'a.jpg');
  mockDeleteItem.mockRejectedValue(new TypeError('Network request failed'));
  for (let i = 0; i < 5; i++) {
    const r = await pd.flushPendingDeletes('root');
    expect(r).toMatchObject({ failed: 1, otherFailed: 0, gaveUp: [] });
  }
  expect((await pd.getPendingDeletes()).has('a')).toBe(true);
});

test('three real failures give up and name the photo', async () => {
  const pd = load();
  await pd.addPendingDelete('a', 'a.jpg');
  mockDeleteItem.mockRejectedValue(new MockGraphError(403, 'accessDenied'));
  expect((await pd.flushPendingDeletes('root')).otherFailed).toBe(1);
  expect((await pd.flushPendingDeletes('root')).otherFailed).toBe(1);
  expect((await pd.flushPendingDeletes('root')).gaveUp).toEqual(['a.jpg']);
  expect((await pd.getPendingDeletes()).size).toBe(0);
});

test('the pending list survives an app restart', async () => {
  await load().addPendingDelete('a', 'a.jpg');
  jest.resetModules();
  expect((await load().getPendingDeletes()).has('a')).toBe(true);
});

test('undo cancels a pending delete, and flushing only some IDs leaves the rest', async () => {
  const pd = load();
  await pd.addPendingDelete('a', 'a.jpg');
  await pd.addPendingDelete('b', 'b.jpg');
  await pd.addPendingDelete('c', 'c.jpg');
  await pd.cancelPendingDelete('a');
  mockDeleteItem.mockResolvedValue(undefined);
  await pd.flushPendingDeletes('root', ['b']);
  expect(mockDeleteItem).toHaveBeenCalledTimes(1);
  expect([...(await pd.getPendingDeletes())]).toEqual(['c']);
});
