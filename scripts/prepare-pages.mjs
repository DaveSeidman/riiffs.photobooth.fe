import {copyFile,mkdir} from 'node:fs/promises';

// GitHub Pages needs a real index at the branded URL. Both entries share the
// same absolute Vite asset paths, so the custom-domain root also stays usable.
await mkdir('dist/riiffs',{recursive:true});
await copyFile('dist/index.html','dist/riiffs/index.html');
