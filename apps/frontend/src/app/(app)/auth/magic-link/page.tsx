export const dynamic = 'force-dynamic';
import { MagicLink } from '@gitroom/frontend/components/auth/magic-link';
import { Metadata } from 'next';
export const metadata: Metadata = {
  title: `Post.aí - Email link`,
  description: '',
};
export default async function Auth() {
  return <MagicLink />;
}
