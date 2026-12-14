import { proxyUserRequest } from '../../../../../../lib/api-proxy';

type Context = { params: Promise<{ userId: string }> };

export function POST(request: Request, context: Context) {
  return proxyUserRequest(request, context, '/password');
}
