import {
    expect,
    it,
    spyOn,
} from 'bun:test';

import { Hono } from 'hono';
import * as z from 'zod';

import type * as ResponseValidation from '@/core/libs/response-validation';
import { logger } from '@/core/logger';

it.serial(
    'validates the documented JSON status, warns on a mismatch or schema error, and leaves the response unchanged',
    async () => {
        const modulePath = '@/core/libs/response-validation.ts?enabled';
        const previous = process.env.VALIDATE_RESPONSES;
        process.env.VALIDATE_RESPONSES = 'true';
        let validation: typeof ResponseValidation;
        try {
            validation = await import(modulePath) as typeof ResponseValidation;
        } finally {
            if (previous === undefined) delete process.env.VALIDATE_RESPONSES;
            else process.env.VALIDATE_RESPONSES = previous;
        }

        const checked: string[] = [];
        const schema = z.string().transform(async (body) => {
            checked.push(body);
            return body.toUpperCase();
        });

        const middleware = validation.createResponseValidationMiddleware({
            filePath: 'jobs.get.ts',
            meta: {
                docs: {
                    responses: {
                        200: schema,
                        201: z.object({ id: z.number() }),
                        409: z.string().transform(() => {
                            throw new Error('Transform failed');
                        }),
                    },
                },
            },
            method: 'get',
            path: '/jobs',
        });

        const app = new Hono().get(
            '/jobs',
            middleware!,
            (ctx) => {
                if (ctx.req.query('pending')) return ctx.json('pending', 202);
                if (ctx.req.query('create')) return ctx.json({ id: 'a' }, 201);
                if (ctx.req.query('conflict')) return ctx.json('conflict', 409);
                return ctx.json('done');
            },
        );

        const warn = spyOn(logger, 'warn').mockImplementation(async () => {});
        try {
            await app.request('/jobs?pending=1');
            const response = await app.request('/jobs');
            expect(checked).toEqual(['done']);
            expect(await response.json()).toBe('done');
            expect(warn).not.toHaveBeenCalled();

            const mismatchedResponse = await app.request('/jobs?create=1');
            expect(await mismatchedResponse.json()).toEqual({ id: 'a' });
            expect(warn).toHaveBeenCalledTimes(1);
            expect(warn.mock.calls[0]?.[0]).toBe(
                '[Response validation] GET /jobs 201: body does not match schema\n✖ Invalid input: expected number, received string\n  → at id',
            );

            const conflictResponse = await app.request('/jobs?conflict=1');
            expect(conflictResponse.status).toBe(409);
            expect(await conflictResponse.json()).toBe('conflict');
            expect(warn).toHaveBeenCalledTimes(2);
            expect(warn.mock.calls[1]).toEqual([
                '[Response validation] GET /jobs 409: failed to parse or validate JSON body',
                new Error('Transform failed'),
            ]);
        } finally {
            warn.mockRestore();
        }
    },
);

it.serial(
    'validates statuses without their own schema against the default response',
    async () => {
        const modulePath = '@/core/libs/response-validation.ts?default';
        const previous = process.env.VALIDATE_RESPONSES;
        process.env.VALIDATE_RESPONSES = 'true';
        let validation: typeof ResponseValidation;
        try {
            validation = await import(modulePath) as typeof ResponseValidation;
        } finally {
            if (previous === undefined) delete process.env.VALIDATE_RESPONSES;
            else process.env.VALIDATE_RESPONSES = previous;
        }

        const middleware = validation.createResponseValidationMiddleware({
            filePath: 'jobs.get.ts',
            meta: {
                docs: {
                    responses: {
                        200: z.string(),
                        202: { description: 'Queued' },
                        default: z.object({ message: z.string() }),
                    },
                },
            },
            method: 'get',
            path: '/jobs',
        });

        const app = new Hono().get(
            '/jobs',
            middleware!,
            (ctx) => {
                if (ctx.req.query('fail')) return ctx.json({ message: 1 }, 500);
                if (ctx.req.query('queue')) return ctx.json('queued', 202);
                return ctx.json('done');
            },
        );

        const warn = spyOn(logger, 'warn').mockImplementation(async () => {});
        try {
            expect(await (await app.request('/jobs')).json()).toBe('done');
            // Listed without a schema, so `default` does not apply.
            expect(await (await app.request('/jobs?queue=1')).json()).toBe('queued');
            expect(warn).not.toHaveBeenCalled();

            const failedResponse = await app.request('/jobs?fail=1');
            expect(failedResponse.status).toBe(500);
            expect(await failedResponse.json()).toEqual({ message: 1 });
            expect(warn.mock.calls).toEqual([['[Response validation] GET /jobs 500: body does not match schema\n✖ Invalid input: expected string, received number\n  → at message']]);
        } finally {
            warn.mockRestore();
        }
    },
);
