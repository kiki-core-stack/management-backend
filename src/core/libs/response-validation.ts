import type { MiddlewareHandler } from 'hono';
import { objectEntries } from 'ts-extras';
import * as z from 'zod';

import { logger } from '../logger';
import type { RegisteredRoute } from '../types/route';

import { normalizeRouteDocsResponse } from './openapi';

// Constants
const isResponseValidationEnabled = process.env.VALIDATE_RESPONSES === 'true';

// Functions
export function createResponseValidationMiddleware(route: RegisteredRoute): MiddlewareHandler | undefined {
    if (!isResponseValidationEnabled || !route.meta.docs?.responses) return;
    let defaultSchema: undefined | z.ZodType;
    // Keeps listed statuses without a JSON schema too: OpenAPI's `default` covers only statuses not listed.
    const statusToSchemaMap = new Map<number, undefined | z.ZodType>();
    for (const [status, rawResponse] of objectEntries(route.meta.docs.responses)) {
        if (!rawResponse || (status !== 'default' && !/^\d+$/.test(status))) continue;
        const response = normalizeRouteDocsResponse(rawResponse);
        const schema = (response.contentType ?? 'application/json') === 'application/json' ? response.schema : undefined;
        if (status === 'default') defaultSchema = schema;
        else statusToSchemaMap.set(+status, schema);
    }

    if (!defaultSchema && ![...statusToSchemaMap.values()].some(Boolean)) return;
    const logPrefix = `[Response validation] ${route.method.toUpperCase()} ${route.path}`;
    return async (ctx, next) => {
        await next();
        const schema = statusToSchemaMap.has(ctx.res.status) ? statusToSchemaMap.get(ctx.res.status) : defaultSchema;
        if (!schema || !ctx.res.headers.get('content-type')?.startsWith('application/json')) return;

        // Zod rethrows errors thrown by transforms and refinements; validation must not turn the response into a 500.
        try {
            const result = await schema.safeParseAsync(await ctx.res.clone().json());
            if (!result.success) {
                logger.warn(`${logPrefix} ${ctx.res.status}: body does not match schema\n${z.prettifyError(result.error)}`);
            }
        } catch (error) {
            logger.warn(`${logPrefix} ${ctx.res.status}: failed to parse or validate JSON body`, error);
        }
    };
}
