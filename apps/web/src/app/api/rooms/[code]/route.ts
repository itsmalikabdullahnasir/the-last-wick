import { cleanCode, validCode } from '@lantern/shared';
import { pass, sameSite } from '@/lib/upstream';

export async function GET(req: Request, { params }: { params: Promise<{ code: string }> }): Promise<Response> {
  if (!sameSite(req)) return Response.json({ error: 'origin' }, { status: 403 });
  const code = cleanCode((await params).code);
  return validCode(code) ? pass(`/rooms/${code}`) : Response.json({ error: 'missing' }, { status: 404 });
}
