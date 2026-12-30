import { upgradeWebSocket } from '@vercel/functions';
import { MAX_MESSAGE, cleanCode, validCode } from '@lantern/shared';
import { SITE, UPSTREAM, sameSite } from '@/lib/upstream';

/** The longest the free plan keeps a function open. The browser moves to a fresh relay before this runs out. */
export const maxDuration = 300;

/**
 * A plain pipe to the game server for players whose network blocks the direct line.
 * It reads nothing and decides nothing: the game server still checks every message.
 */
export async function GET(req: Request, { params }: { params: Promise<{ code: string }> }): Promise<Response> {
  if (!sameSite(req)) return Response.json({ error: 'origin' }, { status: 403 });
  const code = cleanCode((await params).code);
  if (!validCode(code)) return Response.json({ error: 'missing' }, { status: 404 });
  if (req.headers.get('upgrade')?.toLowerCase() !== 'websocket') return Response.json({ error: 'upgrade' }, { status: 426 });

  return upgradeWebSocket(
    (down) => {
      // Node's WebSocket takes headers as a second argument, which the browser types do not describe.
      const up = new WebSocket(`${UPSTREAM.replace(/^http/, 'ws')}/rooms/${code}/ws`, { headers: { Origin: SITE } } as unknown as string[]);
      let early: string[] | null = [];
      const allowed = (c: number) => (c === 1000 || (c >= 3000 && c < 5000) ? c : 1011);
      up.onopen = () => {
        early?.forEach((m) => up.send(m));
        early = null;
      };
      up.onmessage = (e) => down.readyState === down.OPEN && down.send(e.data as string);
      up.onclose = (e) => down.close(allowed(e.code), e.reason);
      up.onerror = () => down.close(1011, 'upstream');
      down.on('message', (data) => {
        const text = data.toString();
        if (early) {
          if (early.length < 20) early.push(text);
        } else if (up.readyState === WebSocket.OPEN) up.send(text);
      });
      down.on('close', () => up.close(1000));
      down.on('error', () => up.close(1000));
    },
    { maxPayload: MAX_MESSAGE * 2 },
  );
}
