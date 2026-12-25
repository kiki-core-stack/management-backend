import { adminAuth } from '@/constants/admin/auth';
import { defineAuthRoute } from '@/libs/auth';

export default defineAuthRoute(adminAuth.routes.security.getPasskeyRegistrationOptions);
