import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
const CREATION_ASSETS=JSON.parse(await readFile(new URL('./Candidate Assets.json',import.meta.url),'utf8'));
// This harness uses the exact uploaded asset handler with synthetic session status.
// No real account, production session, database, credential, or external request.
const active=async req=>req.headers.get('cookie')==='qa_session=synthetic';
async function serveCreationAsset(req,env,path){if(req.method!=="GET"&&req.method!=="HEAD")return new Response("Method not allowed",{status:405,headers:{"Cache-Control":"no-store"}});if(!await active(req,env))return new Response("Members sign-in required",{status:403,headers:{"Cache-Control":"no-store","Content-Type":"text/plain; charset=utf-8"}});let key=path.slice("/creations/".length);if(key.endsWith("/"))key+="index.html";if(!Object.prototype.hasOwnProperty.call(CREATION_ASSETS,key))return new Response("Not found",{status:404,headers:{"Cache-Control":"no-store"}});const ext=key.split(".").pop(),type=({html:"text/html; charset=utf-8",js:"application/javascript; charset=utf-8",css:"text/css; charset=utf-8",json:"application/json; charset=utf-8",txt:"text/plain; charset=utf-8",srt:"text/plain; charset=utf-8",vtt:"text/vtt; charset=utf-8",svg:"image/svg+xml"})[ext]||"text/plain; charset=utf-8";return new Response(req.method==="HEAD"?null:CREATION_ASSETS[key],{headers:{"Content-Type":type,"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","X-Frame-Options":"DENY","Referrer-Policy":"no-referrer","Content-Security-Policy":"default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; frame-src 'self' blob:; font-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'","Strict-Transport-Security":"max-age=31536000"}});}
const server=createServer(async(req,res)=>{try{const request=new Request('http://127.0.0.1:8391'+req.url,{method:req.method,headers:req.headers});const response=await serveCreationAsset(request,{},new URL(request.url).pathname);res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));}catch(e){res.writeHead(500);res.end(String(e));}});
await new Promise(resolve=>server.listen(8391,'127.0.0.1',resolve));
const origin='http://127.0.0.1:8391';const browser=await chromium.launch({headless:true});
const reports=[];
try{
for(const [key] of Object.entries(CREATION_ASSETS)){const r=await fetch(origin+'/creations/'+key);assert.equal(r.status,403,key+' anonymous');const a=await fetch(origin+'/creations/'+key,{headers:{cookie:'qa_session=synthetic'}});assert.equal(a.status,200,key+' member');assert.ok(Buffer.from(await a.arrayBuffer()).equals(Buffer.from(CREATION_ASSETS[key],'utf8')),key+' bytes (including BOM)');}
for(const key of Object.keys(CREATION_ASSETS).filter(k=>/^[^/]+\/index\.html$/.test(k))){
 const app=key.split('/')[0];const ctx=await browser.newContext({viewport:{width:390,height:844}});
 await ctx.addCookies([{name:'qa_session',value:'synthetic',url:origin}]);
 const page=await ctx.newPage();const errors=[],failed=[],outbound=[];
 page.on('pageerror',e=>errors.push(String(e)));
 page.on('response',r=>{if(r.status()>=400)failed.push(r.status()+' '+r.url());});
 page.on('requestfailed',r=>failed.push(r.failure()?.errorText+' '+r.url()));
 await page.route('**/*',route=>{const url=route.request().url();if(url.startsWith(origin+'/')||url.startsWith('data:')||url.startsWith('blob:'))return route.continue();outbound.push(url);return route.abort();});
 const response=await page.goto(origin+'/creations/'+app+'/',{waitUntil:'load'});await page.waitForTimeout(500);
 const report={app,status:response?.status(),title:await page.title(),bodyLength:(await page.locator('body').innerText()).length,errors,failed,outbound};
 reports.push(report);console.log(JSON.stringify(report));await ctx.close();
}
assert.equal(reports.length,8);
assert.ok(reports.every(x=>x.status===200&&x.bodyLength>40&&x.errors.length===0&&x.failed.length===0&&x.outbound.length===0),'Browser startup failure; see per-app evidence');
console.log('PASS: all 78 anonymous denies, exact authenticated bytes and eight mobile browser startups. Mocked member session only; no real login or deployment claimed.');
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
