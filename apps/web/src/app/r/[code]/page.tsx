import type { Metadata } from 'next';
import { cleanCode } from '@lantern/shared';
import { Room } from '@/ui/Room';

type Props = { params: Promise<{ code: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const code = cleanCode((await params).code);
  return { title: `Room ${code}`, description: 'A friend is waiting by the fire. Join them.', robots: { index: false } };
}
export default async function Page({ params }: Props) {
  return <Room code={cleanCode((await params).code)} />;
}
