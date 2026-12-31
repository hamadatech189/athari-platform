import assert from 'node:assert/strict';
if(process.env.ATHARI_TEST_AUTH!=='1')throw Error('Explicit local fixture mode required');
const tasks=Array.from({length:80},(_,i)=>i%8===0?'http://localhost:3001/sign-in':'http://localhost:3000'+['/','/books','/lessons','/clips','/fatwas','/about','/login'][i%7]);
const results=[];let cursor=0;
await Promise.all(Array.from({length:8},async()=>{while(cursor<tasks.length){const url=tasks[cursor++];const start=performance.now();try{const response=await fetch(url,{signal:AbortSignal.timeout(20000)});await response.arrayBuffer();results.push({status:response.status,ms:performance.now()-start});}catch{results.push({status:0,ms:performance.now()-start});}}}));
const sorted=results.map(r=>r.ms).sort((a,b)=>a-b);const errors=results.filter(r=>r.status!==200).length;
console.log(JSON.stringify({requests:results.length,concurrency:8,errors,p50:Math.round(sorted[Math.floor((sorted.length-1)*.5)]),p95:Math.round(sorted[Math.floor((sorted.length-1)*.95)]),maximum:Math.round(sorted.at(-1))},null,2));assert.equal(errors,0);
