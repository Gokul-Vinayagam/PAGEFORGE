export function encodeNativeMessage(payload: unknown): Buffer;
export function handleNativeRequest(raw: unknown): Promise<Record<string, unknown>>;
