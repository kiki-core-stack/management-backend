import type { MiddlewareHandler } from 'hono';
import { describeRoute } from 'hono-openapi';

import { honoApp } from '../../app';
import { routeMetaSymbol } from '../../constants/route';
import type {
    RegisteredRoute,
    RouteHandlers,
    RouteMiddlewareHandler,
    RouteMiddlewareOptions,
    RouteModuleEntry,
} from '../../types/route';
import {
    mergeRouteDocsResponses,
    routeDocsToDescribeRouteOptions,
} from '../openapi';
import { createResponseValidationMiddleware } from '../response-validation';

interface RouteMiddleware {
    handler: RouteMiddlewareHandler;
    isMatched: boolean;
    matches: (path: string) => boolean;
    pattern: string;
    responses: RouteMiddlewareOptions['responses'];
}

// Constants/Variables
let isRouteRegistrationStarted = false;
const routeKeyToFilePathMap = new Map<string, string>();
const registeredRoutes: RegisteredRoute[] = [];
const routeMiddlewares: RouteMiddleware[] = [];

// Functions
export const getRegisteredRoutes = (): readonly RegisteredRoute[] => registeredRoutes;
const isRouteHandlers = (value: unknown): value is RouteHandlers => Array.isArray(value) && routeMetaSymbol in value;

/**
 * Call once all file routes are registered: an unmatched pattern (typo, renamed route directory) would otherwise
 * silently skip its middleware, e.g. an auth check.
 */
export function assertRouteMiddlewaresMatched() {
    const unmatchedPatterns = routeMiddlewares.filter(({ isMatched }) => !isMatched).map(({ pattern }) => pattern);
    if (unmatchedPatterns.length) throw new Error(`Route middleware patterns matched no routes: ${unmatchedPatterns.join(', ')}`);
}

export function registerRoute(entry: RouteModuleEntry) {
    isRouteRegistrationStarted = true;
    const handlers = entry.module.default;
    if (!isRouteHandlers(handlers)) {
        throw new Error(`Route at ${entry.filePath} must default export the result of defineRoute(...)(...)`);
    }

    // Param names don't affect matching, so `/users/:id` and `/users/:slug` are the same route.
    const routeKey = `${entry.method} ${entry.path.replaceAll(/\/:[^/{}?]+/g, '/:')}`;
    const registeredFilePath = routeKeyToFilePathMap.get(routeKey);
    if (registeredFilePath) {
        throw new Error(`Duplicate route ${entry.method.toUpperCase()} ${entry.path} at ${entry.filePath}, already registered by ${registeredFilePath}`);
    }

    const route: RegisteredRoute = {
        filePath: entry.filePath,
        meta: handlers[routeMetaSymbol],
        method: entry.method,
        path: entry.path,
    };

    const chain: MiddlewareHandler[] = [
        async (ctx, next) => {
            ctx.set('route', route);
            await next();
        },
    ];

    const middlewareHandlers: MiddlewareHandler[] = [];
    for (const routeMiddleware of routeMiddlewares) {
        if (!routeMiddleware.matches(route.path)) continue;
        routeMiddleware.isMatched = true;
        middlewareHandlers.push(async (ctx, next) => await routeMiddleware.handler(ctx, route, next));
        if (route.meta.docs && routeMiddleware.responses) {
            route.meta = {
                ...route.meta,
                docs: mergeRouteDocsResponses(route.meta.docs, routeMiddleware.responses(route)),
            };
        }
    }

    if (route.meta.docs) chain.push(describeRoute(routeDocsToDescribeRouteOptions(route.meta.docs)));
    const responseValidationMiddleware = createResponseValidationMiddleware(route);
    if (responseValidationMiddleware) chain.push(responseValidationMiddleware);

    honoApp.on(route.method, [route.path], ...chain, ...middlewareHandlers, ...handlers as MiddlewareHandler[]);
    routeKeyToFilePathMap.set(routeKey, entry.filePath);
    registeredRoutes.push(route);
}

export function registerRoutes(entries: RouteModuleEntry[]) {
    for (const entry of entries) registerRoute(entry);
    assertRouteMiddlewaresMatched();
}

/**
 * Register middleware before the first file route. Patterns match route definitions at registration time.
 */
export function useRouteMiddleware(
    pattern: string,
    handler: RouteMiddlewareHandler,
    options?: RouteMiddlewareOptions,
) {
    if (isRouteRegistrationStarted) throw new Error('Route middlewares must be registered before routes are loaded');
    const prefix = pattern.endsWith('/*') ? pattern.slice(0, -2) : undefined;
    if (!pattern.startsWith('/') || (prefix ?? pattern).includes('*')) {
        throw new Error(`Invalid route middleware pattern: ${pattern}`);
    }

    routeMiddlewares.push({
        handler,
        isMatched: false,
        matches: prefix === undefined
            ? (path) => path === pattern
            : (path) => path === prefix || path.startsWith(`${prefix}/`),
        pattern,
        responses: options?.responses,
    });
}
