import { proxyApiRequest } from '../../../../../lib/api-proxy';

const allowedPaths = new Set([
  'login', 'logout', 'refresh',
  'signup/request', 'signup/verify', 'signup/complete',
  'password-reset/request', 'password-reset/verify', 'password-reset/complete',
  'recovery/request', 'recovery/verify', 'recovery/complete',
]);

async function forward(request: Request, context: { params: Promise<{ path: string[] }> }) {
  const { path } = await context.params;
  const suffix = path.join('/');
  if (request.method !== 'POST' || !allowedPaths.has(suffix)) return Response.json({ message: '요청을 찾을 수 없습니다.' }, { status: 404 });
  return proxyApiRequest(request, `/api/v1/auth/${suffix}`);
}

export const POST = forward;
