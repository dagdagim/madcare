export type Notice = { id: number; tone: 'success' | 'error'; text: string; ticket?: string };
type Listener = (notice: Notice) => void;

const listeners = new Set<Listener>();
let nextId = 1;
const send = (tone: Notice['tone'], text: string, ticket?: string) => listeners.forEach(l => l({ id: nextId++, tone, text, ticket }));

/** Short messages shown in the corner. Use instead of alert(), which blocks the whole page. */
export const notify = {
  /** `ticket` is the queue number the patient has just been given. */
  success: (text: string, ticket?: string) => send('success', text, ticket),
  error: (text: string) => send('error', text),
  subscribe: (listener: Listener) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }
};

export const errorText = (err: any, fallback: string): string =>
  err?.response?.data?.message || (err?.request && !err?.response ? 'Cannot reach the server. Check the connection and try again.' : fallback);
