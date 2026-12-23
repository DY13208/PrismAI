import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'

export async function openPreview(page){
 if(!process.argv.includes('--http')) return page.goto(pathToFileURL('preview.html').href)
 // Serve the local build under a non-loopback HTTP origin so Chrome omits Web Crypto.
 await page.route('http://nas.test/**',r=>r.fulfill({path:'preview.html',contentType:'text/html'}))
 await page.goto('http://nas.test/')
 assert(await page.evaluate(()=>!isSecureContext && !crypto.subtle))
}
