export const dynamic = 'force-dynamic';
import { MagicLinkConfirm } from '@gitroom/frontend/components/auth/magic-link-confirm';
import { Metadata } from 'next';
export const metadata: Metadata = {
  title: `Post.aí - Email link`,
  description: '',
};
export default async function Auth() {
  return <MagicLinkConfirm />;
}
