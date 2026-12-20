import {useEffect, useRef, useState} from 'react'
import {Icon} from './art.jsx'
import {consentVersion, display, has, replies} from './model.js'

export function Feedback({app}) {
  const {busy, error, notice, offline, state, storageWarning} = app
  return <div className="feedback">
    {offline && <p role="status" className="warning">网络已断开。恢复连接后，可继续体验或重试未确认的操作。</p>}
    {storageWarning && state && <p className="warning">当前浏览器无法保存演示会话，刷新后可能无法继续。</p>}
    {error && <div className="warning error" role="alert">
      <span>{error.message}</span>
      <button className="minor-link" disabled={Boolean(busy)} onClick={error.retry}><Icon name="retry" size={17}/>重试</button>
    </div>}
    {busy ? <p role="status" className="operation"><span className="spinner" aria-hidden="true"/>{busy}</p>
      : notice && <p className="operation" role="status">{notice}</p>}
  </div>
}

function Voice({app}) {
  const options = replies(app.state)
  const [choice,setChoice] = useState(options[0])
  const [step,setStep] = useState('choose')
  if (step==='failed') return <>
    <div role="alert" className="warning">模拟识别失败。示例还未发送，可以重新识别或改用文字。</div>
    <button className="primary" onClick={()=>setStep('subtitle')}>重试识别</button>
    <button className="subtle" onClick={app.close}>改用文字</button>
  </>
  if (step==='subtitle') return <>
    <p>模拟识别成功。确认下面的字幕后再发送。</p>
    <p className="subtitle" aria-live="polite"><Icon name="sound"/>{choice}</p>
    <button className="primary" disabled={Boolean(app.busy)} onClick={()=>app.send(choice)}>发送这句<Icon name="arrow"/></button>
    <button className="subtle" disabled={Boolean(app.busy)} onClick={()=>setStep('choose')}>重新选择</button>
  </>
  return <>
    <p>选一句示例，体验语音转文字。不会打开麦克风，也不会录音。</p>
    <div className="choices">{options.map(q=>
      <button className="quick" key={q} aria-pressed={q===choice} onClick={()=>setChoice(q)}>{q}</button>)}</div>
    <button className="primary" onClick={()=>setStep('subtitle')}>模拟识别成功</button>
    <button className="subtle" onClick={()=>setStep('failed')}>模拟识别失败</button>
  </>
}

function Change({app, field}) {
  const old = display(app.state,field)
  const [choice,select] = useState(old)
  return <>
    <p>当前值为「{old}」。只能从示例中重新选择。</p>
    <div className="choices">{field.choices.map(q=>
      <button key={q} className="quick" disabled={Boolean(app.busy)} aria-pressed={q===choice}
        onClick={()=>{app.dismissFeedback();select(q)}}>{q}</button>)}</div>
    <button className="primary" disabled={Boolean(app.busy) || choice===old}
      onClick={()=>app.update(field.key,choice)}>保存更正</button>
  </>
}

