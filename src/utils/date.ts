export function unixNow(): number {
  return Math.floor(Date.now() / 1000);
}

export function formatTriggeredAt(ms: number): string {
  return new Date(ms).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
