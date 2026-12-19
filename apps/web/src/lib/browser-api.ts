const apiOrigin = process.env.NEXT_PUBLIC_API_URL ?? (process.env.NODE_ENV === 'development' ? 'http://127.0.0.1:4000' : '');

export function browserApiUrl(path: string) {
  return `${apiOrigin.replace(/\/$/, '')}${path}`;
}
