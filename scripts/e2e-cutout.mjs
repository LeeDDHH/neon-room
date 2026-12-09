// 자동 누끼 e2e 확인: 빌드한 앱(dist/)을 실제 헤드리스 브라우저에서 조작한다.
//
// 단위 테스트와 따로 두는 이유:
//   tests/segmenter.test.mjs는 가짜 Worker를 쓰므로 worker를 유지·폐기하는 판단만 확인하고,
//   다음 경로는 전혀 거치지 않는다.
//   - dist/assets/ 안에서 번들된 segment-worker.js의 URL이 풀리는지
//   - staticimgly.com에서 모델과 WASM을 받아 오는지
//   - ONNX 추론이 실제로 도는지
//   - 나온 마스크를 app.js가 화면에 반영하는지
//   이 스크립트는 그 경로 전체를 실제로 통과시킨다.
//
// 여기서 확인하지 않는 것:
//   - 누끼 품질(입력이 단순한 도형이라 "마스크가 나왔다"는 것만 본다)
//   - 60초 타임아웃(단위 테스트에서 가짜 타이머로 확인한다)
//
// 실행: `npm run e2e:cutout`(먼저 빌드한다). 네트워크가 필요해서 CI에서는 돌리지 않는다.
// 기대와 다른 단계가 있거나 페이지에 에러가 기록되면 exit 1로 끝난다.
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {extname,join,normalize} from 'node:path';
import {chromium} from 'playwright-core';

