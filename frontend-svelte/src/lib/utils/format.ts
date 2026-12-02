export function formatDuration(ms: number): string {
  const safe = Math.max(0, ms || 0);
  const min = Math.floor(safe / 60000);
  const sec = Math.floor((safe % 60000) / 1000);
  return `${min}:${sec < 10 ? '0' : ''}${sec}`;
}

export function formatTime(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor((ms || 0) / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds < 10 ? '0' : ''}${seconds}`;
}

export function timeAgo(dateString: string): string {
  const diff = Date.now() - new Date(dateString).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

export function formatHours(ms: number): string {
  return (Math.max(0, ms || 0) / 3600000).toFixed(1);
}

export function formatNumber(n: number): string {
  return (n || 0).toLocaleString();
}
