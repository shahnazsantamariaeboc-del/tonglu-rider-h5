import {Fragment, useEffect, useRef, useState} from 'react'
import {Icon, Mark, Street} from './art.jsx'
import {channel, scenario, sourceNames, fields, booked, has, isComplete, display, replies, dateText} from './model.js'

export function Header({app}) {
  const {state, view, busy, profile, open, home} = app
  const canReview = state?.candidate && !has(state,'end_minor')
  return <header className="top">
    <div className="top-inner">
      <div className="brand"><Mark/>同路小站</div>
      <span className="ai"><span aria-hidden="true"/>本服务由 AI 提供 · 可随时转人工</span>
      <nav aria-label="帮助与资料">
        <button className="head-link" disabled={Boolean(busy)} onClick={()=>open('human')}><Icon name="headset"/>人工帮助</button>
        {canReview && (view==='profile'
          ? <button className="head-link" onClick={home} disabled={busy}><Icon name="back"/>返回</button>
          : <button className="head-link" disabled={busy} onClick={profile}><Icon name="person"/>我的资料</button>)}
      </nav>
    </div>
  </header>
}

function Welcome({app}) {
  const [agree, setAgree] = useState(false)
  const minor = scenario==='minor'
  return <div className="landing">
    <div className="pitch">
      <div className="overline"><b aria-hidden="true"/>{minor?'未成年情景演示':'配送骑手招募体验'}</div>
      <h1>想做配送骑手？<br/>从这里<span className="accent">出发。</span></h1>
      <p>{minor?'了解未成年场景下，本站如何停止登记并保护个人信息。':
        '选一选想工作的区域和时间，看看有哪些站点合适，再约个到站时间。'}</p>
    </div>
    <div className="art"><Street/></div>
    <div className="start">
      {!minor && <ol className="steps" aria-label="演示流程">
        <li><Icon name="chat"/>聊意向</li>
        <li><Icon name="pin"/>选站点</li>
        <li><Icon name="calendar"/>约时间</li>
      </ol>}
      <p className="fine intro-note"><Icon name="shield" size={18}/>
        <span>这是虚构演示。{minor?'不登记资料，不提供预约。':'用示例选项模拟报名和预约，不填真实姓名或电话。'}会话最长保留 30 分钟。</span>
      </p>
      <div className="agreement">
        <label><input type="checkbox" aria-label="我已阅读并同意《演示隐私说明》" checked={agree}
          onChange={e=>{app.dismissFeedback();setAgree(e.target.checked)}} disabled={Boolean(app.busy)}/>
          <span>我已阅读并同意</span></label>
        <button className="text-link" onClick={()=>app.open('privacy')}>《演示隐私说明》</button>
      </div>
      <button className="primary hero-btn" disabled={!agree || Boolean(app.busy)} onClick={app.start}>
        {app.busy?'正在开启体验…':'同意并开始体验'}<Icon name="arrow" size={23}/>
      </button>
      <div className="after-start"><span className="origin">入口 · {sourceNames[channel]}</span>
        <button className="minor-link" onClick={()=>app.open('consult')}><Icon name="phone" size={16}/>咨询电话（模拟）</button>
      </div>
    </div>
  </div>
}

function Progress({state}) {
  const [expand,setExpand] = useState(false)
  const done = state.progress.done
  return <aside className="progress-pane" aria-label="登记进度">
    <div className="row apart progress-heading">
      <h2>我的意向</h2><strong>{done} / {fields.length}</strong>
    </div>
    <div className="progress-track" role="progressbar" aria-label="已填项目" aria-valuenow={done} aria-valuemin="0" aria-valuemax={fields.length}>
      {fields.map(({key},i)=><span key={key} className={i<done?'filled':''}/>)}
    </div>
    <button className="show-progress" aria-controls="progress-list" aria-expanded={expand} onClick={()=>setExpand(!expand)}>
      {expand?'收起项目':'查看已填项目'}<Icon name={expand?'up':'down'} size={17}/>
    </button>
    <ol id="progress-list" className={expand?'expanded':''}>
      {fields.map((field,i)=><li key={field.key} className={i<done?'done':i===done?'current':''}>
        <span className="dot">{i<done?<Icon name="check" size={15}/>:i+1}</span>
        <span>{field.title}</span>
        <strong>{i<done?display(state,field):i===done?'正在选':'未填'}</strong>
      </li>)}
    </ol>
    <p className="fine desk-note">全部为模拟选项。点「我的资料」可以随时更正或删除。</p>
  </aside>
}

