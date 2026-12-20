const params = new URLSearchParams(window.location.search)
export const sourceNames = {poster:'海报', qr:'二维码', share:'分享', demo:'直接体验'}
const requested = params.get('source_channel')
export const channel = Object.prototype.hasOwnProperty.call(sourceNames, requested) ? requested : 'demo'
export const scenario = params.get('scenario') === 'minor' ? 'minor' : 'adult'
export const consentVersion = 'demo-v1'
const key = 'tonglu.demo-v1.' + channel + '.' + scenario

export const fields = [
  {key:'birth_ym', title:'出生年月', choices:['1998-05','2001-09']},
  {key:'area_text', title:'意向区域', choices:['云杉街道','晴川街道']},
  {key:'job_type', title:'工作类型', choices:['全职','兼职','待定'], values:['fulltime','parttime','undecided']},
  {key:'has_ebike', title:'电动车', choices:['已有电动车','暂时没有','尚未确定'], values:[true,false,null]},
  {key:'start_text', title:'到岗时间', choices:['本周可到岗','下周可到岗']},
  {key:'experience_text', title:'配送经验', choices:['做过配送','初次尝试']},
  {key:'health_cert', title:'健康证', choices:['已持有','办理中','暂无','暂不清楚'], values:['holding','processing','none','unknown']},
]
export const isComplete = state => state.progress.done === fields.length
export const booked = state => state?.booking?.status === 'booked'
export const has = (state, action) => state.actions?.includes(action) ||
  (['handoff','end_minor'].includes(action) && state.status === action)
export function mainScreen(state) {
  if (has(state,'end_minor')) return 'minor'
  if (has(state,'handoff')) return 'handoff'
  return booked(state) ? 'booking' : 'chat'
}
export function display(state, field) {
  const raw = state.candidate?.[field.key]
  const index = (field.values || field.choices).indexOf(raw)
  return index >= 0 ? field.choices[index] : '待确认'
}
export function replies(state) {
  const current = fields[state.progress.done]
  if (!current) return []
  return (state.quick_replies || []).filter(text => current.choices.includes(text))
}
export function dateText(iso) {
  const d = new Date(iso)
  if (!Number.isFinite(d.getTime()) || !iso) return '未记录'
  return d.toLocaleString('zh-CN', {month:'numeric', day:'numeric', hour:'2-digit',minute:'2-digit',
    second:'2-digit',hour12:false})
}

export function readSession() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(key))
    if (saved?.id && typeof saved.id === 'string' && typeof saved.token === 'string' &&
        saved.token && Number.isFinite(saved.until)) return saved
  } catch {}
  return null
}
export function saveSession(session) {
  try {
    if (session) sessionStorage.setItem(key, JSON.stringify(session))
    else sessionStorage.removeItem(key)
    return true
  } catch {return false}
}
export function requestId() {
  if (globalThis.crypto.randomUUID) return crypto.randomUUID()
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 15) | 64
  bytes[8] = (bytes[8] & 63) | 128
  return Array.from(bytes,(b,i)=>([4,6,8,10].includes(i)?'-':'')+b.toString(16).padStart(2,'0')).join('')
}

export const sessionPath = session => '/agent/sessions/' + encodeURIComponent(session.id)

export async function api(session, method, path, body) {
  const headers = {Accept:'application/json'}
  if (session) headers['X-Session-Token'] = session.token
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 18000)
  try {
    const response = await fetch('/api/v1' + path, {
      method, headers, body:body === undefined ? undefined : JSON.stringify(body),
      credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',
      signal:controller.signal,
    })
    const data = await response.json().catch(()=>null)
    if (!response.ok || !data) {
      const err = new Error('Demo request failed')
      err.status = response.status
      if (typeof data?.message === 'string') err.ui = data.message
      throw err
    }
    return data
  } finally {clearTimeout(timer)}
}

export function download(record) {
  // Never include session credentials in an export, including if the example API later changes.
  const {demo,exported_at,candidate,booking,consent_version,consent_at} = record
  const json = JSON.stringify({demo,exported_at,candidate,booking,consent_version,consent_at},null,2)
  const url = URL.createObjectURL(new Blob([json+'\n'],{type:'application/json;charset=utf-8'}))
  const link = document.createElement('a')
  link.download = '同路小站-模拟资料.json'
  link.href = url
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(()=>URL.revokeObjectURL(url), 5000)
}
