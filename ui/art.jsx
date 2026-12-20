const symbols = {
  arrow: <path d="M4 12h16m-7-7 7 7-7 7"/>,
  back: <path d="M20 12H4m7-7-7 7 7 7"/>,
  next: <path d="m9 5 7 7-7 7"/>,
  down: <path d="m5 9 7 7 7-7"/>,
  up: <path d="m5 15 7-7 7 7"/>,
  close: <path d="m5 5 14 14M19 5 5 19"/>,
  check: <path d="m4 12 5 5L20 6"/>,
  headset: <><path d="M3 13v-2a9 9 0 0 1 18 0v5a5 5 0 0 1-5 5h-4"/><path d="M5 10h2v7H5a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2Zm14 0h-2v7h2a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2Z"/></>,
  person: <><circle cx="12" cy="7.5" r="4"/><path d="M4 21v-1a8 6 0 0 1 16 0v1"/></>,
  pin: <><path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/></>,
  calendar: <><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18m-13 5h3m3 0h2"/></>,
  clock: <><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2.5"/></>,
  shield: <><path d="m12 2 8 3v6c0 5-3 8-8 11-5-3-8-6-8-11V5Z"/><path d="m8.5 12 2.5 2.5 4.5-5"/></>,
  sound: <path d="M3 10v4m4.5-8v12M12 3v18m4.5-14v10M21 9v6"/>,
  book: <><path d="M6 3h13v18H6a2.5 2.5 0 0 1 0-5H19M3.5 18V5.5A2.5 2.5 0 0 1 6 3Z"/><path d="M8 8h7m-7 4h5"/></>,
  phone: <path d="M5.6 3h3l1.7 5.2-2.1 2a13 13 0 0 0 5.6 5.6l2-2.1 5.2 1.7v3c0 1.5-1.3 2.8-2.8 2.6C10 20 4 14 3 5.8 2.8 4.3 4.1 3 5.6 3Z"/>,
  compass: <><circle cx="12" cy="12" r="9"/><path d="m16 8-2.6 5.4L8 16l2.6-5.4Z"/></>,
  export: <path d="M12 3v12m-5-5 5 5 5-5M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/>,
  edit: <path d="m4 15-1 6 6-1L21 8l-5-5Zm9-9 5 5"/>,
  trash: <path d="M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15m-8 4v7m4-7v7"/>,
  retry: <path d="M4 4v5h5M4 9a8.5 8.5 0 1 1 0 6"/>,
  info: <><circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-9v.3"/></>,
  chat: <><path d="M7 18H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-7l-5 3Z"/><path d="M8 9h8m-8 4h4"/></>,
}

export function Icon({name, size=20}) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{symbols[name]}</svg>
}

export function Mark() {
  return <svg className="mark" viewBox="0 0 42 42" aria-hidden="true">
    <path fill="currentColor" d="M7 5h28a4 4 0 0 1 4 4v17a11 11 0 0 1-11 11H14A11 11 0 0 1 3 26V9a4 4 0 0 1 4-4Z"/>
    <path d="M10 15h5m12 0h5M20 11l-8 19m10-19 8 19" stroke="#fffdf0" strokeWidth="3" strokeLinecap="round"/>
    <circle cx="21" cy="24" r="3.3" fill="#ffb259"/>
  </svg>
}

function Wheel({x}) {
  return <g transform={'translate('+x+' 348)'}>
    <circle r="48" fill="#1c3c38" strokeWidth="3.6"/>
    <circle r="38" fill="#3a5851" stroke="#6f8781" strokeWidth="1.3" strokeDasharray="6 6"/>
    <circle r="31.5" fill="#fbf8e9" strokeWidth="3"/>
    <circle r="25" fill="#c5d7c3"/>
    {[0,60,120,180,240,300].map(turn=><path key={turn} transform={'rotate('+turn+')'} d="M-3-7-5-24M5-24 3-7" fill="none" strokeWidth="2"/>)}
    <circle r="11" fill="#fff9e4"/><circle r="4" fill="#21433b"/>
  </g>
}

function Tree({x,y,scale=1}) {
  return <g transform={'translate('+x+' '+y+') scale('+scale+')'}>
    <path d="M-32-55C-50-80-22-109-23-125c3-28 36-49 47-1 4 17 29 36 16 65-8 16-28 25-44 21-16-2-21-6-28-15Z"
      fill="#b1ce90" stroke="#4b755a" strokeWidth="2"/>
    <path d="M-3 0 0-112m-1 49-23-30m23 13 19-25M-3-46l27-25" stroke="#446553" strokeWidth="3" fill="none"/>
    <path d="M-18-112l4 4m38 24-7 6M9-124l-2 4" stroke="#719e66" strokeWidth="3" fill="none"/>
  </g>
}