function Policy({policy}) {
  return <section className="policy" aria-label="站点政策">
    <h3>{policy.title}</h3><p>{policy.body}</p>
    <p className="fine">来源 · {policy.source}</p>
    <p className="fine">{policy.disclaimer}</p>
  </section>
}

function Chat({app}) {
  const {state, send, busy, stations, open, reload} = app
  const flow = useRef(null)
  const options = replies(state)
  const messages = state.messages?.length ? state.messages : [{role:'assistant',text:state.reply}]
  const asked = messages.map(m=>m.role==='user' ? m.text : '').lastIndexOf('了解站点政策')
  const policyIndex = asked<0 ? messages.length-1 : Math.min(asked+1,messages.length-1)
  useEffect(()=>{
    const box = flow.current
    if (box) box.scrollTop = box.scrollHeight
  },[state])
  const complete = isComplete(state)
  return <div className="conversation">
    <Progress state={state}/>
    <div className="chat-main">
      <div className="row apart chat-bar">
        <h1>聊聊工作意向</h1>
        <button className="minor-link" disabled={Boolean(busy)} onClick={()=>send('了解站点政策')}><Icon name="book" size={17}/>了解站点政策</button>
      </div>
      <div ref={flow} className="thread" tabIndex="0" role="log" aria-live="polite" aria-label="模拟问答记录">
        {messages.map((m,i)=><Fragment key={i}><div className={'line '+(m.role==='user'?'mine':'guide')}>
          {m.role!=='user' && <Mark/>}
          <div className="bubble">
            <span className="sr-only">{m.role==='user'?'我的选择':'同路 AI 向导'}</span>{m.text}
          </div>
        </div>
        {state.policy && i===policyIndex && <Policy policy={state.policy}/>}
        </Fragment>)}
      </div>
      <div className="response">
        {complete ? <>
          <p className="fine">意向已选完。站点、名额和预约时间均为模拟数据。</p>
          <button className="primary" disabled={Boolean(busy)} onClick={stations}>查看站点<Icon name="arrow"/></button>
        </> : options.length ? <>
          <div className="row apart">
            <h2 className="question">选择示例 · {fields[state.progress.done].title}</h2>
            <button className="minor-link" disabled={Boolean(busy)} onClick={()=>open('voice')}><Icon name="sound" size={18}/>模拟语音</button>
          </div>
          <div className="choices">{options.map(choice=>
            <button className="quick" key={choice} onClick={()=>send(choice)} disabled={Boolean(busy)}>{choice}</button>)}</div>
          <p className="fine caption">只用示例回答，无需键入或录音。</p>
        </> : <button className="subtle" disabled={Boolean(busy)} onClick={reload}>刷新进度</button>}
      </div>
    </div>
  </div>
}

function Back({app,label}) {
  return <button className="go-back" disabled={Boolean(app.busy)} onClick={app.home}><Icon name="back" size={17}/>{label}</button>
}