function Details({app}) {
  const {dialog, state, busy, close} = app
  const booking = state?.booking
  switch (dialog.kind) {
    case 'privacy':return <>
      <p>同路小站是虚构的骑手招聘演示，AI 向导由预设流程模拟。不会评价求职者或作录用决定。</p>
      <p>同意后记录入口、演示情景、所选示例、同意版本与时间，仅用于保存进度、展示站点和模拟预约。无需提供真实资料，不会请求录音、定位或通讯录权限。</p>
      <p>演示服务只在运行内存中临时保存进度，最长 30 分钟。当前标签页临时保存会话凭证以便刷新后续接。可在「我的资料」查看、更正、导出资料，或撤回同意并删除。未成年示例可直接清除会话。</p>
      <p className="fine">隐私说明版本 · {consentVersion}</p>
    </>
    case 'consult':return <>
      <p>演示咨询台 · 虚构分机 A</p>
      <p>这里仅模拟电话咨询。不会拨出号码、读取通讯录或联系真人。不想继续体验时可直接离开。</p>
    </>
    case 'human':
      if (!state) return <>
        <p>人工帮助仅为转接演示。成人示例同意后可在任一步体验转接，不会有真人收到消息。</p>
        <button className="subtle" onClick={()=>app.open('consult')}><Icon name="phone"/>咨询电话（模拟）</button>
      </>
      if (has(state,'end_minor')) return <p>未成年情景已停止登记。本站仅展示人工帮助说明，不会发送消息或联系真人。</p>
      if (has(state,'handoff')) return <p>当前已处在模拟转接状态。不会通知真实站点或招聘人员。仍可查看、导出或删除演示资料。</p>
      return <>
        <p>确认后暂停 AI 问答，进入模拟转接。不会实际联系真人、发送消息或转发资料。仍可查看、导出和删除本次记录。</p>
        <button className="primary" disabled={Boolean(busy)} onClick={app.handoff}>确认模拟转人工</button>
        <button className="subtle" disabled={Boolean(busy)} onClick={close}>暂不转接</button>
      </>
    case 'directions':return <>
      <h3>{booking.station_name}</h3><p>{booking.directions}</p><p>{booking.arrival}</p>
      <p className="fine">这是虚构路线，不打开地图、不使用定位，也无需前往。</p>
    </>
    case 'phone':return <>
      <h3>{booking.station_name}</h3><p>{booking.contact}</p><p>只展示虚构联系信息，没有拨出电话或发送消息。</p>
    </>
    case 'cancel':return <>
      <p>将取消「{booking.station_name}」{booking.label} 的模拟预约。取消后可重新选择站点和时间。</p>
      <button className="primary destructive" disabled={Boolean(busy)} onClick={app.cancel}>确认取消预约</button>
      <button className="subtle" disabled={Boolean(busy)} onClick={close}>保留预约</button>
    </>
    case 'delete':return <>
      <p>{state.candidate?'确认后将撤回本次同意，并删除会话、已填的虚构资料和模拟预约，无法恢复。已下载的文件不受影响。':
        '确认后将撤回本次同意，清除当前演示会话，无法恢复。'}</p>
      <button className="primary destructive" disabled={Boolean(busy)} onClick={app.remove}>确认删除</button>
      <button className="subtle" disabled={Boolean(busy)} onClick={close}>先保留</button>
    </>
    case 'voice':return <Voice app={app}/>
    case 'edit':return <Change app={app} field={dialog.field}/>
    default:return null
  }
}

export function Dialog({app}) {
  const ref = useRef(null)
  const {kind,field} = app.dialog
  const title = {
    privacy:'演示隐私说明',consult:'咨询电话（模拟）',human:'人工帮助',directions:'导航提示',
    phone:'模拟拨号',cancel:'要取消预约吗？',delete:'确认清除本次体验？',
    voice:'模拟语音',edit:'更正'+(field?.title || ''),
  }[kind]
  useEffect(()=>{
    const node = ref.current
    const previous = document.activeElement
    document.body.classList.add('has-modal')
    if (typeof node.showModal === 'function') {
      node.showModal()
      return ()=>{node.close();document.body.classList.remove('has-modal')}
    }
    node.setAttribute('open','')
    const siblings = Array.from(node.parentNode.children).filter(el=>el!==node)
    siblings.forEach(el=>el.setAttribute('aria-hidden','true'))
    node.querySelector('.close')?.focus()
    function keys(event) {
      if (event.key==='Escape') {node.querySelector('.close')?.click();return}
      if (event.key!=='Tab') return
      const buttons = node.querySelectorAll('button:not(:disabled)')
      if (!buttons.length){event.preventDefault();return}
      const first=buttons[0],last=buttons[buttons.length-1]
      if (!node.contains(document.activeElement) || (event.shiftKey && document.activeElement===first)
        || (!event.shiftKey && document.activeElement===last)){
        event.preventDefault()
        ;(event.shiftKey?last:first).focus()
      }
    }
    document.addEventListener('keydown',keys)
    return ()=>{
      document.body.classList.remove('has-modal')
      siblings.forEach(el=>el.removeAttribute('aria-hidden'))
      document.removeEventListener('keydown',keys)
      previous?.focus()
    }
  },[])
  return <dialog className="modal" ref={ref} role="dialog" aria-modal="true" aria-labelledby="modal-title"
    onCancel={event=>{event.preventDefault();if(!app.busy)app.close()}}>
    <div className="row apart modal-head">
      <h2 id="modal-title">{title}</h2>
      <button className="close" aria-label="关闭" onClick={app.close} disabled={Boolean(app.busy)}><Icon name="close"/></button>
    </div>
    <div className="modal-content">
      <Feedback app={app}/>
      <Details app={app}/>
      {(['privacy','consult','directions','phone'].includes(kind) ||
       (kind==='human' && (!app.state || has(app.state,'handoff') || has(app.state,'end_minor')))) &&
        <button className="primary" disabled={Boolean(app.busy)} onClick={app.close}>我知道了</button>}
    </div>
  </dialog>
}
