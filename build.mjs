import { cp, mkdir, rm } from 'node:fs/promises';
await rm('dist', { recursive: true, force: true });
await mkdir('dist', { recursive: true });
await cp('www', 'dist', { recursive: true });
console.log('PARTNER CAPITAL web build ready in dist/');
