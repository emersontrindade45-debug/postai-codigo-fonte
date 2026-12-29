import { FC, ReactNode } from 'react';

export const LegalDocument: FC<{ title: string; children: ReactNode }> = ({
  title,
  children,
}) => {
  return (
    <div
      lang="pt-BR"
      dir="ltr"
      className="w-full max-w-[760px] mx-auto px-[20px] py-[40px] text-textColor text-[15px] leading-[1.7] [&_h2]:text-[20px] [&_h2]:font-[600] [&_h2]:mt-[32px] [&_h2]:mb-[8px] [&_p]:mb-[12px] [&_ul]:list-disc [&_ul]:ps-[24px] [&_ul]:mb-[12px] [&_a]:underline"
    >
      <h1 className="text-[32px] font-[600] mb-[8px]">{title}</h1>
      <p>Última atualização: 20 de dezembro de 2026</p>
      {children}
    </div>
  );
};
