'use client';

import {
  createContext,
  FC,
  ReactNode,
  useCallback,
  useContext,
} from 'react';
import { User } from '@prisma/client';
import {
  pricing,
  PricingInnerInterface,
} from '@gitroom/nestjs-libraries/database/prisma/subscriptions/pricing';
import {
  canWrite,
  OrgRole,
  roleNames,
} from '@gitroom/helpers/auth/role.capabilities';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
export const UserContext = createContext<
  | undefined
  | (User & {
      orgId: string;
      orgName: string;
      tier: PricingInnerInterface;
      publicApi: string;
      role: OrgRole;
      totalChannels: number;
      isLifetime?: boolean;
      impersonate: boolean;
      allowTrial: boolean;
      isTrailing: boolean;
      streakSince: string | null;
    })
>(undefined);
export const ContextWrapper: FC<{
  user: User & {
    orgId: string;
    tier: 'FREE' | 'STANDARD' | 'PRO' | 'ULTIMATE' | 'TEAM';
    role: OrgRole;
    publicApi: string;
    totalChannels: number;
  };
  children: ReactNode;
}> = ({ user, children }) => {
  const values = user
    ? {
        ...user,
        tier: pricing[user.tier],
      }
    : ({} as any);
  return <UserContext.Provider value={values}>{children}</UserContext.Provider>;
};
export const useUser = () => useContext(UserContext);
// Viewer and Approver can read but not create, change or delete anything.
export const useCanWrite = () => canWrite(useUser()?.role);
export const useRoleName = () => {
  const t = useT();
  return useCallback(
    (role: OrgRole) => {
      const names: Record<OrgRole, string> = {
        SUPERADMIN: t('owner', roleNames.SUPERADMIN),
        ADMIN: t('admin', roleNames.ADMIN),
        USER: t('role_editor', roleNames.USER),
        APPROVER: t('approver', roleNames.APPROVER),
        VIEWER: t('viewer', roleNames.VIEWER),
      };
      return names[role];
    },
    [t]
  );
};
