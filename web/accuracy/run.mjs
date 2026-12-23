// Measures the message check on a private table. Usage: npm run accuracy -- [table.csv]
import { fileURLToPath } from 'node:url';
import { runnerImport } from 'vite';

const { module } = await runnerImport(fileURLToPath(new URL('./main.ts', import.meta.url)), {
  configFile: false,
  logLevel: 'error',
});
const project = fileURLToPath(new URL('../../', import.meta.url));
process.exitCode = module.main(process.argv[2], process.env.INIT_CWD ?? process.cwd(), project);
