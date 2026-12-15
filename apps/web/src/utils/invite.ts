export function parseRoomCode(value: string): string | null {
  const input = value.trim();
  if (/^\d{5}$/.test(input)) return input;
  try {
    const url = new URL(input, window.location.origin);
    if (!['http:', 'https:'].includes(url.protocol)) return null;
    return url.pathname.match(/^\/room\/(\d{5})\/?$/)?.[1] ?? null;
  } catch {
    return null;
  }
}

export function roomInvite(code: string) {
  return new URL(`/room/${code}`, window.location.origin).href;
}

export async function copyInvite(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