// --- dist/를 빈 로컬 포트에서 제공하는 정적 서버 ----------------------------------------------------
// 모듈 스크립트는 JavaScript MIME 타입으로 받아야 해서 file://로는 페이지를 열 수 없다.
const root=new URL('../dist/',import.meta.url).pathname;
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.json':'application/json','.txt':'text/plain; charset=utf-8','.png':'image/png','.zip':'application/zip'};
const server=createServer(async(req,res)=>{
 // 앞에 붙은 ../를 지워서 요청이 dist/ 밖의 파일을 읽지 못하게 한다.
 const path=normalize(decodeURIComponent(new URL(req.url,'http://x').pathname)).replace(/^(\.\.[/\\])+/,'');
 const file=join(root,path.endsWith('/')?path+'index.html':path);
 try{const body=await readFile(file);res.writeHead(200,{'content-type':types[extname(file)]||'application/octet-stream'});res.end(body);}
 catch{res.writeHead(404);res.end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const url=`http://127.0.0.1:${server.address().port}/`;

// --- 브라우저 ------------------------------------------------------------------------------------
// 설치된 Google Chrome을 먼저 쓰고, 없으면 Playwright의 Chromium을 쓴다(준비 방법은 README).
async function launch(){
 try{return await chromium.launch({channel:'chrome',headless:true});}
 catch(chromeError){
  try{return await chromium.launch({headless:true});}
  catch{throw new Error(`브라우저를 찾지 못했습니다. Google Chrome을 설치하거나 \`npx playwright-core install chromium\`을 실행하세요.\n${chromeError.message.split('\n')[0]}`);}
 }
}

const results=[];let failed=false;
const browser=await launch();
try{
 const page=await browser.newPage();
 // 실행 내내 모으는 신호: 페이지 에러, 콘솔 에러, 페이지가 만든 모든 Worker.
 // worker 재사용은 Worker 수로 확인한다. 재사용하면 새 Worker가 생기지 않는다.
 const errors=[];let workers=0;
 page.on('pageerror',error=>errors.push(`pageerror: ${error.message}`));
 page.on('console',message=>{if(message.type()==='error')errors.push(`console: ${message.text()}`);});
 page.on('worker',()=>workers++);
 await page.goto(url);
 // 페이지는 번역이 적용될 때까지 화면을 숨긴다(html.i18n-pending).
 await page.waitForFunction(()=>!document.documentElement.classList.contains('i18n-pending'));

 // --- 테스트 이미지 --------------------------------------------------------------------------------
 // 페이지 안에서 그린 불투명 PNG: 단색 배경 위에 머리와 몸통.
 // 투명한 영역이 없어서 앱이 기존 알파 채널을 쓸 수 없으므로, 업로드할 때마다 자동 누끼를 거친다.
 const base64=await page.evaluate(async()=>{
  const canvas=new OffscreenCanvas(400,500),ctx=canvas.getContext('2d');
  ctx.fillStyle='#8ab';ctx.fillRect(0,0,400,500);ctx.fillStyle='#c96';ctx.beginPath();ctx.arc(200,150,70,0,Math.PI*2);ctx.fill();ctx.fillStyle='#235';ctx.fillRect(110,230,180,270);
  const bytes=new Uint8Array(await(await canvas.convertToBlob({type:'image/png'})).arrayBuffer());
  let binary='';for(const byte of bytes)binary+=String.fromCharCode(byte);return btoa(binary);
 });
 const image=name=>({name,mimeType:'image/png',buffer:Buffer.from(base64,'base64')});

 // --- 단계 실행기 ---------------------------------------------------------------------------------
 // #processing은 누끼 중에 보이는 오버레이다. 작업이 어떻게 끝나든 다시 숨겨진다.
 const processing=()=>page.$eval('#processing',el=>!el.classList.contains('hidden'));
 async function untilProcessingStarts(){await page.waitForFunction(()=>!document.getElementById('processing').classList.contains('hidden'),null,{timeout:10_000});}
 async function untilIdle(){await page.waitForFunction(()=>document.getElementById('processing').classList.contains('hidden'),null,{timeout:90_000});}
 // 사용자 조작 하나를 실행하고, 누끼가 끝날 때까지 기다린 뒤, 화면 상태를 `expected`와 비교한다.
 // 비교 항목(모두 표시 언어와 상관없음):
 //   status  - app.js가 #status에 남긴 번역 키(setText가 data-i18n에 저장한다).
 //             성공하면 statusSegmented, 취소하면 statusCancelled.
 //   workers - 페이지를 연 뒤 만들어진 Worker 수(단계별이 아니라 누적).
 //   source  - #source-name에 표시된 파일명. 결과가 어느 이미지의 것인지 구분한다.
 async function step(name,action,expected){
  const started=Date.now();
  await action();
  await untilIdle();
  const actual={status:await page.getAttribute('#status','data-i18n'),workers,source:await page.textContent('#source-name')};
  const mismatches=Object.entries(expected).filter(([key,value])=>actual[key]!==value).map(([key,value])=>`${key}: 기대 ${value}, 실제 ${actual[key]}`);
  if(mismatches.length)failed=true;
  results.push({단계:name,'시간(초)':((Date.now()-started)/1000).toFixed(1),상태:actual.status,worker:workers,결과:mismatches.length?'실패':'통과',상세:mismatches.join('; ')});
 }

 // --- 시나리오 ------------------------------------------------------------------------------------
 // 1. 새 페이지의 첫 누끼에서 worker를 만든다(캐시가 없으면 모델도 내려받는다).
 await step('1 업로드',async()=>{await page.setInputFiles('#file',image('a.png'));await untilProcessingStarts();},{status:'statusSegmented',workers:1,source:'a.png'});
 // 2. 성공한 뒤에는 worker를 유지하므로, 다시 실행해도 새 worker가 생기지 않는다.
 await step('2 배경 다시 제거 (worker 재사용)',async()=>{await page.click('#retry');await untilProcessingStarts();},{status:'statusSegmented',workers:1});
 // 3. 처리 중에 취소한다. 취소하면 worker를 폐기하지만, 아직 새로 만들지는 않으므로 수는 1 그대로다.
 //    취소하기 전에 이미 끝났다면 아무것도 취소하지 않은 것이라 이 단계가 증명하는 것이 없으므로 에러를 낸다.
 await step('3 1.5초 뒤 취소',async()=>{await page.click('#retry');await untilProcessingStarts();await page.waitForTimeout(1500);if(!await processing())throw new Error('취소하기 전에 누끼가 끝났습니다');await page.click('#cancel');},{status:'statusCancelled',workers:1});
 // 4. 3단계의 취소로 worker가 폐기됐으므로, 다음 실행은 새 worker를 만들어야 한다(1 → 2).
 await step('4 취소 뒤 다시 실행 (새 worker)',async()=>{await page.click('#retry');await untilProcessingStarts();},{status:'statusSegmented',workers:2});
 // 5. 처리 중에 다른 이미지를 고르면 앞 작업을 취소하고(worker 폐기), 새 이미지의 누끼를 새 worker로
 //    시작한다(2 → 3). 결과는 앞 작업이 아니라 b.png의 것이어야 한다.
 await step('5 처리 중 다른 이미지 업로드',async()=>{await page.click('#retry');await untilProcessingStarts();await page.waitForTimeout(1500);await page.setInputFiles('#file',image('b.png'));await page.waitForTimeout(300);},{status:'statusSegmented',workers:3,source:'b.png'});

 if(errors.length){failed=true;results.push({단계:'콘솔 에러',결과:'실패',상세:errors.join(' | ')});}
}catch(error){
 // 단계 안에서 예외가 나면(선택자 대기 시간 초과, "취소하기 전에 누끼가 끝났습니다") 남은 단계는 실행하지 않는다.
 failed=true;results.push({단계:'중단',결과:'실패',상세:error.message});
}finally{
 await browser.close();server.close();
}
console.table(results);
console.log(failed?'e2e:cutout 실패':'e2e:cutout 통과');
process.exit(failed?1:0);
