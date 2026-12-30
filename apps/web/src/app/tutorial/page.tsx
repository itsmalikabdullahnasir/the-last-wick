import type { Metadata } from 'next';
import { Tutorial } from '@/ui/Tutorial';

export const metadata: Metadata = { title: 'First lesson' };
export default function Page() {
  return <Tutorial />;
}
