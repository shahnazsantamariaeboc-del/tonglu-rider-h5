'use strict'
// A synthetic cold-load check. This is a laboratory profile, not a physical handset measurement.
const fs=require('node:fs')
const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
const local=process.env.TONG_LU_URL || 'http://127.0.0.1:18070'
assert.match(local,/^http:\/\/127\.0\.0\.1:\d{1,5}$/)
const executablePath=process.env.TONG_LU_BROWSER || [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','/usr/bin/google-chrome','/usr/bin/chromium',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
].find(p=>fs.existsSync(p))
const data={network:'local synthetic profile',downMbit:4,upMbit:1,latencyMs:80,cpuFactor:3,readings:[]}
;(async()=>{
 const browser=await chromium.launch({executablePath,headless:true,args:['--disable-gpu','--disable-background-networking']})
 try{
   data.browser=browser.version()
   for(let r=1;r<=3;r++)for(const width of [375,390,414]){
     const ctx=await browser.newContext({viewport:{width,height:844},deviceScaleFactor:1,
         isMobile:true,hasTouch:true,locale:'zh-CN',serviceWorkers:'block'})
     try{
       const p=await ctx.newPage()
       const cd=await ctx.newCDPSession(p)
       await cd.send('Network.enable')
       await cd.send('Network.setCacheDisabled',{cacheDisabled:true})
       await cd.send('Network.emulateNetworkConditions',{offline:false,latency:data.latencyMs,
          downloadThroughput:data.downMbit*1e6/8,uploadThroughput:data.upMbit*1e6/8,connectionType:'cellular4g'})
       await cd.send('Emulation.setCPUThrottlingRate',{rate:data.cpuFactor})
       let external=0
       p.on('request',r=>{if(!r.url().startsWith(local+'/'))external++})
       await p.addInitScript(()=>{
         window.lab={lcp:null,ready:null}
         new PerformanceObserver(rows=>{
           for(const i of rows.getEntries())window.lab.lcp=i.startTime
         }).observe({type:'largest-contentful-paint',buffered:true})
         new MutationObserver((_,observer)=>{
           if(document.querySelector('h1') && document.querySelector('input[type=checkbox]') && document.querySelector('.ai')){
             observer.disconnect()
             requestAnimationFrame(()=>requestAnimationFrame(()=>{window.lab.ready=performance.now()}))
           }
         }).observe(document,{childList:true,subtree:true})
       })
       await p.goto(local+'/?source_channel=qr',{waitUntil:'load'})
       await p.waitForFunction(()=>window.lab.ready&&window.lab.lcp)
       await p.waitForTimeout(600)
       const reading=await p.evaluate(()=>{
         const nav=performance.getEntriesByType('navigation')[0]
         const assets=performance.getEntriesByType('resource')
         return {ready:Math.ceil(window.lab.ready),lcp:Math.ceil(window.lab.lcp),
           bytes:nav.transferSize+assets.reduce((n,o)=>n+o.transferSize,0)}
       })
       assert.equal(external,0)
       data.readings.push({r,width,...reading})
     }finally{await ctx.close()}
   }
   data.under2s=data.readings.filter(x=>x.lcp<2000&&x.ready<2000).length
   console.log(JSON.stringify(data))
 }finally{await browser.close()}
})().catch(e=>{console.error(e.name,e.message);process.exitCode=1})
