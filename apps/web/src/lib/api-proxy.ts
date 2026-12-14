export async function proxyApiRequest(request: Request, upstreamPath: string) {
  const headers = new Headers();
  for (const name of ['authorization', 'content-type', 'origin']) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  try {
    const upstream = await fetch(`${process.env.API_INTERNAL_URL ?? 'http://127.0.0.1:4000'}${upstreamPath}`, {
      method: request.method,
      headers,
      body: request.method === 'GET' ? undefined : await request.arrayBuffer(),
      cache: 'no-store',
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(10_000)]),
    });
    const responseHeaders = new Headers({ 'Cache-Control': 'no-store' });
    const contentType = upstream.headers.get('content-type');
    if (contentType) responseHeaders.set('content-type', contentType);
    return new Response(upstream.body, { status: upstream.status, headers: responseHeaders });
  } catch {
    return Response.json({ message: '요청을 처리하지 못했습니다.' }, { status: 502 });
  }
}

export async function proxyUserRequest(request: Request, context: { params: Promise<{ userId: string }> }, suffix = '') {
  const { userId } = await context.params;
  if (!/^[1-9]\d{0,18}$/.test(userId)) return Response.json({ message: '요청을 찾을 수 없습니다.' }, { status: 404 });
  return proxyApiRequest(request, `/api/v1/users/${encodeURIComponent(userId)}${suffix}`);
}
