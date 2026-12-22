// Rasterises the brand SVGs: a contact sheet for review, plus the favicon.ico and the shared-link PNG.
import {chromium} from 'playwright'
import fs from 'node:fs'
const dir='../apps/core-app/public/assets/'
const svg=n=>'data:image/svg+xml;base64,'+fs.readFileSync(dir+n).toString('base64')
const b=await chromium.launch({channel:'chrome'})
try{
 const p=await b.newPage({viewport:{width:760,height:300}})
 const source=process.argv[2]
 await p.setContent('<body style="margin:0;display:flex;font:12px sans-serif"><div style="padding:24px;background:#fff"><img height=32 src="'+svg('prism-logo.svg')+'"><br><br><img height=36 src="'+svg('prism-mark.svg')+'"> <img height=16 src="'+svg('prism-mark.svg')+'"></div><div style="padding:24px;background:#111"><img height=32 src="'+svg('prism-logo-dark.svg')+'"><br><br><img height=36 src="'+svg('prism-mark-dark.svg')+'"></div><img height=240 src="'+svg('prism-mark.svg')+'">'+(source?'<img height=240 src="data:image/png;base64,'+fs.readFileSync(source).toString('base64')+'">':''))
 await p.waitForTimeout(300)
 await p.screenshot({path:'brand-sheet.png'})
 const shot=async(size,bg)=>{
  await p.setViewportSize({width:size,height:size})
  await p.setContent('<body style="margin:0;background:'+(bg||'transparent')+'"><img style="display:block" width='+size+' height='+size+' src="'+svg('prism-mark.svg')+'">')
  await p.waitForTimeout(150)
  return p.screenshot({omitBackground:!bg})
 }
 const icons=[]
 for(const s of [16,32,48])icons.push([s,await shot(s)])
 const head=Buffer.alloc(6+16*icons.length)
 head.writeUInt16LE(1,2);head.writeUInt16LE(icons.length,4)
 let at=head.length
 icons.forEach(([s,png],i)=>{const o=6+16*i;head[o]=s;head[o+1]=s;head.writeUInt16LE(1,o+4);head.writeUInt16LE(32,o+6);head.writeUInt32LE(png.length,o+8);head.writeUInt32LE(at,o+12);at+=png.length})
 fs.writeFileSync(dir+'favicon.ico',Buffer.concat([head,...icons.map(i=>i[1])]))
 fs.writeFileSync(dir+'prism-share.png',await shot(512,'#fff'))
}finally{await b.close()}
