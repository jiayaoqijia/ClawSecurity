// Mock for @tauri-apps/api used in tests
const mockResults: Record<string, unknown> = {};

export function __setMockResult(cmd: string, result: unknown) {
  mockResults[cmd] = result;
}

export function __clearMocks() {
  Object.keys(mockResults).forEach((k) => delete mockResults[k]);
}

export const core = {
  invoke: async (cmd: string, args?: Record<string, unknown>) => {
    if (cmd in mockResults) {
      const result = mockResults[cmd];
      if (result instanceof Error) throw result;
      return result;
    }
    return { success: true, data: null, error: null };
  },
};

export const event = {
  listen: async (event: string, handler: (payload: unknown) => void) => {
    return () => {}; // unlisten function
  },
  emit: async (event: string, payload?: unknown) => {},
};
