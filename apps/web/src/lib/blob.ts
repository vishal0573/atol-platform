import { api } from '@/api/axios';

/** Fetch an authenticated file (the API needs the bearer token, so a plain link cannot be used) and save it. */
export async function downloadAuthed(path: string, fallbackName: string): Promise<void> {
  const res = await api.get<Blob>(path, { responseType: 'blob' });
  const cd = String(res.headers?.['content-disposition'] ?? '');
  const m = /filename="?([^";]+)"?/i.exec(cd);
  const name = m?.[1] ? decodeURIComponent(m[1]) : fallbackName;
  const url = URL.createObjectURL(res.data);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Fetch an authenticated file as an object URL for in-page playback; the caller revokes it. */
export async function fetchObjectUrl(path: string): Promise<string> {
  const res = await api.get<Blob>(path, { responseType: 'blob' });
  return URL.createObjectURL(res.data);
}

/** Copy text to the clipboard; false when the browser refuses (insecure context, permission). */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
