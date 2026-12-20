'use strict'
/*
 * Only exercise synthetic localhost data. Browser contexts are temporary.
 * npm test verifies the bundle, runs API tests and checks the actual UI.
 * TONG_LU_URL may point to this checkout's local Docker Compose service.
 */
const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')
const {spawn, spawnSync} = require('node:child_process')
const {once} = require('node:events')
const {setTimeout: delay} = require('node:timers/promises')
const {chromium} = require('playwright-core')
const {createHash} = require('node:crypto')
const root=path.join(__dirname,'..')
process.chdir(root)
const onWindows=process.platform==='win32'
const py=process.env.PYTHON || (onWindows?'py':'python3')
const flags=onWindows && py==='py'?['-3','-B']:['-B']
const out=process.env.TONG_LU_CHECKS ? path.resolve(process.env.TONG_LU_CHECKS) : ''
if(out)fs.mkdirSync(out,{recursive:true})
const browsers=onWindows?[
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe'
]:['/usr/bin/google-chrome','/usr/bin/chromium','/usr/bin/chromium-browser',
   '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
   '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge']
const bin=process.env.TONG_LU_BROWSER || browsers.find(p=>fs.existsSync(p))
const report={browser:'',offlineMs:0,pages:[],flows:[],artifacts:[],network:'loopback',external:0}
let server, browser
function run(exe,args){
  const r=spawnSync(exe,args,{windowsHide:true,stdio:'inherit'})
  if(r.error)throw r.error
  assert.equal(r.status,0,'Subtask failed')
}
async function start(){
  const fixed=process.env.TONG_LU_URL
  if(fixed) {
    assert.match(fixed,/^http:\/\/127\.0\.0\.1:\d{1,5}$/)
    return fixed
  }
  const code=[
    'import sys',
    'sys.path.insert(0,"mock")',
    'from server import DemoServer',
    'with DemoServer("127.0.0.1",0) as srv:',
    ' print(srv.server_address[1],flush=True)',
    ' srv.serve_forever()'
  ].join('\n')
  server=spawn(py,[...flags,'-c',code],{windowsHide:true,stdio:['ignore','pipe','inherit']})
  const port=await new Promise((resolve,reject)=>{
    const guard=setTimeout(()=>reject(Error('Local API did not start')),12000)
    server.on('error',e=>{clearTimeout(guard);reject(e)})
    server.once('exit',()=>{clearTimeout(guard);reject(Error('API exited'))})
    server.stdout.once('data',chunk=>{clearTimeout(guard);resolve(chunk.toString().trim())})
  })
  assert.match(port,/^\d{1,5}$/)
  return 'http://127.0.0.1:'+port
}
const steps=['1998-05','云杉街道','全职','已有电动车','本周可到岗','做过配送','已持有']
async function exercise(base,width,font,kind='standard'){
  const full=kind==='full',minor=kind==='minor', handoff=kind==='handoff'
  const ctx=await browser.newContext({viewport:{width,height:width>800?880:844},
    locale:'zh-CN',timezoneId:'Asia/Shanghai',isMobile:width<=800,
    hasTouch:width<=800,deviceScaleFactor:1,acceptDownloads:true,serviceWorkers:'block',
    reducedMotion:'reduce'})
  try{
    const page=await ctx.newPage()
    page.setDefaultTimeout(6500)
    const breakages=[], external=[], writes=[]
    page.on('pageerror',e=>breakages.push(e.name))
    page.on('request',req=>{
      if(req.method()!=='GET')writes.push(req.method())
      if(!req.url().startsWith(base+'/') && !/^(blob:|data:)/.test(req.url()))external.push('unexpected')
    })
    await ctx.route('**/*',route=>{
      const url=route.request().url()
      if(url.startsWith(base+'/') || /^(blob:|data:)/.test(url))return route.continue()
      external.push('blocked')
      return route.abort()
    })
    await page.addInitScript(pct=>{
      const apply=()=>document.documentElement.style.setProperty('font-size',pct+'%','important')
      if(document.documentElement)apply()
      else document.addEventListener('DOMContentLoaded',apply,{once:true})
    },font)
    const button=(name)=>page.getByRole('button',{name,exact:typeof name==='string'})
    const click=async name=>button(name).click()
    const heading=async name=>page.getByRole('heading',{name,exact:true}).first().waitFor()
    const progress=async n=>page.locator('[role=progressbar][aria-valuenow="'+n+'"]').waitFor({state:'attached'})
    const close=async()=>click('关闭')
    const ai=page.locator('.ai').first()
    async function layout(stage,save=true){
      await ai.waitFor()
      await page.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok))))
      assert.match(await ai.textContent(),/本服务由 AI 提供.*可随时转人工/)
      const m=await page.evaluate(()=>{
        const b=document.querySelector('.ai').getBoundingClientRect()
        const doc=document.documentElement
        const items=[...document.querySelectorAll('button, input, select, .ai, h1, h2, h3, [role=progressbar]')]
        const issues=items.filter(el=>{
          const r=el.getBoundingClientRect()
          return r.width && (r.left < -1.1 || r.right > window.innerWidth+1.1 ||
            (el.tagName==='BUTTON' && el.clientWidth>0 && el.scrollWidth-el.clientWidth>2))
        }).map(el=>el.tagName+'.'+el.className)
        return {width:doc.clientWidth,scroll:Math.max(doc.scrollWidth,document.body.scrollWidth),font:parseFloat(getComputedStyle(doc).fontSize),
          labelInView:b.top>=-1&&b.bottom<=window.innerHeight+1,issues}
      })
      const label=width+'-'+font+'-'+stage
      if(out && save) {
        const file=label+'.png'
        await page.screenshot({path:path.join(out,file),animations:'disabled',fullPage:false,scale:'css'})
        report.artifacts.push(file)
      }
      assert.equal(m.font,16*font/100,label+' font')
      assert.equal(m.width,width,label+' viewport')
      assert(m.scroll<=m.width+1,label+' horizontal scroll '+m.scroll)
      assert(m.labelInView,label+' AI label scrolled away')
      assert.deepEqual(m.issues,[],label+' control overflow '+m.issues.join(','))
      report.pages.push([width,font,stage,m.scroll])
    }
    const channel=minor?'demo':handoff?'share':'qr'
    await page.goto(base+'/?source_channel='+channel+(minor?'&scenario=minor':''),{waitUntil:'load'})
    const startButton=button('同意并开始体验')
    await startButton.waitFor()
    assert(await startButton.isDisabled())
    assert.equal(writes.length,0)
    if(!minor&&!handoff)await layout('start')
    if(full){
      await click('《演示隐私说明》')
      await page.getByText(/撤回同意并删除/).waitFor()
      await close()
      await click('咨询电话（模拟）')
      await page.getByText(/这里仅模拟电话/).waitFor()
      await close()
      assert(await startButton.isDisabled())
      assert.equal(writes.length,0)
    }
    await page.getByText('我已阅读并同意',{exact:true}).click()
    const incoming=page.waitForRequest(r=>r.url().endsWith('/api/v1/agent/sessions')&&r.method()==='POST')
    await startButton.click()
    const body=(await incoming).postDataJSON()
    assert.equal(body.source_channel,channel)
    assert.equal(body.consent_version,'demo-v1')
    assert(Number.isFinite(Date.parse(body.consent_at)))
    if(minor){
      await heading('未成年演示到此结束')
      await layout('minor')
      assert.equal(await button('查看站点').count(),0)
      await click('清除演示会话')
      await click('确认删除')
      await heading('本次体验已清除')
    } else if(handoff) {
      await progress(0)
      await click('人工帮助')
      await click('确认模拟转人工')
      await heading('已进入模拟转接')
      await layout('handoff')
      await click('我的资料')
      await click('删除我的资料')
      await click('确认删除')
      await heading('本次体验已清除')
    } else {
      await progress(0)
      if(full){
        await click('模拟语音')
        await click('模拟识别失败')
        await click('改用文字')
        await progress(0)
      }
      for(const [i,choice] of steps.entries()){
        if (full && i===1) {
          await click('模拟语音')
          await click('模拟识别成功')
          assert.equal((await page.locator('.subtitle').innerText()).trim(),choice)
          await click('发送这句')
        } else if(full && i===4) {
          const where=/\/api\/v1\/agent\/sessions\/[^/]+\/messages$/
          let retried=false
          // Deliver to the mock but drop the first response. Retry must not duplicate the step.
          await page.route(where, async route=>{
            const res=await route.fetch()
            await res.dispose()
            retried=true
            await route.abort('connectionreset')
          },{times:1})
          await click(choice)
          await button('重试').waitFor()
          assert(retried)
          await progress(i)
          await click('重试')
        } else await click(choice)
        await progress(i+1)
        if(i===2) {
          await layout('chat')
          if(full){
            const start=Date.now()
            await ctx.setOffline(true)
            await page.waitForFunction(()=>!navigator.onLine)
            await page.getByText(/网络已断开/).first().waitFor()
            await delay(10100)
            await ctx.setOffline(false)
            await page.waitForFunction(()=>navigator.onLine)
            report.offlineMs=Date.now()-start
            assert(report.offlineMs>=10000)
            await progress(3)
            await page.reload({waitUntil:'load'})
            await progress(3)
          }
        }
      }
      await click('了解站点政策')
      await page.locator('.policy').first().waitFor()
      await progress(7)
      await layout('policy')
      await click('查看站点')
      await heading('选择到站时间')
      await page.locator('.place:enabled').first().click()
      await page.locator('.choices button:enabled').first().click()
      await layout('slots')
      await click('确认预约')
      await heading('模拟预约成功')
      await layout('booked')
      if(full){
        await click('导航提示')
        await close()
        await click('模拟拨号')
        await close()
        await click('改约')
        await heading('更改预约')
        await page.locator('.place:enabled').first().click()
        await page.locator('.choices button:enabled').nth(1).click()
        await click('确认改约')
        await heading('模拟预约成功')
      }
      await click('我的资料')
      await heading('我的资料')
      await layout('profile')
      if(full){
        await click('更正工作类型')
        await click('兼职')
        await click('保存更正')
        await page.locator('dd').filter({hasText:'兼职'}).first().waitFor()
        const [file]=await Promise.all([page.waitForEvent('download'), click('导出资料（JSON）')])
        const data=JSON.parse(fs.readFileSync(await file.path(),'utf8'))
        assert.equal(data.demo,true)
        assert.equal(data.candidate.job_type,'parttime')
        assert.equal(data.candidate.source_channel,channel)
        assert.equal(data.booking.status,'booked')
        assert(!JSON.stringify(data).includes('session_token'))
        await file.delete()
        await click('返回预约')
        await click('取消预约')
        await click('确认取消预约')
        await page.locator('.place, [role=progressbar]').first().waitFor({state:'attached'})
        await click('我的资料')
      }
      await click('删除我的资料')
      await click('确认删除')
      await heading('本次体验已清除')
      await layout('deleted',false)
    }
    const left=await page.evaluate(()=>[sessionStorage.length,localStorage.length])
    assert.deepEqual(left,[0,0])
    assert.deepEqual(breakages,[])
    assert.deepEqual(external,[])
    report.flows.push([kind,width,font])
  } finally {await ctx.close()}
}
async function main(){
  run(process.execPath, ['build.cjs','--check'])
  run(py,[...flags,'-m','unittest','discover','-s','tests','-q'])
  assert(bin && fs.existsSync(bin),'Set TONG_LU_BROWSER to Chrome or Edge')
  const base=await start()
  browser=await chromium.launch({executablePath:bin,headless:true,
    args:['--disable-background-networking','--disable-gpu','--disable-sync','--no-first-run','--disable-extensions']})
  report.browser=browser.version()
  // Check the exact assets even when validating an existing Compose instance.
  for(const f of ['index.html','assets/app.js','assets/app.css']){
    const artifact=fs.readFileSync(path.join('dist',f))
    const response=await fetch(base+'/'+f,{redirect:'error'})
    assert.equal(response.status,200)
    assert(Buffer.from(await response.arrayBuffer()).equals(artifact),'Rebuild the local container first')
    if(!report.bundles)report.bundles={}
    report.bundles[f]=createHash('sha256').update(artifact).digest('hex')
  }
  await exercise(base,390,100,'full')
  for(const [width,font] of [[375,100],[414,100],[375,150],[390,150],[414,150],[360,100],[1280,100]]){
    await exercise(base,width,font)
  }
  await exercise(base,375,150,'minor')
  await exercise(base,390,100,'handoff')
  report.ok=true
  console.log('PASS',report.flows.length,'flows,',report.pages.length,'screen checks,',report.offlineMs,'ms offline')
}
main().catch(e=>{
  report.ok=false
  console.error(e.stack || e.name)
  process.exitCode=1
}).finally(async()=>{
  if(browser)await browser.close()
  if(server && server.exitCode===null && !server.killed){
    const exited=once(server,'exit')
    server.kill()
    await exited
  }
  if(out)fs.writeFileSync(path.join(out,'summary.json'), JSON.stringify(report,null,2)+'\n')
})
