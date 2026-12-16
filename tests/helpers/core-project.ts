import { tmpdir } from 'node:os';

import { Path } from '@kikiutils/shared/classes/path';

const root = new Path(import.meta.dirname).parent.parent;

export async function createCoreProject() {
    const directory = await Path.mkdtempDisposable(new Path(tmpdir(), 'auto-hono.[test]-'));
    try {
        await root.join('src/core').cp(
            directory.join('src/core'),
            {
                filter: (path) => new Path(path).basename() !== '.generated',
                recursive: true,
            },
        );

        await directory.join('node_modules').symlinkTo(root.join('node_modules'), 'junction');
        return directory;
    } catch (error) {
        await directory.remove();
        throw error;
    }
}