// Each part of the illustration is local vector artwork.
export function Street() {
  return <svg className="street" viewBox="0 0 600 440" role="img" aria-label="一辆松绿色电动车停在树荫下的配送站前，车尾有橘色配送箱。"
    fill="none" strokeLinecap="round" strokeLinejoin="round">
    <path fill="#e2efdf" d="M45 317C10 226 70 169 113 138s74-89 166-90c91-1 110 38 187 58 75 19 110 78 88 152-20 71-93 80-161 78-120-4-318 35-348-19Z"/>
    <circle cx="396" cy="89" r="53" fill="#ffcb76"/>
    <g fill="#fffef5" stroke="#acc7b5" strokeWidth="1.6">
      <path d="M134 91c-2-8 8-15 17-12 1-21 30-26 39-7 11-7 26-3 28 10 8-2 14 3 15 9Z"/>
      <path d="M378 124c0-9 10-12 17-9 6-20 35-18 38 2 11-8 31-5 31 7Z"/>
    </g>
    <g stroke="#54806a" strokeWidth="2.4">
      <path d="M234 68q10-2 14 6 3-8 12-9m8-14q7 0 10 6 3-6 9-6"/>
      <path d="M47 320h510m-494 8h266m151 8h66" stroke="#8ba995"/>
    </g>
    <g fill="#d0e0c8" stroke="#92b098" strokeWidth="1.6">
      <path d="M77 286V167h39v-16h29v95h16v-42h52v-38h44v28h52v101M230 166v-28h24v28"/>
      <path d="M87 174v-18m47 2v-20m-6 10h13m93 4h10m-147 50v-10m13 10v-10m13 10v-10m118-10v-9m10 9v-9m-17-36v-8"/>
    </g>
    <g stroke="#527460" strokeWidth="2.5">
      <path d="M305 309V153h185l25 18v138Z" fill="#fffaf0"/>
      <path d="M488 153v157h27V171Z" fill="#c1d3ac"/>
      <path d="M314 289V204h106v86Z" fill="#b3d2c6"/>
      <path d="M321 210h36v58h-36zm44 0h46v60h-46Z" fill="#e0efe5" strokeWidth="1.5"/>
      <path d="M318 274h101m-57 0v-68m12 23 9-11m0 18 15-18" strokeWidth="1.5"/>
      <path d="M433 306v-99h45v99" fill="#739f86"/><path d="M439 214h32v51h-32Z" fill="#e5efe4"/>
      <path d="M438 278h12m-53 28h97"/>
      <path d="M297 151v-13q0-4 4-4h189l31 19v12l-31-14Z" fill="#fffdf0"/>
      <path d="M300 155h190l11 34H286Z" fill="#fcf3d7"/>
      {[0,1,2,3,4].map(i=><path key={i} d={'M'+(300+42*i)+' 155h21l'+(-11+5*i)+' 34h-24Z'}
        fill="#639d75" stroke="none"/>)}
      <path d="M286 189h215m-215 0c0 16 23 16 23 0 0 16 25 16 25 0 0 16 24 16 24 0 0 16 24 16 24 0 0 16 24 16 24 0 0 16 24 16 24 0 0 16 24 16 24 0 0 16 23 16 23 0 0 16 24 16 24 0" fill="#fff6dd"/>
    </g>
    <Tree x={87} y={319} scale={1.18}/><Tree x={540} y={319} scale={.92}/>
    <path stroke="#91af80" strokeWidth="2" fill="#bbd3a3" d="M43 316c-4-13 3-25 13-23-5-21 21-25 30-11 9-8 20-7 25 7 11-5 22 6 19 27Zm425-4c3-23 20-31 34-22 2-19 27-23 33-7 12-9 26-3 25 12 15 0 15 9 16 17Z"/>
    <path stroke="#5a8c65" strokeWidth="2" d="m57 307-3-8m16 5 5-9m429 4-3-6m30 9 5-8m6 9 6-3"/>
    <path fill="#c9d9bb" d="M63 395c58-14 159-13 251-12 78 2 227 3 235 13 8 12-174 16-251 15-64-1-289-4-235-16Z"/>
    <g stroke="#153d35" strokeWidth="3.8">
      <Wheel x={157}/><Wheel x={440}/>
      <path d="M85 273h120l13 12H90Z" fill="#f9f0d3"/>
      <path d="M116 273h19l9 26h-18Zm64 0h12l17 28h-19Z" fill="#244a3f"/>
      <path d="M87 283h18l-5 15H83Z" fill="#e27d3c"/>
      <path d="M76 183q0-9 8-9h112q10 0 10 9l-5 82q0 8-10 8H90q-8 0-9-8Z" fill="#f89b4d"/>
      <path d="m187 191 19-1-5 75q0 8-10 8h-14Z" fill="#d76b35" strokeWidth="2"/>
      <path fill="#ffc470" d="M73 182q0-9 9-9h117q11 0 11 10v11H73Z"/>
      <path d="M87 182h33m7 0h6" stroke="#ffeed2" strokeWidth="3"/>
      <path d="M104 195v78m60-78v78" strokeWidth="5" stroke="#315b48"/>
      <path d="M113 229h34m-11-10 11 10-11 10m-18-19h6m-6 18h6" strokeWidth="5" stroke="#fff8df"/>
      <path d="M178 266h86l18 45q4 12 17 12h55l24-25-2-47 25-4 16 69-36 36H252Z" fill="#347965"/>
      <path d="M383 220q41 25 43 55l6 34-23 8-19-61-26-12Z" fill="#bddfaa"/>
      <path d="M400 271c11 28 4 42-10 61l-17 22-79 1q-25 0-32-18l-21-45 25-9 20 41h68c20-21 23-53 17-79Z" fill="#4a9878"/>
      <path d="M270 327h86m-52 7h50m-93 22h111" strokeWidth="2.5"/>
      <path d="M346 334c18-5 25-17 33-34" stroke="#92ce99" strokeWidth="3"/>
      <path fill="#307c62" d="M91 315q12-35 47-35l100-7c17-1 24 40 36 72h-51q-9-41-59-41-36-1-59 22Z"/>
      <path d="M118 304q17-17 41-16l69-3" stroke="#abd497" strokeWidth="4"/>
      <path fill="#d8e6ca" d="M149 348c2-9 7-12 16-12l64-3q11-1 18 11c5 15-1 23-14 23l-74-6q-13-1-10-13Z"/>
      <path d="M165 350h60m-14-7h14m11-2v14" strokeWidth="2.2"/>
      <path d="M182 280h58l9-17h-76Z" fill="#ffebbe"/>
      <path d="M173 264c-13-18 24-24 45-23l46 3q14 2 13 12c-3 11-61 16-104 8Z" fill="#26483c"/>
      <path d="M186 250q34-7 68 0" stroke="#70907f" strokeWidth="2.5"/>
      <path d="M399 257q-13-34-19-56l-26-7" strokeWidth="9"/>
      <path d="m329 191 30 4" strokeWidth="12"/>
      <path d="m352 190-2-25-16-11m46 48 16-37 19-10" strokeWidth="3.5"/>
      <ellipse cx="327" cy="151" rx="15" ry="10" fill="#d7ebdf" transform="rotate(23 327 151)"/>
      <ellipse cx="415" cy="153" rx="14" ry="10" fill="#d7ebdf" transform="rotate(-26 415 153)"/>
      <path d="m377 209 25-10q14 0 15 17l-5 15-26 1Z" fill="#468c6e"/>
      <ellipse cx="413" cy="215" rx="9" ry="16" fill="#ffdf8a"/>
      <path d="m437 205 13-7m-12 18 20-1m-19 10 10 4" stroke="#df863d" strokeWidth="3"/>
      <path d="M411 264q10 54 32 82" strokeWidth="11"/>
      <path d="m414 276 21 55" stroke="#dbecdb" strokeWidth="4"/>
      <path d="M379 319c12-35 65-52 103-27 8 5 14 16 11 22-30-19-66-18-94 15Z" fill="#458d72"/>
      <path d="M401 304q33-23 65-9" stroke="#b4dfa9" strokeWidth="3"/>
      <circle cx="440" cy="348" r="8" fill="#fff4cb"/>
      <path d="m291 357-7 28h-12" strokeWidth="5"/>
      <path d="M215 232q0-41 35-45c24-3 40 13 41 34l-21 1 2 22-48-3q-9-2-9-9Z" fill="#fdf0c8"/>
      <path d="M233 191q10-6 17-4c-13 12-14 39-4 56h-13q-11-25 0-52Z" fill="#ec9351" strokeWidth="2"/>
      <circle cx="262" cy="222" r="5" fill="#67927a" strokeWidth="2.5"/>
    </g>
    <g fill="none" stroke="#607e64" strokeWidth="2.5"><path d="M71 371H32m38-10H56m437 22h36m-23-9h39"/></g>
  </svg>
}
