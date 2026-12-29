'use client';

import { FC } from 'react';
import clsx from 'clsx';
import { useVariables } from '@gitroom/react/helpers/variable.context';
import { useT } from '@gitroom/react/translation/get.transation.service.client';

// AGPL-3.0 section 13: whoever uses the app over the network is offered the
// source of the running version. Nothing shows while SOURCE_CODE_URL is empty.
export const SourceCodeLink: FC<{ className?: string }> = ({ className }) => {
  const { sourceCodeUrl } = useVariables();
  const t = useT();

  if (!sourceCodeUrl) {
    return null;
  }

  return (
    <a
      href={sourceCodeUrl}
      target="_blank"
      rel="noopener noreferrer"
      className={clsx('text-center hover:underline', className)}
    >
      {t('source_code', 'Source code')}
    </a>
  );
};
