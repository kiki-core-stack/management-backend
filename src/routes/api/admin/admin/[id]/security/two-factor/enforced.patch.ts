import { adminAuthManagementRoutes } from '@/constants/admin/auth';
import { defineManageAdminSecurityRoute } from '@/libs/admin/auth';

export default defineManageAdminSecurityRoute(adminAuthManagementRoutes.setTwoFactorEnforced);
