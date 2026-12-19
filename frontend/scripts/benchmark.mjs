/* global URL, window, HTMLCanvasElement, requestAnimationFrame, document, performance, devicePixelRatio */
import console from 'node:console'
import {setTimeout} from 'node:timers'
import {chromium} from '@playwright/test'
import {writeFileSync} from 'node:fs'
import process from 'node:process'
import {Buffer} from 'node:buffer'

const soak = process.argv.includes('--soak')
const baseURL = process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:4173'
const browser = await chromium.launch({channel:'chrome',args:['--enable-gpu', ...(process.platform==='win32'?['--use-angle=d3d11']:[])]})
const log = {browser:browser.version(), start:new Date(), rows:[],errors:[]}
const save = () => writeFileSync(soak?'soak.log':'matrix.log',JSON.stringify(log,null,2))
const delay = ms => new Promise(r=>setTimeout(r,ms))
function instrument(){
  performance.setResourceTimingBufferSize(12000)
  let stamp=0
  function tick(time){stamp=time;requestAnimationFrame(tick)}
  requestAnimationFrame(tick)
  const bench=window.bench={enabled:false,frames:[],lost:0}
  const context=HTMLCanvasElement.prototype.getContext
  HTMLCanvasElement.prototype.getContext=function(type,...args){
    const gl=context.call(this,type,...args)
    if(type==='webgl2'&&gl&&!this.measured){
      this.measured=true
      this.addEventListener('webglcontextlost',()=>bench.lost++)
      const clear=gl.clear
      gl.clear=function(...args){
        if(bench.enabled&&stamp&&bench.frames.at(-1)!==stamp&&this.canvas.isConnected)bench.frames.push(stamp)
        return clear.apply(this,args)
      }
    }
    return gl
  }
}
function measure(frames) {
  if(frames.length<2)throw Error('No rendered frames')
  const ms=frames.slice(1).map((v,i)=>v-frames[i]).sort((a,b)=>a-b)
  const pct=p=>+ms[Math.ceil(p*ms.length)-1].toFixed(2)
  const elapsed=(frames.at(-1)-frames[0])/1000
  return {frames:frames.length,seconds:+elapsed.toFixed(2),fps:+(ms.length/elapsed).toFixed(2),p50:pct(.5),p95:pct(.95),p99:pct(.99),max:pct(1),over100:ms.filter(x=>x>100).length}
}
async function run(width,height,quality) {
  const page=await browser.newPage({baseURL,viewport:{width,height},deviceScaleFactor:1})
  const cdp=await page.context().newCDPSession(page)
  page.setDefaultTimeout(60000)
  page.on('pageerror',err=>log.errors.push(err.message))
  page.on('console',msg=>{if(msg.type()==='error'||/GL_INVALID|WebGL:|shader compilation failed/i.test(msg.text()))log.errors.push(msg.text())})
  await page.addInitScript(instrument)
  // Never run benchmark navigation against the public street tile service.
  const tile = await page.evaluate(()=>{
    const c=document.createElement('canvas')
    c.width=c.height=256
    const ctx=c.getContext('2d')
    ctx.fillStyle='#acafaa'
    ctx.fillRect(0,0,256,256)
    return c.toDataURL().split(',')[1]
  })
  await page.route('https://tile.openstreetmap.org/**',route=>route.fulfill({contentType:'image/png',body:Buffer.from(tile,'base64')}))
  await page.goto('/settings')
  await page.getByLabel('Graphics quality').selectOption({label:quality})
  await page.getByLabel('Developer performance overlay').check()
  await page.goto('/workspace/demo')
  const button=name=>page.getByRole('button',{name,exact:true})
  await button('Explore Patia in 3D').click()
  await page.waitForFunction(()=>document.querySelector('.map')?.dataset.renderer==='streamed')
  await button('Live City controls').click()
  await page.getByLabel('Enable traffic').check()
  await page.waitForFunction(()=>document.querySelector('.map')?.dataset.vehicles==='50'&&document.querySelector('.map')?.dataset.urban==='ready')
  const canvas=page.locator('.canvasHost canvas')
  const box=await canvas.boundingBox()
  const x=box.x+box.width/2, y=box.y+box.height/2
  const row={width,height,quality,samples:[],phases:{}}
  log.rows.push(row)
  row.device=await canvas.evaluate(c=>{
    const gl=c.getContext('webgl2'),ext=gl.getExtension('WEBGL_debug_renderer_info')
    return {renderer:ext&&gl.getParameter(ext.UNMASKED_RENDERER_WEBGL),dpr:devicePixelRatio,css:[c.clientWidth,c.clientHeight],buffer:[c.width,c.height],maxSamples:gl.getParameter(gl.MAX_SAMPLES)}
  })
  console.log(row.device,quality)
  const heap=async()=>{
    await cdp.send('HeapProfiler.collectGarbage')
    return +((await cdp.send('Runtime.getHeapUsage')).usedSize/1048576).toFixed(2)
  }
  async function sample(){
    const result=await page.evaluate(()=>{
      const map=document.querySelector('.map'), cs=map.querySelectorAll('.canvasHost canvas')
      const gl=cs[0].getContext('webgl2')
      const loading=performance.getEntriesByType('resource').filter(r=>new URL(r.name).pathname.endsWith('.b3dm'))
      return {t:Math.round(performance.now()/1000),frames:window.bench.frames.length,canvases:cs.length,gl:gl.getError(),lost:window.bench.lost,
        vehicles:+map.dataset.vehicles,tiles:+map.dataset.loadedTiles,features:+map.dataset.tileFeatures,requests:loading.length,maxTile:Math.round(Math.max(0,...loading.map(r=>r.duration))),clock:document.querySelector('[data-testid=traffic-clock]')?.textContent}
    })
    result.heap=+((await cdp.send('Runtime.getHeapUsage')).usedSize/1048576).toFixed(2)
    row.samples.push(result)
    save()
    if(result.gl||result.lost||result.canvases!==1||result.vehicles!==50)throw Error(JSON.stringify(result))
    if(soak) console.log(result.t,result.frames,result.heap,result.clock)
  }
  const preset=async(label)=>{
    await page.getByLabel('Camera preset').selectOption({label})
    await delay(2900)
  }
  async function gesture(mode,duration) {
    const button=mode==='zoom'?'right':'left'
    await page.mouse.move(x,y)
    if(mode==='rotation')await page.keyboard.down('Control')
    await page.mouse.down({button})
    const start=Date.now()
    while(Date.now()-start<duration){
      const angle=(Date.now()-start)/duration*2*Math.PI
      await page.mouse.move(x+(mode==='zoom'?0:46)*Math.sin(angle),y+(mode==='zoom'?27:11)*Math.sin(angle))
      await delay(55)
    }
    await page.mouse.move(x+8,y+3)
    await page.mouse.up({button})
    if(mode==='rotation')await page.keyboard.up('Control')
  }
  await preset('Architectural View')
  row.before=await heap()
  await sample()
  const begin=()=>page.evaluate(()=>{window.bench.frames=[];window.bench.enabled=true})
  const end=()=>page.evaluate(()=>{window.bench.enabled=false;return window.bench.frames})
  if(soak) {
    await begin()
    const start=Date.now()
    let i=0
    while(Date.now()-start<901000){
      await gesture(['rotation','pan','zoom'][i%3],4600)
      if(++i%6===0){
        await sample()
        await preset(i%24===18?'Street Perspective':'Architectural View')
      }
    }
    row.overall=measure(await end())
    row.wallSeconds=(Date.now()-start)/1000
  } else {
    const all=[]
    for(const mode of ['zoom','rotation','pan','street']){
      await preset(mode==='street'?'Street Perspective':'Architectural View')
      await begin()
      await gesture(mode==='street'?'rotation':mode,5200)
      const frames=await end()
      row.phases[mode]=measure(frames)
      const offset=(all.at(-1)??0)-frames[0]
      all.push(...frames.slice(all.length?1:0).map(time=>time+offset))
      await sample()
    }
    row.overall=measure(all)
  }
  await sample()
  row.after=await heap()
  console.log(width,height,quality,row.overall,row.before,row.after)
  await page.close()
  save()
}
try {
  if(soak)await run(1920,1080,'Balanced')
  else for(const [width,height] of [[1366,768],[1920,1080]])for(const quality of ['Low','Balanced','High'])await run(width,height,quality)
}finally{
  save()
  await browser.close()
}
