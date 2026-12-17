import { proxyApiRequest } from '../../../../../lib/api-proxy';

const allowedPaths = new Set([
  'login', 'logout', 'refresh',
  'signup/send-email-verification', 'signup/verify-email-code', 'signup/complete',
  'password-reset/send-email-verification', 'password-reset/verify-email-code', 'password-reset/complete',
  'recovery/send-email-verification', 'recovery/verify-email-code', 'recovery/complete',
]);

async function forward(request: Request, context: { params: Promise<{ path: string[] }> }) {
  const { path } = await context.params;
  const suffix = path.join('/');
  if (request.method !== 'POST' || !allowedPaths.has(suffix)) return Response.json({ message: '요청을 찾을 수 없습니다.' }, { status: 404 });
  return proxyApiRequest(request, `/api/v1/auth/${suffix}`);
}

export const POST = forward;
