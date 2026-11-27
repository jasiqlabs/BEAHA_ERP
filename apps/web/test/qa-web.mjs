import {createServer} from 'vite';
import {fileURLToPath} from 'node:url';
const server=await createServer({root:fileURLToPath(new URL('../',import.meta.url)),configFile:fileURLToPath(new URL('./qa-vite.config.mjs',import.meta.url))});
await server.listen();
server.printUrls();
