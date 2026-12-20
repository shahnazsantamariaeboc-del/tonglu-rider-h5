import {useEffect, useRef, useState} from 'react'
import {createRoot} from 'react-dom/client'
import {Header, View} from './views.jsx'
import {Dialog, Feedback} from './dialogs.jsx'
import {
  api, booked, channel, consentVersion, download, fields, has, mainScreen, readSession,
  replies, requestId, saveSession, scenario, sessionPath,
} from './model.js'
import './style.css'

function App() {
  const [session, setSession] = useState(readSession)
  const [view,setView] = useState(session?'restore':'welcome')
  const [state,setState] = useState(null)
  const [list,setList] = useState([])
  const [listVersion, bumpList] = useState(0)
  const [dialog,setDialog] = useState(null)
  const [error,setError] = useState(null)
  const [notice,setNotice] = useState('')
  const [busy,setBusy] = useState('')
  const [storageWarning,warnStorage] = useState(false)
  const [offline,setOffline] = useState(!navigator.onLine)
  const main = useRef(null)
  const active = useRef(false)
  const epoch = useRef(0)
  const started = useRef(false)

  function dismissFeedback() {setError(null);setNotice('')}
  function open(kind,field) {
    if (!active.current) {setDialog({kind,field});setNotice('')}
  }
  function close() {
    if (!active.current) {setDialog(null);if (view!=='restore')dismissFeedback()}
  }
  function show(next,target=mainScreen(next),message='') {
    setState(next)
    setView(target)
    setDialog(null)
    setNotice(message)
    setError(null)
  }
  function end(target) {
    epoch.current++
    active.current=false
    saveSession(null)
    setSession(null)
    setState(null)
    setDialog(null)
    setList([])
    setBusy('')
    dismissFeedback()
    setView(target)
  }

  // Retry keeps the original request (including the message ID and booking slot).
  async function request(label, method, path, body, success) {
    if (active.current) return
    const current = epoch.current
    active.current=true
    dismissFeedback()
    setBusy(label)
    try {
      const data = await api(session,method,path,body)
      if (epoch.current===current) success(data)
    } catch (err) {
      if (epoch.current!==current) return
      if (session && (err.status===401 || err.status===410)) {
        end('expired')
      } else {
        const fallback = err.status ? '本次操作尚未确认，请重试。' : '暂时连接不上演示服务。结果尚未确认，请恢复连接后重试。'
        setError({message:err.ui || fallback,retry:()=>request(label,method,path,body,success)})
      }
    } finally {
      if (epoch.current===current) {
        active.current=false
        setBusy('')
      }
    }
  }

  const reload = () => request('正在恢复进度…','GET',sessionPath(session),undefined,next=>show(next))
  useEffect(()=>{
    if (!started.current && session) {
      started.current=true
      if (session.until<=Date.now()) end('expired')
      else reload()
    }
    const signal=()=>setOffline(!navigator.onLine)
    window.addEventListener('online',signal)
    window.addEventListener('offline',signal)
    return ()=>{
      window.removeEventListener('online',signal)
      window.removeEventListener('offline',signal)
    }
  },[])
  useEffect(()=>{
    if (!session) return
    const cutoff = session.until
    const expire = ()=>{if(Date.now()>=cutoff) end('expired')}
    const timer = setTimeout(()=>end('expired'),Math.max(0,cutoff-Date.now()))
    document.addEventListener('visibilitychange',expire)
    return ()=>{clearTimeout(timer);document.removeEventListener('visibilitychange',expire)}
  },[session])
  useEffect(()=>{
    window.scrollTo(0,0)
    main.current?.focus({preventScroll:true})
  },[view])

  function start() {
    const body = {source_channel:channel,consent_version:consentVersion,
      consent_at:new Date().toISOString(),scenario}
    request('正在开启体验…','POST','/agent/sessions',body,data=>{
      const entry={id:data.session_id,token:data.session_token,until:Date.now()+30*60*1000}
      const limit=Date.parse(data.state.candidate?.retention_until)
      if (Number.isFinite(limit)) entry.until=Math.min(limit,entry.until)
      warnStorage(!saveSession(entry))
      setSession(entry)
      show(data.state)
    })
  }
  function send(text) {
    if (!replies(state).includes(text) && !['转人工','了解站点政策'].includes(text)) return
    request('正在更新对话…','POST',sessionPath(session)+'/messages',
      {text,request_id:requestId()},next=>show(next))
  }
  function profile() {
    request('正在读取资料…','GET','/me',undefined,next=>{
      show(next,next.candidate && !has(next,'end_minor') ? 'profile' : mainScreen(next))
    })
  }
  function update(field,value) {
    if (!fields.some(f=>f.key===field && f.choices.includes(value))) return
    request('正在保存…','PATCH','/me',{field,value},next=>show(next,'profile','资料已更正。'))
  }
  function exportMe() {
    request('正在准备文件…','GET','/me/export',undefined,data=>{
      download(data)
      setNotice('已发起下载，文件只含本次演示记录。')
    })
  }
  function remove() {
    request('正在删除…','DELETE','/me',undefined,data=>{
      if (data.deleted!==true) throw new Error()
      end('deleted')
    })
  }
  function stations() {
    request('正在读取站点…','GET','/stations',undefined,data=>{
      setList(data.stations)
      bumpList(v=>v+1)
      setView('stations')
    })
  }
  function reserve(station_id,slot_start) {
    const prior = booked(state) ? state.booking : null
    request(prior?'正在更改预约…':'正在确认预约…',prior?'PATCH':'POST',
      prior ? '/bookings/'+encodeURIComponent(prior.id) : '/bookings',
      {station_id,slot_start},next=>show(next,mainScreen(next),prior?'预约已更改。':''))
  }
  function cancel() {
    request('正在取消预约…','POST','/bookings/'+encodeURIComponent(state.booking.id)+'/cancel',{},
      next=>show(next,mainScreen(next),'已取消模拟预约，可重新选择站点。'))
  }
  function handoff() {
    if (view==='chat') send('转人工')
    else request('正在模拟转接…','POST','/handoff',{},next=>show(next))
  }
  const app={view,state,list,listVersion,dialog,error,busy,notice,offline,storageWarning,
    open,close,start,reload,send,profile,stations,reserve,cancel,handoff,update,exportMe,remove,dismissFeedback,
    home:()=>show(state),again:()=>end('welcome')}
  return <div className={'shell screen-'+view}>
    <Header app={app}/>
    <main ref={main} tabIndex="-1" aria-label="同路小站体验">
      {!dialog && <Feedback app={app}/>}
      <View app={app}/>
    </main>
    <footer><span>同路小站 · 虚构招聘站</span><span>AI 辅助问答演示，未接入真实招聘</span></footer>
    {dialog && <Dialog key={dialog.kind} app={app}/>}
  </div>
}

createRoot(document.getElementById('root')).render(<App/>)
