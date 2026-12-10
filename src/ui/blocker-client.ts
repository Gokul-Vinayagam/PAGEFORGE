export async function blockerCall<T>(
  type: string,
  values: Record<string, unknown> = {},
): Promise<T> {
  const reply = (await chrome.runtime.sendMessage({ target: 'blocker', type, ...values })) as {
    ok: boolean;
    result: T;
    error?: string;
  };
  if (!reply?.ok) throw new Error(reply?.error ?? 'Blocker coordinator unavailable.');
  return reply.result;
}
