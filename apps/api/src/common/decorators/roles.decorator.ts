import { SetMetadata } from '@nestjs/common';

/** Vai trò người dùng. VIEWER = chỉ đọc (mọi request ghi bị JwtAuthGuard chặn). */
export type UserRole = 'ADMIN' | 'OPERATOR' | 'VIEWER';

export const ROLES_KEY = 'roles';
export const Roles = (...roles: Array<UserRole>) => SetMetadata(ROLES_KEY, roles);
