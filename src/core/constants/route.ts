// No 'head': Hono answers HEAD by dispatching GET, so a HEAD route would never run.
export const allowedRouteHttpMethods = [
    'delete',
    'get',
    'options',
    'patch',
    'post',
    'put',
] as const;

export const routeMetaSymbol = Symbol('routeMeta');
