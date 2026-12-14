import { proxyUserRequest } from '../../../../../lib/api-proxy';

type Context = { params: Promise<{ userId: string }> };

export function GET(request: Request, context: Context) { return proxyUserRequest(request, context); }
export function PATCH(request: Request, context: Context) { return proxyUserRequest(request, context); }
export function DELETE(request: Request, context: Context) { return proxyUserRequest(request, context); }
