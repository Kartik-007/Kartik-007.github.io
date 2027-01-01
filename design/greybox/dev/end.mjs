// Plays the ending with real clicks and checks that the last card shows and its buttons work: node dev/end.mjs /abs/page.html /out/dir
import { createRequire } from 'node:module'
const { chromium } = createRequire('/Users/kartikmehra/Developer/wardex/app/node_modules/')('playwright'),[f,out]=process.argv.slice(2),b=await chromium.launch({channel:'chrome',args:['--use-angle=metal','--enable-gpu']}),p=await b.newPage({viewport:{width:1400,height:800}})
p.on('pageerror',e=>console.log('ERR',e.message))
await p.goto('file://'+f);await p.waitForFunction(()=>window.film?.ready&&film.warm.done,null,{timeout:90000});await p.evaluate(()=>film.jump('home'));await p.waitForFunction(()=>film.now==='home')
for(let i=0;i<60;i++){await p.mouse.click(700,400);await p.waitForTimeout(1000);if(await p.evaluate(()=>!document.querySelector('#end').hidden&&!document.querySelector('#end .last').hidden))break}
await p.waitForTimeout(5000); await p.screenshot({path:out+'/realend.png'})
console.log(await p.evaluate(()=>{const e=document.querySelector('#e-facts'),r=e.getBoundingClientRect(),t=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return [innerHeight,r.x,r.y,r.width,t?.outerHTML.slice(0,120)]}))
const c=async s=>{const r=await p.evaluate(s=>{const r=document.querySelector(s).getBoundingClientRect();return[r.x+r.width/2,r.y+r.height/2]},s);await p.mouse.click(...r);await p.waitForTimeout(900)}
await c('#e-facts');console.log('facts open',await p.evaluate(()=>!document.querySelector('#facts').hidden));await c('#f-close');console.log('closed',await p.evaluate(()=>document.querySelector('#facts').hidden));await c('#again');await p.waitForTimeout(2000);console.log('again',await p.evaluate(()=>film.now))
await b.close()
