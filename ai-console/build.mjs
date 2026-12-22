import {build} from 'vite'
import {build as bundle} from 'esbuild'
import {fileURLToPath} from 'node:url'
import fs from 'node:fs'
const {output}=await build({build:{write:false,rollupOptions:{output:{inlineDynamicImports:true}}}})
const html=fs.readFileSync('index.html','utf8').replace('<script type="module" src="/src.tsx"></script>',()=>'<style>'+output.find(f=>f.fileName.endsWith('.css')).source+'</style><script type="module">'+output.find(f=>f.type==='chunk').code.replaceAll('</script>', '<\\/script>')+'</script>')
fs.writeFileSync('preview.html',html)
if(process.argv.includes('--core')){
 const core=new URL('../apps/core-app/',import.meta.url)
 fs.writeFileSync(new URL('client/pages/prism/console.txt',core),html)
 // The server recognises packages with the same rules as the page.
 await bundle({entryPoints:['server-zip.mjs'],bundle:true,platform:'node',format:'esm',external:['yaml'],outfile:fileURLToPath(new URL('server/routes/prism-zip.mjs',core))})
}
