import type { Metadata } from 'next';
import { Journal } from '@/ui/Journal';

export const metadata: Metadata = { title: 'The journal', description: 'The story of the last wick, the memories you have found, and what walks in the dark.' };
export default function Page() {
  return <Journal />;
}
