import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const options = process.argv.slice(2);
const directories = ['src', 'examples', 'test'];
// Report, cache and other custom CLI options apply to one invocation over the whole tree.
const batches = options.every(option => option === '--fix')
    ? [
          ...directories.map(directory => [directory]),
          ['.', ...directories.flatMap(directory => ['--ignore-pattern', `${directory}/**`])]
      ]
    : [['.']];

let exitCode = 0;
for (const batch of batches) {
    const result = spawnSync(
        process.execPath,
        ['node_modules/eslint/bin/eslint.js', ...batch, '--max-warnings', '0', ...options],
        { cwd: root, stdio: 'inherit' }
    );
    if (result.error) throw result.error;
    if (result.status === null) {
        throw new Error(`ESLint on ${batch.join(' ')} terminated with ${String(result.signal)}`);
    }
    exitCode = Math.max(exitCode, result.status);
}
process.exitCode = exitCode;
