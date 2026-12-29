export const dynamic = 'force-dynamic';
import { Metadata } from 'next';
import { AgencyAction } from '@gitroom/frontend/components/agencies/agency.action';

export const metadata: Metadata = {
  title: `Post.aí Agência`,
  description: '',
};

export default async function Page(props: {
  params: Promise<{
    action: string;
    id: string;
  }>;
}) {
  const { action, id } = await props.params;
  return (
    <div className="bg-newBgColorInner flex-1 min-w-0 flex-col flex p-[20px] gap-[12px]">
      <AgencyAction action={action} id={id} />
    </div>
  );
}
