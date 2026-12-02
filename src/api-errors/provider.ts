import { defineApiErrors } from '@kcs-project/pack/hono-backend/libs/api/error';

export const { duplicateConfig } = defineApiErrors(
    { duplicateConfig: { status: 409 } },
    appLocaleCatalogs,
    (messages) => messages.apiErrors.provider,
);
