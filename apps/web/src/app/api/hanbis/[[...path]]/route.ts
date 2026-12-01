
// Resolve the upstream at runtime, matching server-rendered page requests.
export async function GET(request: Request, { params }: { params: Promise<{ path?: string[] }> }) {
  const { path = [] } = await params;
  const suffix = path.length ? `/${path.map(encodeURIComponent).join('/')}` : '';
  const query = new URL(request.url).search;
  try {
    const upstream = await fetch(`${process.env.API_INTERNAL_URL ?? 'http://127.0.0.1:4000'}/api/hanbis${suffix}${query}`, {
      cache: 'no-store', signal: AbortSignal.timeout(10_000),
    });
    return new Response(upstream.body, { status: upstream.status, headers: {
      'Content-Type': upstream.headers.get('content-type') ?? 'application/json', 'Cache-Control': 'no-store',
    } });
  } catch {
    return Response.json({ message: '식단을 불러오지 못했습니다.' }, { status: 502 });
  }
}