function Stations({app}) {
  const {state, list, busy, reserve} = app
  const current = booked(state) ? state.booking : null
  const [selected,setSelected] = useState(current?.station_id || '')
  const [time,setTime] = useState('')
  const place = list.find(s=>s.id===selected)
  const slot = place?.slots?.find(s=>s.slot_start===time)
  const same = current && current.station_id===selected && current.slot_start===time
  return <div className="page">
    <Back app={app} label={current?'返回原预约':'返回对话'}/>
    <h1>{current?'更改预约':'选择到站时间'}</h1>
    <p className="lede">先选站点，再选时段。距离与名额均为虚构示例，无需定位。</p>
    {current && <p className="notice">原预约 · {current.station_name}　{current.label}。改约成功前保留原时段。</p>}
    <div className="booking-grid">
      <section>
        <h2>选择站点</h2>
        <div className="places">{list.map(s=>{
          const active = selected===s.id
          const available = s.open_quota>0 && s.slots?.length>0
          return <button className="place" key={s.id} disabled={!available || Boolean(busy)}
            aria-pressed={active} onClick={()=>{if(!active){app.dismissFeedback();setSelected(s.id);setTime('')}}}>
            <span className="place-icon"><Icon name="pin" size={22}/></span>
            <span><strong>{s.name}</strong><small>{s.distance_km} 公里 · {available?'剩余 '+s.open_quota+' 个名额':'暂无名额'}</small></span>
            {active ? <Icon name="check"/> : <Icon name="next" size={18}/>}
          </button>
        })}</div>
        {!list.length && <p>暂时没有可选站点。</p>}
        <button className="minor-link" onClick={app.stations} disabled={Boolean(busy)}><Icon name="retry" size={17}/>刷新站点</button>
      </section>
      <section className="schedule">
        <h2>选择时段</h2>
        {place ? <>
          <p className="fine">{place.name}</p>
          <div className="choices">{place.slots.map(s=><button className="quick" key={s.slot_start} aria-pressed={s.slot_start===time}
            disabled={Boolean(busy)} onClick={()=>{app.dismissFeedback();setTime(s.slot_start)}}>{s.label}</button>)}</div>
        </> : <p className="fine placeholder">选中一个站点后，这里会显示可选时间。</p>}
        <p className="fine" aria-live="polite">{same ? '这是原预约，请选其他站点或时段。':
          slot ? place.name+' · '+slot.label : '只在本次体验中有效，不会通知真实站点。'}</p>
        <button className="primary" disabled={!slot || same || Boolean(busy) || !place?.open_quota}
          onClick={()=>reserve(selected,time)}>{current?'确认改约':'确认预约'}<Icon name="arrow"/></button>
      </section>
    </div>
  </div>
}

function Booking({app}) {
  const {booking} = app.state
  return <div className="page narrow">
    <div className="result-icon"><Icon name="check" size={31}/></div>
    <h1>模拟预约成功</h1>
    <p className="lede">仅供体验，无需实际到站。这里不会发短信或联络真人。</p>
    <div className="ticket">
      <h2>{booking.station_name}</h2>
      <p className="book-time"><Icon name="calendar"/>{booking.label}</p>
      <p>{booking.arrival}</p>
      <div className="controls">
        <button className="subtle" onClick={()=>app.open('directions')}><Icon name="compass"/>导航提示</button>
        <button className="subtle" onClick={()=>app.open('phone')}><Icon name="phone"/>模拟拨号</button>
      </div>
    </div>
    <div className="controls center">
      <button className="primary" disabled={Boolean(app.busy)} onClick={app.stations}>改约</button>
      <button className="subtle" disabled={Boolean(app.busy)} onClick={()=>app.open('cancel')}>取消预约</button>
    </div>
  </div>
}

