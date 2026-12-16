import { localeDetector } from '@kcs-project/pack/hono-backend/middlewares/locale-detector';

import { honoApp } from '@/core/app';

honoApp.use(localeDetector());
