import { STATUS_CODES } from 'node:http';

import {
    openAPIRouteHandler,
    resolver,
} from 'hono-openapi';
import type {
    DescribeRouteOptions,
    GenerateSpecOptions,
} from 'hono-openapi';
import { objectEntries } from 'ts-extras';
import type { ExcludeStrict } from 'type-fest';
import * as z from 'zod';

import { honoApp } from '../app';
import type {
    RouteDocs,
    RouteDocsResponse,
    RouteMiddlewareResponses,
} from '../types/route';

type OpenApiMethod = ExcludeStrict<keyof NonNullable<GenerateSpecOptions['defaultOptions']>, 'ALL'>;

export interface OpenApiDocumentHandlerOptions extends Partial<GenerateSpecOptions> {
    /**
     * Method-specific `defaultOptions` replace these defaults. Route responses override defaults per status code.
     */
    defaultDocs?: RouteDocs;
}

// Constants
// hono-openapi applies `defaultOptions` by the route's own method (`ALL` only to routes registered with `all`).
const openApiMethods: OpenApiMethod[] = [
    'DELETE',
    'GET',
    'HEAD',
    'OPTIONS',
    'PATCH',
    'POST',
    'PUT',
    'TRACE',
];

// Functions
export function createOpenApiDocumentHandler({ defaultDocs, ...options }: OpenApiDocumentHandlerOptions = {}) {
    if (defaultDocs) {
        const defaultDescribeRouteOptions = routeDocsToDescribeRouteOptions(defaultDocs);
        options.defaultOptions = {
            ...Object.fromEntries(openApiMethods.map((method) => [
                method,
                defaultDescribeRouteOptions,
            ])),
            ...options.defaultOptions,
        };
    }

    return openAPIRouteHandler(honoApp, options);
}

export function mergeRouteDocsResponses(docs: RouteDocs, middlewareResponses: RouteMiddlewareResponses): RouteDocs {
    const responses = { ...docs.responses };
    for (const [status, schema] of objectEntries(middlewareResponses)) {
        const rawResponse = responses[status];
        const response = rawResponse && normalizeRouteDocsResponse(rawResponse);
        responses[status] = {
            ...response,
            schema: response?.schema ? mergeSchemas(response.schema, schema) : schema,
        };
    }

    return {
        ...docs,
        responses,
    };
}

// `z.xor` emits `oneOf`, which openapi-generator turns into a union type; the `anyOf` of `z.union` becomes one merged type.
// Flattened to drop options both sides share, since `oneOf` requires exactly one match.
function mergeSchemas(...schemas: z.ZodType[]) {
    const options = new Set(schemas.flatMap((schema) => schema instanceof z.ZodUnion ? schema.options as z.ZodType[] : schema));
    return options.size === 1 ? schemas[0]! : z.xor([...options]);
}

export function normalizeRouteDocsResponse(response: RouteDocsResponse | z.ZodType): RouteDocsResponse {
    return response instanceof z.ZodType ? { schema: response } : response;
}

export function routeDocsToDescribeRouteOptions({ responses, ...options }: RouteDocs): DescribeRouteOptions {
    if (!responses) return options;
    const describeRouteResponses: NonNullable<DescribeRouteOptions['responses']> = {};
    for (const [status, rawResponse] of objectEntries(responses)) {
        if (!rawResponse) continue;
        const response = normalizeRouteDocsResponse(rawResponse);
        describeRouteResponses[status] = {
            ...response.schema && { content: { [response.contentType ?? 'application/json']: { schema: resolver(response.schema) } } },
            description: response.description ?? STATUS_CODES[status] ?? 'Response',
        };
    }

    return {
        ...options,
        responses: describeRouteResponses,
    };
}
