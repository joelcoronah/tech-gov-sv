export type UserRole = 'admin' | 'manager';

export interface AuthUser {
  userId: number;
  username: string;
  role: UserRole;
}

export function isUserRole(value: unknown): value is UserRole {
  return value === 'admin' || value === 'manager';
}