function Profile({app}) {
  const {state, busy, open} = app
  const {candidate: c,progress} = state
  const transfer = has(state,'handoff')
  return <div className="page">
    <Back app={app} label={transfer?'返回转接说明':booked(state)?'返回预约':'返回对话'}/>
    <h1>我的资料</h1>
    <p className="lede">{c.display_name || '示例骑手 A'}　·　{c.phone_mask || '演示分机 A'}。仅展示本次体验中的虚构资料。</p>
    <div className="profile-grid">
      <section>
        <h2>已填意向 · {progress.done} / {fields.length}</h2>
        <dl className="facts">
          {fields.map((field,i)=><div key={field.key}><dt>{field.title}</dt>
            <dd><span>{i<progress.done?display(state,field):'未填'}</span>
              {i<progress.done && !transfer && <button className="minor-link" disabled={Boolean(busy)}
                aria-label={'更正'+field.title} onClick={()=>open('edit',field)}><Icon name="edit" size={16}/>更正</button>}
            </dd></div>)}
        </dl>
      </section>
      <section className="privacy-tools">
        <h2>资料与隐私</h2>
        <dl className="facts meta">
          <div><dt>进入渠道</dt><dd>{sourceNames[c.source_channel] || sourceNames[channel]}</dd></div>
          <div><dt>同意版本</dt><dd>{c.consent_version}</dd></div>
          <div><dt>同意时间</dt><dd>{dateText(c.consent_at)}</dd></div>
          <div><dt>预计失效</dt><dd>{dateText(c.retention_until)}</dd></div>
        </dl>
        <p className="fine">会话最长保留 30 分钟。删除资料即撤回同意，已下载的文件由你保管。</p>
        {booked(state) && <p className="notice">预约 · {state.booking.station_name}　{state.booking.label}</p>}
        <div className="tool-list">
          <button className="subtle" disabled={Boolean(busy)} onClick={app.exportMe}><Icon name="export"/>导出资料（JSON）</button>
          <button className="subtle" onClick={()=>open('human')}><Icon name="headset"/>{transfer?'查看转接说明':'联系人工'}</button>
          <button className="minor-link danger" disabled={Boolean(busy)} onClick={()=>open('delete')}><Icon name="trash" size={17}/>删除我的资料</button>
        </div>
      </section>
    </div>
  </div>
}

function End({app}) {
  const {view, state, busy} = app
  const handoff = view==='handoff'
  const minor = view==='minor'
  const loading = view==='restore'
  const title = {handoff:'已进入模拟转接',minor:'未成年演示到此结束',expired:'本次体验已失效',
    deleted:'本次体验已清除',restore:'正在恢复体验'}[view]
  const text = {
    handoff:'这里展示人工帮助的交接流程。没有真人接单，也没有向站点或招聘人员发送任何消息。你仍可在我的资料中导出或删除信息。',
    minor:'本站不会为未成年情景建立资料或安排预约。体验已停止，未登记任何个人字段。',
    expired:'会话已过期或失效，当前标签页中的会话凭证已清除。重新体验需要再次同意。',
    deleted:'演示会话、关联资料和模拟预约已删除。已下载到本地的文件不会被移除。',
    restore:'正在读取当前标签页的演示进度，请稍候。'
  }[view]
  return <div className="page narrow end">
    <div className="result-icon"><Icon name={handoff?'headset':minor?'shield':loading?'clock':view==='expired'?'info':'check'} size={31}/></div>
    <h1>{title}</h1><p className="lede">{text}</p>
    {handoff && state.candidate && <button className="primary" onClick={app.profile} disabled={Boolean(busy)}>查看我的资料</button>}
    {(minor || (handoff && !state.candidate)) && <button className="subtle" onClick={()=>app.open('delete')} disabled={Boolean(busy)}>清除演示会话</button>}
    {!state && !loading && <button className="primary" onClick={app.again}>返回首页<Icon name="arrow"/></button>}
  </div>
}

export function View({app}) {
  switch (app.view) {
    case 'welcome':return <Welcome app={app}/>
    case 'chat':return <Chat app={app}/>
    case 'stations':return <Stations app={app} key={app.listVersion}/>
    case 'booking':return <Booking app={app}/>
    case 'profile':return <Profile app={app}/>
    default:return <End app={app}/>
  }
}
