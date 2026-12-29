export type OrgRole = 'USER' | 'ADMIN' | 'SUPERADMIN' | 'APPROVER' | 'VIEWER';

// Roles that can be given by invite or role change (SUPERADMIN is never assigned).
export const assignableRoles = ['USER', 'ADMIN', 'APPROVER', 'VIEWER'] as const;
export type AssignableRole = (typeof assignableRoles)[number];

// English names shown to people; the stored values never change.
export const roleNames: Record<OrgRole, string> = {
  SUPERADMIN: 'Owner',
  ADMIN: 'Admin',
  USER: 'Editor',
  APPROVER: 'Approver',
  VIEWER: 'Viewer',
};

// APPROVER and VIEWER are regular members (level 0), never admins.
const roleLevels: Record<OrgRole, number> = {
  USER: 0,
  APPROVER: 0,
  VIEWER: 0,
  ADMIN: 1,
  SUPERADMIN: 2,
};

// Allow-list: an unknown, empty or missing role has no level and no capability.
export const getRoleLevel = (role?: string | null): number =>
  role && Object.prototype.hasOwnProperty.call(roleLevels, role)
    ? roleLevels[role as OrgRole]
    : -1;

export const isAdminRole = (role?: string | null): boolean =>
  getRoleLevel(role) >= roleLevels.ADMIN;

// Allow-list: only these roles may create, change or delete organization data.
export const canWrite = (role?: string | null): boolean =>
  !!role && ['USER', 'ADMIN', 'SUPERADMIN'].includes(role);

// Allow-list: only these roles may approve or reject posts waiting for approval.
export const canApprove = (role?: string | null): boolean =>
  !!role && ['APPROVER', 'ADMIN', 'SUPERADMIN'].includes(role);

export const isAssignableRole = (role?: string | null): role is AssignableRole =>
  !!role && (assignableRoles as readonly string[]).includes(role);
