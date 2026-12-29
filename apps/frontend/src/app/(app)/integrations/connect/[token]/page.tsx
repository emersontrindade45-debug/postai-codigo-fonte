import { ConnectLink } from '@gitroom/frontend/components/launches/connect.link';
import { SourceCodeLink } from '@gitroom/frontend/components/layout/source.code.link';

export const dynamic = 'force-dynamic';

// The person who opens a connect link may have no Postiz account
export default async function Page(props: {
  params: Promise<{
    token: string;
  }>;
}) {
  const { token } = await props.params;
  return (
    <>
      <ConnectLink token={token} />
      <SourceCodeLink className="fixed bottom-[8px] start-0 end-0 text-[12px] text-textItemBlur" />
    </>
  );
}
