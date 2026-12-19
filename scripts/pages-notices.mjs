import { readFile, writeFile } from 'node:fs/promises';

// Preserve the notices included with the original static Pages release.
const packages = ['react', 'react-dom', 'scheduler', 'three', 'tailwindcss', 'vite'];
const notices = [];
for (const name of packages) {
  const dir = `node_modules/${name}`;
  const { version } = JSON.parse(await readFile(`${dir}/package.json`, 'utf8'));
  const file = name === 'vite' ? 'LICENSE.md' : 'LICENSE';
  const license = await readFile(`${dir}/${file}`, 'utf8');
  notices.push(`${name} ${version}\n${license.trim()}`);
}

await writeFile('dist/THIRD-PARTY-NOTICES.txt', notices.join('\n\n') + '\n');
