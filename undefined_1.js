
const SUPABASE_URL = ES_PRUEBAS ? "https://iqxstbjqjycsmlpdpwza.supabase.co" : "https://kmfdywyeesybqqfmfxys.supabase.co";
const SUPABASE_KEY = ES_PRUEBAS ? "sb_publishable_2iYIXB64r_-To-qIP98npw_7m8cD5yO" : "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImttZmR5d3llZXN5YnFxZm1meHlzIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODQyNTA0MDMsImV4cCI6MjA5OTgyNjQwM30.dDrPPvqxqWBqFTA5FNC3YLAVK53nm8V2tn5JKHN9ve4";
const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

// ============================================================
//  ICONOS (SVG de línea — sustituyen a los emoji)
// ============================================================
const _svg = (p,w) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w||2}" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
const ICO = {
  play:  _svg('<path d="M7 4l13 8-13 8V4z"/>'),
  stop:  _svg('<rect x="6" y="6" width="12" height="12" rx="1"/>'),
  pause: _svg('<rect x="7" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/>'),
  cam:   _svg('<path d="M14.5 4h-5L8 6H4a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-4l-1.5-2z"/><circle cx="12" cy="13" r="3.5"/>'),
  camOff:_svg('<path d="M14.5 4h-5L8 6H4a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8"/><path d="M3 3l18 18"/>'),
  check: _svg('<path d="M20 6L9 17l-5-5"/>'),
  x:     _svg('<path d="M18 6L6 18M6 6l12 12"/>'),
  plus:  _svg('<path d="M12 5v14M5 12h14"/>'),
  up:    _svg('<path d="M12 19V5M5 12l7-7 7 7"/>'),
  down:  _svg('<path d="M12 5v14M19 12l-7 7-7-7"/>'),
  refresh:_svg('<path d="M21 12a9 9 0 1 1-3-6.7"/><path d="M21 4v5h-5"/>'),
  coffee:_svg('<path d="M17 8h1a4 4 0 0 1 0 8h-1"/><path d="M3 8h14v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V8z"/>'),
  food:  _svg('<path d="M3 2v7a3 3 0 0 0 6 0V2"/><path d="M6 9v13"/><path d="M18 2v20"/><path d="M15 2c0 4 6 4 6 0"/>'),
  wrench:_svg('<path d="M14.7 6.3a4 4 0 0 0 5 5l-9.6 9.6a2.8 2.8 0 0 1-4-4L15.7 7.3z"/>'),
  box:   _svg('<path d="M21 8l-9-5-9 5v8l9 5 9-5V8z"/><path d="M3 8l9 5 9-5"/>'),
  swap:  _svg('<path d="M17 3l4 4-4 4"/><path d="M21 7H3"/><path d="M7 21l-4-4 4-4"/><path d="M3 17h18"/>')
};
const MOTIVOS = [
  ['Desayuno','coffee'],['Comida','food'],['Avería','wrench'],['Falta material','box'],['Retrabajo','refresh'],['Cambio de puesto','swap'],['Otro','plus']
];
function solaparSeg(iniMs,finMs,intervalos){
  let t=0;
  for(const [a,b] of intervalos){ const lo=Math.max(iniMs,a), hi=Math.min(finMs,b); if(hi>lo) t+=(hi-lo)/1000; }
  return t;
}

// ============================================================
//  TABLET AUTORIZADA
// ============================================================
// La base de datos ya no deja leer ni guardar nada con la clave pública sola. Cada tablet tiene su
// propia sesión (anónima, guardada en la tablet) y, la primera vez, hay que escribir en ella la
// CONTRASEÑA DE PLANTA (la ve cualquier usuario de Oficina arriba, en «Clave de planta»; la cambia un
// administrador). Una vez por dispositivo: si se cambia de tablet o de navegador, se vuelve a poner.
// Ver pruebas/sql/03_seguridad.sql en Oficina.
function esRed(e){ return /Failed to fetch|NetworkError|network|fetch|timeout|Load failed/i.test((e&&e.message)||String(e||'')); }
function esSesion(e){ return !!e && (e.code==='PGRST301' || e.code==='PGRST303' || e.status===401 || /JWT|token is expired/i.test(e.message||'')); }
const Disp={
  ok:false, t:0, nombre:'', timer:null,
  cache(){ try{ return localStorage.getItem('molyn_disp_ok')==='1'; }catch(e){ return false; } },
  setCache(v){ try{ localStorage.setItem('molyn_disp_ok',v?'1':'0'); }catch(e){} },
  // una sola a la vez: dos altas anónimas simultáneas crearían dos identidades distintas para la misma tablet
  sesion(){
    if(!this._ses) this._ses=(async()=>{
      const {data}=await sb.auth.getSession();
      if(data && data.session) return;
      const r=await sb.auth.signInAnonymously();
      if(r.error) throw r.error;
    })().finally(()=>{ this._ses=null; });
    return this._ses;
  },
  // estado de esta tablet: 'aprobado' | 'pendiente' | 'rechazado' | 'nueva' | 'sinred' | 'error'
  async estado(){
    try{
      await this.sesion();
      let r=await sb.rpc('mi_dispositivo');
      if(r.error && esSesion(r.error)){ await sb.auth.refreshSession(); r=await sb.rpc('mi_dispositivo'); }
      if(r.error) throw r.error;
      if(!r.data) return 'nueva';
      this.nombre=r.data.nombre||'';
      return r.data.estado==='aprobado'?'aprobado':r.data.estado==='rechazado'?'rechazado':'pendiente';
    }catch(e){
      if(esRed(e)) return 'sinred';
      this.error=/anonymous/i.test(e.message||'')?'Falta activar "Allow anonymous sign-ins" en Supabase (Authentication → Sign In / Providers).'
        :/mi_dispositivo|schema cache|function/i.test(e.message||'')?'Falta aplicar 03_seguridad.sql en la base de datos.':(e.message||String(e));
      return 'error';
    }
  },
  // ¿puede esta tablet guardar ahora? Se pregunta antes de enviar la cola: una tablet sin autorizar no
  // recibe error al modificar, simplemente no cambia nada, y la cola lo daría por enviado.
  async autorizado(){
    if(Date.now()-this.t<20000) return this.ok;
    const e=await this.estado();
    if(e==='sinred' || e==='error') return false; // no se sabe: no se envía nada todavía
    this.t=Date.now(); this.ok=(e==='aprobado'); this.setCache(this.ok);
    return this.ok;
  },
  pintar(html){
    $('#login').classList.remove('hidden'); $('#app').classList.add('hidden');
    $('#userStep').classList.add('hidden'); $('#pinStep').classList.add('hidden');
    const el=$('#dispStep'); el.classList.remove('hidden'); el.innerHTML=html;
  },
  // arranque: resuelve cuando la tablet puede usarse (autorizada, o sin red pero autorizada antes)
  init(){ return new Promise(res=>{ this._listo=res; this.paso(); }); },
  async paso(){
    clearTimeout(this.timer);
    const e=await this.estado();
    if(e==='aprobado' || (e==='sinred' && this.cache())){
      if(e==='aprobado'){ this.ok=true; this.t=Date.now(); this.setCache(true); }
      $('#dispStep').classList.add('hidden'); $('#userStep').classList.remove('hidden');
      const f=this._listo; this._listo=null; if(f) f();
      return;
    }
    const reintentar='<button class="btn-ghost full" style="margin-top:12px" onclick="Disp.paso()">Volver a comprobar</button>';
    if(e==='sinred') this.pintar('<h2 style="margin:0 0 10px">Sin conexión</h2><p style="font-size:17px;color:var(--muted);line-height:1.45">Esta tablet todavía no tiene acceso y hace falta conexión para poner la contraseña de planta.</p>'+reintentar);
    else if(e==='error') this.pintar('<h2 style="margin:0 0 10px">No se puede comprobar la tablet</h2><p style="font-size:17px;color:var(--muted);line-height:1.45">'+esc(this.error)+'</p>'+reintentar);
    else this.pintar(`<h2 style="margin:0 0 10px">Contraseña de planta</h2>
      <p style="font-size:17px;color:var(--muted);line-height:1.45;margin:0 0 14px">Solo se pide una vez en cada tablet. Si no la sabes, pídela en oficina (la ven arriba, en «Clave de planta»).</p>
      <input id="dispNombre" class="buscar" maxlength="60" placeholder="Nombre de esta tablet (p. ej. el puesto)" value="${esc(this.nombre||'')}" style="text-align:center">
      <input id="dispClave" class="buscar" type="password" autocomplete="off" placeholder="Contraseña de planta" style="text-align:center" onkeydown="if(event.key==='Enter')Disp.activar(document.getElementById('dispBtn'))">
      <div id="dispErr" class="pin-err" style="margin-bottom:8px"></div>
      <button id="dispBtn" class="btn-ink full" onclick="Disp.activar(this)">Entrar</button>`);
  },
  async activar(btn){
    const nombre=$('#dispNombre').value.trim(), clave=$('#dispClave').value;
    const err=m=>{ $('#dispErr').textContent=m; };
    if(!nombre) return err('Ponle un nombre a la tablet');
    if(!clave) return err('Escribe la contraseña de planta');
    btn.disabled=true; err('');
    try{
      const {data,error}=await sb.rpc('dispositivo_activar',{p_nombre:nombre,p_clave:clave});
      if(error) return err(esRed(error)?'Sin conexión':'Error: '+error.message);
      if(data && data.ok){ this.nombre=nombre; this.t=0; return this.paso(); }
      const m=data&&data.motivo;
      err(m==='sin_clave'?'Oficina todavía no ha puesto la contraseña de planta'
        :m==='espera'?'Demasiados intentos fallidos. Espera 15 minutos y vuelve a probar'
        :'Contraseña incorrecta');
      $('#dispClave').value='';
    }finally{ btn.disabled=false; }
  }
};

// ============================================================
//  OFFLINE-FIRST: cola local + caché + estado de red
// ============================================================
const Q = {
  key:'molyn_queue', failKey:'molyn_queue_failed', items:[], failed:[], flushing:false,
  load(){
    try{ this.items=JSON.parse(localStorage.getItem(this.key)||'[]'); }catch(e){ this.items=[]; }
    try{ this.failed=JSON.parse(localStorage.getItem(this.failKey)||'[]'); }catch(e){ this.failed=[]; }
    this.badge();
  },
  save(){ try{ localStorage.setItem(this.key, JSON.stringify(this.items)); }catch(e){} this.badge(); },
  saveFailed(){ try{ localStorage.setItem(this.failKey, JSON.stringify(this.failed)); }catch(e){} this.badge(); },
  enqueue(op){ op._id=Date.now()+'_'+Math.random().toString(36).slice(2,7); op._attempts=0; this.items.push(op); this.save(); this.flush(); },
  async exec(op){
    if(op.t==='insert'){ const {error}=await sb.from(op.table).insert(op.payload); if(error) throw error; }
    else if(op.t==='update'){
      let q=sb.from(op.table).update(op.payload);
      for(const k in op.match){ const v=op.match[k]; if(v===null) q=q.is(k,null); else q=q.eq(k,v); }
      const {error}=await q; if(error) throw error;
    }
    else if(op.t==='delete'){
      let q=sb.from(op.table).delete();
      for(const k in op.match){ const v=op.match[k]; if(v===null) q=q.is(k,null); else q=q.eq(k,v); }
      const {error}=await q; if(error) throw error;
    }
    else if(op.t==='consumir'){
      // consumo de una unidad + su reserva. La reserva solo se descuenta si la unidad se ha consumido
      // de verdad con ESTA operación (antes se descontaba aunque otra tablet ya la hubiera consumido).
      if(!op._hecho){
        const {data,error}=await sb.from('unidades').update({estado:'consumida',consumida_at:op.ts}).eq('id',op.id).eq('estado','stock').select('id,sku');
        if(error) throw error;
        let sku=(data&&data[0])?data[0].sku:null;
        if(!data||!data.length){
          // no ha cambiado nada: o ya no estaba en stock, o este mismo envío llegó antes y se perdió la respuesta
          const r=await sb.from('unidades').select('sku,estado,consumida_at').eq('id',op.id).limit(1);
          if(r.error) throw r.error;
          const u=r.data&&r.data[0];
          if(u && u.estado==='consumida' && u.consumida_at && new Date(u.consumida_at).getTime()===new Date(op.ts).getTime()) sku=u.sku;
        }
        op._hecho=true; op._sku=sku||''; this.save();
      }
      if(op._sku) await this.descontarReserva(op._sku);
    }
    else if(op.t==='consumir_reserva'){ await this.descontarReserva(op.sku); } // operaciones antiguas que quedaran en cola
  },
  async descontarReserva(sku){
    // supabase-js no lanza excepción si falla la red: devuelve {error}. Sin comprobarlo, un corte de red
    // daba la reserva por descontada y se perdía.
    const {data,error}=await sb.from('reservas').select('id,cantidad').eq('sku',sku).eq('estado','pendiente').order('created_at').order('id').limit(1);
    if(error) throw error;
    const r=data&&data[0]; if(!r) return;
    if(r.cantidad>1){ const {error}=await sb.from('reservas').update({cantidad:r.cantidad-1}).eq('id',r.id); if(error) throw error; }
    else { const {error}=await sb.from('reservas').update({estado:'consumida'}).eq('id',r.id); if(error) throw error; }
  },
  // ---- operaciones que no se pudieron guardar: verlas, reintentarlas o quitar el aviso ----
  descOp(op){
    const p=op.payload||{}, m=op.match||{};
    const que={fabricacion_eventos:(p.tipo==='fin'?'Fin':'Inicio')+' de fabricación',unidades:'Unidad',turnos:'Turno',paradas:'Parada'}[op.table]
      || (op.t==='consumir'?'Consumo':op.t==='consumir_reserva'?'Reserva':(op.table||op.t));
    const id=p.unidad_id||m.unidad_id||m.id||op.id||op.sku||p.motivo||'';
    return que+(id?' · '+id:'');
  },
  verFallos(){
    let el=$('#fallosModal');
    if(!el){ el=document.createElement('div'); el.id='fallosModal'; el.className='modal'; document.body.appendChild(el); }
    if(!this.failed.length){ el.remove(); return; }
    el.innerHTML=`<div class="modal-box" style="max-height:85vh;overflow:auto">
      <h3>No se pudo guardar (${this.failed.length})</h3>
      <div style="font-size:15px;color:var(--muted);margin-bottom:10px">La base de datos rechazó estas operaciones. Avisa a oficina; cuando esté resuelto, pulsa «Reintentar».</div>
      ${this.failed.map(op=>`<div class="urow"><div style="min-width:0"><div class="uid" style="font-size:16px">${esc(this.descOp(op))}</div>
        <div class="usub">${esc(op._failedAt?new Date(op._failedAt).toLocaleString('es-ES',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}):'')} · ${esc(op._error||'')}</div></div></div>`).join('')}
      <button class="btn-ink full" style="margin-top:14px" onclick="Q.reintentarFallos()">Reintentar</button>
      <button class="btn-ghost full" style="margin-top:8px" onclick="Q.descartarFallos()">Quitar el aviso (oficina ya lo sabe)</button>
      <button class="btn-ghost full" style="margin-top:8px" onclick="Q.cerrarFallos()">Cerrar</button></div>`;
  },
  cerrarFallos(){ const el=$('#fallosModal'); if(el) el.remove(); },
  reintentarFallos(){
    // vuelven a la cola, delante y en su orden, con los intentos a cero
    const ops=this.failed.map(op=>{ const o=Object.assign({},op); delete o._error; delete o._failedAt; o._attempts=0; return o; });
    this.items=ops.concat(this.items); this.failed=[]; this.save(); this.saveFailed(); this.cerrarFallos();
    if(!navigator.onLine){ toast('Sin conexión: se reintentará al volver la red','err'); return; }
    this.flush(true);
  },
  descartarFallos(){
    if(!confirm('Estas operaciones NO se han guardado. ¿Quitar el aviso de todos modos?')) return;
    this.failed=[]; this.saveFailed(); this.cerrarFallos();
  },
  dropInsert(table, matchFn){ this.items=this.items.filter(op=>!(op.t==='insert'&&op.table===table&&matchFn(op.payload))); this.save(); },
  async flush(manual){
    if(this.flushing) return;
    if(!navigator.onLine){ this.badge(); if(manual) toast('Sin conexión','err'); return; }
    if(!this.items.length){ this.badge(); return; }
    this.flushing=true; this.badge();
    // sin acceso no se envía nada (se queda en cola hasta que se ponga la contraseña de planta en la tablet)
    if(!(await Disp.autorizado())){ this.flushing=false; this.badge(); if(manual) toast(Disp.t&&!Disp.ok?'Esta tablet no tiene acceso: vuelve a poner la contraseña de planta':'Sin conexión','err'); return; }
    let ok=0, fail=0;
    while(this.items.length){
      const op=this.items[0];
      try{ await this.exec(op); this.items.shift(); this.save(); ok++; }
      catch(e){
        const msg=(e&&e.message)||String(e);
        // clave duplicada al insertar: el envío anterior sí llegó a la base de datos aunque se
        // perdiera la respuesta (corte de red). Ya está guardado, así que se da por enviado.
        if(op.t==='insert' && e && e.code==='23505'){ this.items.shift(); this.save(); ok++; continue; }
        if(/Failed to fetch|NetworkError|network|fetch|timeout|Load failed/i.test(msg)){ break; }
        // sesión caducada (tablet muchas horas sin red): se renueva y se reintenta en el siguiente ciclo
        if(esSesion(e)){ try{ await sb.auth.refreshSession(); }catch(e2){} break; }
        // "sin permiso": si es porque han retirado el acceso a la tablet, no es un fallo de la operación
        if(e && e.code==='42501'){ Disp.t=0; if(!(await Disp.autorizado())) break; }
        op._attempts=(op._attempts||0)+1;
        if(op._attempts>=5){
          this.items.shift();
          this.failed.push(Object.assign({},op,{_error:msg,_failedAt:new Date().toISOString()}));
          this.saveFailed();
          fail++;
          console.error('Molyn: operación descartada tras 5 intentos', op, msg);
        }else{
          // se deja en su sitio (sin reordenar: el orden importa, p. ej. inicio antes que fin)
          // y se reintenta en el siguiente ciclo de sincronización
          this.save(); break;
        }
      }
    }
    this.flushing=false; this.badge();
    if(manual && ok) toast(ok+' sincronizados','ok');
    if(fail) toast(fail+' operación'+(fail>1?'es':'')+' no se pudo'+(fail>1?'ron':'')+' guardar. Avisa a oficina.','err');
  },
  badge(){
    const n=this.items.length, nf=this.failed.length, bar=$('#syncBar'), txt=$('#syncTxt'), btn=$('#syncBtn');
    if(!bar) return;
    if(Disp.t && !Disp.ok){ bar.className='syncbar err'; txt.textContent='Tablet sin acceso'+(n?' · '+n+' sin enviar (no se pierden)':''); btn.textContent='Poner contraseña'; btn.onclick=()=>location.reload(); btn.classList.remove('hidden'); return; }
    btn.textContent=nf?'Ver errores':'Sincronizar ahora'; btn.onclick=nf?()=>this.verFallos():()=>this.flush(true);
    if(nf){ bar.className='syncbar err'; txt.textContent=nf+' error'+(nf>1?'es':'')+' sin guardar — avisa a oficina'+(n?' · '+n+' pendientes':''); btn.classList.remove('hidden'); return; }
    if(!navigator.onLine){ bar.className='syncbar off'; txt.textContent='Sin conexión'+(n?' · '+n+' sin enviar':''); btn.classList.toggle('hidden', n===0); }
    else if(n){ bar.className='syncbar pend'; txt.textContent=n+' sin enviar'; btn.classList.remove('hidden'); }
    else { bar.className='syncbar ok'; txt.textContent='Conectado'; btn.classList.add('hidden'); }
  }
};
// ---------- ESTÁNDARES de trabajo: qué hacer cuando pasa un problema concreto ----------
// Para añadir uno nuevo: crear su página en estandares/ y añadir una línea aquí (y en Oficina).
const ESTANDARES=[
  {archivo:'estandares/turno-puesto.html', titulo:'Turno en el puesto',
   problema:'De Comenzar a Finalizar: escanear y terminar el lote, paradas y sus motivos, paradas automáticas, qué hacer si quedó trabajo abierto y los mensajes de la tablet.'},
  {archivo:'estandares/consumo-nucleos.html', titulo:'Consumir núcleos',
   problema:'Encargado: cuándo y cómo consumir en la tablet, primero los más antiguos, qué hacer si avisa de maduración y los mensajes de error.'},
  {archivo:'estandares/recuento-stock.html', titulo:'Inventario y recuento de stock',
   problema:'Recuento cíclico (lunes y jueves) e inventario completo con la hoja de QR: contar maduros y madurando en la tablet, revisar el cuadre con oficina y aplicar los ajustes.'},
  {archivo:'estandares/etiquetas.html', titulo:'Las etiquetas no cuadran con el corte',
   problema:'Salen menos núcleos que etiquetas (19 lanzados, salen 18), sale uno de más, o se pierde o se rompe una etiqueta.'},
  {archivo:'estandares/tablet-planta.html', titulo:'La tablet de planta',
   problema:'Qué significa cada color de la barra de arriba, la cámara que no abre, la pantalla, la sesión y cómo actualizar la app.'},
];
const Est={
  abrir(){ this.volver(); $('#estModal').classList.remove('hidden'); },
  cerrar(){ $('#estModal').classList.add('hidden'); $('#estFrame').src='about:blank'; },
  volver(){
    $('#estTit').textContent='Estándares de trabajo';
    $('#estVolver').classList.add('hidden'); $('#estFrame').classList.add('hidden'); $('#estFrame').src='about:blank';
    $('#estLista').classList.remove('hidden');
    $('#estLista').innerHTML=ESTANDARES.map((e,i)=>`<button class="est-item" onclick="Est.ver(${i})">
      <span class="t">${esc(e.titulo)}</span><span class="d">${esc(e.problema)}</span><span class="v">Ver qué hacer ›</span></button>`).join('');
  },
  ver(i){
    const e=ESTANDARES[i]; if(!e) return;
    $('#estTit').textContent=e.titulo;
    $('#estLista').classList.add('hidden'); $('#estVolver').classList.remove('hidden');
    const f=$('#estFrame'); f.src=e.archivo+'?v='+Date.now(); /* ?v=: siempre la última versión; sin red, el service worker da la guardada */ f.classList.remove('hidden');
  }
};

function qInsert(table,payload){ Q.enqueue({t:'insert',table,payload}); }
function qUpdate(table,match,payload){ Q.enqueue({t:'update',table,match,payload}); }
function qDelete(table,match){ Q.enqueue({t:'delete',table,match}); }
function qConsumir(id,ts){ Q.enqueue({t:'consumir',id,ts}); }

const Cache={
  set(k,v){ try{ localStorage.setItem('molyn_c_'+k, JSON.stringify(v)); }catch(e){} },
  get(k){ try{ return JSON.parse(localStorage.getItem('molyn_c_'+k)); }catch(e){ return null; } }
};
async function readCached(k, fn){
  try{ const v=await fn(); if(v!=null){ Cache.set(k,v); return v; } }
  catch(e){}
  const c=Cache.get(k); return c!=null? c : null;
}
// Supabase devuelve como mucho 1000 filas por consulta: esto pagina hasta traerlas todas.
// 'order' debe dar un orden estable (si no, al paginar se pueden saltar o repetir filas).
async function selAll(build, order){
  let out=[], from=0; const size=1000;
  while(true){
    let q=build(); (order||[]).forEach(c=>{ q=q.order(c); });
    const {data,error}=await q.range(from,from+size-1);
    if(error) throw error;
    out=out.concat(data||[]);
    if(!data||data.length<size) break;
    from+=size;
  }
  return out;
}
// fecha YYYY-MM-DD en hora LOCAL (toISOString usa UTC y de 00:00 a 02:00 da el día anterior)
function inicioHoyIso(){ const d=new Date(); d.setHours(0,0,0,0); return d.toISOString(); }
function ymdLocal(d){ return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'); }

// mantiene la pantalla encendida con la app abierta: si la tablet se bloquea, el JS se congela y
// dejan de correr los cronómetros, la parada automática y la sincronización
const Wake={ lock:null,
  async on(){
    try{
      if(!('wakeLock' in navigator) || this.lock || document.visibilityState!=='visible') return;
      this.lock=await navigator.wakeLock.request('screen');
      this.lock.addEventListener('release',()=>{ this.lock=null; });
    }catch(e){ this.lock=null; }
  }
};
document.addEventListener('visibilitychange',()=>{
  if(document.visibilityState!=='visible') return;
  if(!$('#app').classList.contains('hidden')) Wake.on();
  Q.flush(); // al volver a la app, envía lo que quedó pendiente mientras estaba en segundo plano
});

window.addEventListener('online', ()=>{ Q.badge(); Q.flush(); toast('Conexión recuperada','ok'); });
window.addEventListener('offline', ()=>{ Q.badge(); toast('Sin conexión — se guardará local','err'); });

const $ = s => document.querySelector(s);
let _toastT=null;
// avisos de escaneo: el mismo mensaje repetido en 30 s no vuelve a salir (solo suena el pitido)
const _escRep=new Map();
function avisoEscaneo(msg){ const n=Date.now(), p=_escRep.get(msg); _escRep.set(msg,n); if(p&&n-p<30000) return; toast(msg,'err'); }
function fechaHoraES(d){ try{ return new Date(d).toLocaleString('es-ES',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}); }catch(e){ return ''; } }
// mensaje claro para una etiqueta OTxxxxx-nnnn que no existe: mira cómo está su OT
async function porQueNoExiste(code){
  const m=/^(OT\d+)-\d+$/.exec(String(code)); const base='Código no reconocido: '+code;
  if(!m) return base;
  try{
    const {data,error}=await sb.from('ordenes').select('estado,cerrada_at').eq('ot',m[1]).limit(1);
    if(error) return base;
    const o=data&&data[0];
    if(!o) return code+': la OT '+m[1]+' no existe. Destruye la etiqueta.';
    const cuando=o.cerrada_at?' el '+fechaHoraES(o.cerrada_at):'';
    if(o.estado==='anulada') return code+': la OT '+m[1]+' fue ANULADA'+cuando+'. Destruye la etiqueta.';
    if(o.estado==='cerrada') return code+': esta unidad ya no existe, la OT '+m[1]+' se cerró'+cuando+' sin ella. Destruye la etiqueta.';
    return base;
  }catch(e){ return base; }
}
function toast(msg, type){const t=$('#toast');t.textContent=msg;t.className='toast show '+(type||'');clearTimeout(_toastT);
  let ms=type==='err'?4000:2200;
  if(typeof Soporte!=='undefined'){ Soporte.aviso(msg,type);
    // en los errores (con red), un botón para avisar a oficina con ese mismo mensaje
    if(type==='err'&&navigator.onLine&&Soporte.cfg&&$('#app')&&!$('#app').classList.contains('hidden')){ Soporte._ultErr=String(msg); const b=document.createElement('button'); b.className='toast-avisar'; b.textContent='Avisar de este error'; b.onclick=()=>{ t.className='toast'; Soporte.abrir(Soporte._ultErr); }; t.appendChild(b); ms=7000; } }
  _toastT=setTimeout(()=>t.className='toast',ms)}

const AV_COLORS = {operario:['#F7E8E0','#B0552F'], encargado:['#E1EAEF','#3C6375']};
const ROL_LBL = {operario:'Operario', encargado:'Encargado'};

const Login = {
  // "users" mezcla puestos de trabajo (login compartido, sin persona concreta)
  // y encargados (login personal, como antes). Los operarios ya no inician
  // sesión individual: se fichan como parte de un puesto.
  users: [], sel: null, pin: '', fallos: 0, bloqueoHasta: 0,
  // la sesión de un PUESTO se guarda en localStorage (tablet fija del puesto: sobrevive a cerrar
  // la app o reiniciar la tablet); la del ENCARGADO solo en sessionStorage (PIN personal)
  savedUser(){
    try{ const s=sessionStorage.getItem('molyn_user')||localStorage.getItem('molyn_puesto_user'); return s?JSON.parse(s):null; }catch(e){ return null; }
  },
  // puestos y encargados (sin el PIN: solo cuántas cifras tiene). Los devuelve el servidor solo a tablets autorizadas.
  async lista(){
    const {data,error}=await sb.rpc('planta_usuarios');
    if(error) throw error;
    return (data||[]).map(u=>({id:/^\d+$/.test(String(u.id))?Number(u.id):u.id, nombre:u.nombre, tipo:u.tipo, activo:u.activo!==false, pin_len:Number(u.pin_len)||0}))
      .sort((x,y)=>(x.tipo===y.tipo?0:x.tipo==='puesto'?-1:1)||String(x.nombre||'').localeCompare(String(y.nombre||'')));
  },
  async init(){
    try{ localStorage.removeItem('molyn_c_login_users'); }catch(e){} // la caché antigua guardaba los PIN
    const saved = this.savedUser();
    if(saved){
      this.enter(saved);
      // si en Oficina han desactivado o borrado este puesto/encargado, se cierra la sesión guardada
      this.lista().then(us=>{
        const u=us.find(x=>x.tipo===saved.tipo && String(x.id)===String(saved.id));
        if(!u || !u.activo){
          try{ sessionStorage.removeItem('molyn_user'); localStorage.removeItem('molyn_puesto_user'); }catch(e){}
          alert('Este usuario ya no está activo. Vuelve a elegir usuario.'); location.reload();
        }
      }).catch(()=>{});
      return;
    }
    // si no hay red al abrir la app, se usa la última lista conocida (para entrar hace falta red: el PIN lo comprueba el servidor)
    const users = await readCached('login_users2', async()=>(await this.lista()).filter(u=>u.activo));
    if(!users){ $('#usersList').innerHTML='<div class="vacio" style="grid-column:1/-1;text-align:center">No se pudo conectar con el servidor. Comprueba la conexión y <a href="#" onclick="event.preventDefault();location.reload()">vuelve a intentarlo</a>.</div>'; return; }
    this.users = users;
    this.renderUsers();
  },
  renderUsers(){
    const c = $('#usersList');
    c.innerHTML = this.users.map((u,i)=>{
      const esPuesto = u.tipo==='puesto';
      const [bg,fg] = esPuesto ? AV_COLORS.operario : (AV_COLORS.encargado||AV_COLORS.operario);
      const ini = (u.nombre||'?').trim().charAt(0).toUpperCase();
      return `<div class="ucard" onclick="Login.pick(${i})">
        <div class="av" style="background:${bg};color:${fg}">${ini}</div>
        <div class="nm">${esc(u.nombre)}</div>
        <div class="rl">${esPuesto?'Puesto':'Encargado'}</div></div>`;
    }).join('');
  },
  pick(i){
    this.sel = this.users[i]; this.pin='';
    // puesto creado en Oficina "sin PIN": entra directamente (antes se quedaba bloqueado en el teclado)
    if(!this.sel.pin_len){ this.check(); return; }
    $('#userStep').classList.add('hidden');
    $('#pinStep').classList.remove('hidden');
    $('#pinName').textContent = this.sel.nombre;
    $('#pinErr').textContent='';
    this.renderPad(); this.renderDots();
  },
  renderPad(){
    const keys = ['1','2','3','4','5','6','7','8','9','','0','⌫'];
    $('#keys').innerHTML = keys.map(k=>{
      if(k==='') return `<div></div>`;
      return `<button onclick="Login.key('${k}')">${k}</button>`;
    }).join('');
  },
  renderDots(){
    const n = this.sel ? Math.max(4, this.sel.pin_len||0) : 4;
    let h=''; for(let i=0;i<n;i++) h+=`<i class="${i<this.pin.length?'on':''}"></i>`;
    $('#pinDots').innerHTML = h;
  },
  key(k){
    const espera=Math.ceil((this.bloqueoHasta-Date.now())/1000);
    if(espera>0){ $('#pinErr').textContent='Demasiados intentos. Espera '+espera+' s'; return; }
    if(k==='⌫'){ this.pin=this.pin.slice(0,-1); }
    else if(this.pin.length < 8){ this.pin+=k; }
    this.renderDots();
    if(this.pin.length === this.sel.pin_len) this.check();
  },
  // el PIN lo comprueba el servidor (la tablet no lo conoce); tras 5 fallos seguidos hace esperar
  async check(){
    if(this._chk || !this.sel) return; this._chk=true;
    const sel=this.sel;
    const aviso=m=>{ $('#pinErr').textContent=m; if($('#pinStep').classList.contains('hidden')) toast(m,'err'); };
    try{
      const {data,error}=await sb.rpc('planta_login',{p_tipo:sel.tipo,p_id:String(sel.id),p_pin:this.pin});
      if(error){ aviso(esRed(error)?'Sin conexión: no se puede comprobar el PIN':'Error: '+error.message); this.pin=''; this.renderDots(); return; }
      if(data && data.ok){
        const u = {id:sel.id, nombre:sel.nombre, tipo:sel.tipo};
        try{
          if(u.tipo==='puesto') localStorage.setItem('molyn_puesto_user', JSON.stringify(u));
          else sessionStorage.setItem('molyn_user', JSON.stringify(u));
        }catch(e){}
        this.enter(u);
      }else{
        const espera=Number(data&&data.espera)||0;
        if(data && data.inactivo) aviso('Este usuario ya no está activo');
        else if(espera>0){ this.bloqueoHasta=Date.now()+espera*1000; aviso('Demasiados intentos. Espera '+espera+' s'); }
        else aviso('PIN incorrecto');
        this.pin=''; this.renderDots(); beep(false);
      }
    }finally{ this._chk=false; }
  },
  back(){
    this.sel=null; this.pin='';
    $('#pinStep').classList.add('hidden');
    $('#userStep').classList.remove('hidden');
  },
  enter(u){
    $('#login').classList.add('hidden');
    $('#app').classList.remove('hidden');
    $('#whoName').innerHTML = `<b>${esc((u.nombre||'').split(' ')[0])}</b>`;
    Wake.on(); Soporte.enviarPendientes();
    const esPuesto = u.tipo==='puesto';
    $('#viewOperario').classList.toggle('hidden', !esPuesto);
    $('#viewEncargado').classList.toggle('hidden', esPuesto);
    if(esPuesto) Op.init(u);
    else Enc.init(u);
  },
  logout(){
    if(typeof Op!=='undefined' && Op.user && (Op.serie || Op.enCurso.size)){
      if(!confirm('Tienes trabajo en curso en este puesto. Si sales, seguirá abierto y lo recuperarás al volver a entrar.\n\n¿Salir igualmente?')) return;
    }
    try{ sessionStorage.removeItem('molyn_user'); localStorage.removeItem('molyn_puesto_user'); }catch(e){}
    location.reload();
  }
};
function esc(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}

// ============================================================
//  SOPORTE · INCIDENCIAS
// ============================================================
// Soporte técnico dentro de la aplicación: quien tiene un problema (un error, un resultado raro…) lo cuenta y la
// aplicación adjunta sola lo necesario para reproducirlo (pantalla, dispositivo, últimos avisos y errores, contexto).
// Solo lo ven quien lo envía y un administrador, que lo gestiona (estado + respuesta). Tabla: incidencias (04_incidencias.sql).
const Soporte = {
  cfg:null, avisos:[], errores:[], captura:null, lista:[], enviando:false, filtro:'abiertas',
  ESTADOS:{nueva:'Nueva',en_revision:'En revisión',resuelta:'Resuelta',no_posible:'No es posible',mas_datos:'Necesito más datos'},
  COLOR:{nueva:'#B85C38',en_revision:'#3C6375',resuelta:'#2E7D45',no_posible:'#6E7473',mas_datos:'#8A5E12'},
  // cfg: {origen, esAdmin(), autor(), pantalla(), extra(), ui:{abrir(tit), body(html), cerrar()}, grande:boolean}
  init(cfg){
    this.cfg=cfg;
    // los errores internos del navegador (los que no salen en pantalla) también se guardan para el informe
    window.addEventListener('error',e=>this.error('js',(e.message||'error')+(e.filename?' ('+String(e.filename).split('/').pop()+':'+e.lineno+')':'')));
    window.addEventListener('unhandledrejection',e=>this.error('promesa',(e.reason&&e.reason.message)||String(e.reason||'')));
    const ce=console.error; console.error=(...a)=>{ try{ this.error('consola',a.map(x=>x&&x.message?x.message:(typeof x==='object'?JSON.stringify(x):String(x))).join(' ')); }catch(_){} ce.apply(console,a); };
  },
  _hora(){ return new Date().toLocaleTimeString('es-ES',{hour:'2-digit',minute:'2-digit',second:'2-digit'}); },
  aviso(msg,tipo){ this.avisos.push({h:this._hora(),tipo:tipo||'info',msg:String(msg).slice(0,300)}); if(this.avisos.length>15) this.avisos.shift(); },
  error(origen,msg){ this.errores.push({h:this._hora(),origen,msg:String(msg).slice(0,400)}); if(this.errores.length>10) this.errores.shift(); },
  contexto(){
    const c=this.cfg||{};
    let extra={}; try{ extra=(c.extra&&c.extra())||{}; }catch(e){ extra={error_contexto:String(e.message||e)}; }
    return {
      app:c.origen, entorno:(typeof ES_PRUEBAS!=='undefined'&&ES_PRUEBAS)?'pruebas':'real',
      pantalla:(c.pantalla&&c.pantalla())||'', version:document.lastModified,
      fecha:new Date().toISOString(), hora_local:new Date().toLocaleString('es-ES'),
      navegador:navigator.userAgent, ventana:innerWidth+'x'+innerHeight, conexion:navigator.onLine?'con red':'SIN red',
      avisos_recientes:this.avisos.slice(), errores_recientes:this.errores.slice(), ...extra
    };
  },
  // ---- pantalla de enviar ----
  abrir(msgError){
    const g=this.cfg.grande, fs=g?'17px':'14px';
    this.captura=null;
    this.cfg.ui.abrir('Informar de un problema');
    const ult=msgError||(this.avisos.slice().reverse().find(a=>a.tipo==='err')||{}).msg||'';
    this.cfg.ui.body(`
      <div style="font-size:${g?'16px':'13px'};color:var(--muted);margin-bottom:10px">Cuéntanos qué estabas haciendo y qué ha pasado. La aplicación adjunta sola la pantalla, el dispositivo y los últimos avisos.</div>
      ${ult?`<div style="background:var(--red-soft,#F8E2DC);color:var(--red,#B23A22);border-radius:8px;padding:10px 12px;font-size:${g?'15px':'13px'};margin-bottom:10px"><b>Último error en pantalla:</b> ${esc(ult)}</div>`:''}
      <textarea id="sopTexto" rows="5" placeholder="Por ejemplo: «al lanzar este parte me sale esto»…" style="width:100%;padding:12px;border:1px solid var(--border);border-radius:8px;font-size:${fs};font-family:inherit;resize:vertical">${msgError?esc('Me ha salido este error: '+msgError+'\n\n'):''}</textarea>
      <div style="display:flex;gap:8px;align-items:center;margin:10px 0;flex-wrap:wrap">
        <label style="${this._btnSec()}cursor:pointer">📷 Adjuntar captura<input id="sopFile" type="file" accept="image/*" style="display:none" onchange="Soporte.archivo(this.files[0])"></label>
        <span id="sopCapEst" style="font-size:${g?'15px':'12px'};color:var(--muted)">También puedes pegar una imagen en el cuadro de texto.</span>
      </div>
      <div id="sopCapImg"></div>
      <div id="sopErr" style="color:var(--red,#B23A22);font-size:${g?'15px':'13px'};min-height:18px"></div>
      <button id="sopEnviar" class="${g?'btn-ink full':'chip'}" ${g?'':'style="padding:11px 18px"'} onclick="Soporte.enviar()">Enviar</button>
      ${g?`<button class="btn-ghost full" onclick="Soporte.cfg.ui.cerrar()">Cancelar</button>`:''}
      <div style="border-top:1px solid var(--border);margin-top:16px;padding-top:12px"><div id="sopMias"><div class="vacio" style="padding:8px 0;text-align:left">Cargando tus incidencias…</div></div></div>`);
    const ta=$('#sopTexto');
    ta.addEventListener('paste',e=>{ const it=[...(e.clipboardData&&e.clipboardData.items||[])].find(i=>i.type.indexOf('image')===0); if(it){ e.preventDefault(); this.archivo(it.getAsFile()); } });
    this.pintarMias();
  },
  _btnSec(){ return this.cfg.grande?'background:var(--surf2);color:var(--ink);border-radius:8px;padding:14px 16px;font-weight:700;font-size:16px;':'background:var(--surf2);color:var(--ink);border:1px solid var(--border);border-radius:6px;padding:9px 14px;font-weight:600;font-size:13px;'; },
  // reduce la imagen (lado mayor 1280 px, JPEG 70 %) para que ocupe poco
  archivo(f){
    if(!f) return;
    const est=$('#sopCapEst'); if(est) est.textContent='Preparando imagen…';
    const rd=new FileReader();
    rd.onload=()=>{ const im=new Image(); im.onload=()=>{
      const k=Math.min(1,1280/Math.max(im.width,im.height)), cv=document.createElement('canvas');
      cv.width=Math.round(im.width*k); cv.height=Math.round(im.height*k);
      const x=cv.getContext('2d'); x.fillStyle='#fff'; x.fillRect(0,0,cv.width,cv.height); x.drawImage(im,0,0,cv.width,cv.height);
      let q=0.7, d=cv.toDataURL('image/jpeg',q); while(d.length>800000&&q>0.3){ q-=0.15; d=cv.toDataURL('image/jpeg',q); }
      if(d.length>850000){ if(est) est.textContent='La imagen es demasiado grande'; return; }
      this.captura=d;
      if(est) est.textContent='Captura adjunta ('+Math.round(d.length/1024)+' KB)';
      const box=$('#sopCapImg'); if(box) box.innerHTML=`<img src="${d}" style="max-width:100%;max-height:200px;border-radius:8px;border:1px solid var(--border);margin-bottom:8px"><div><a href="#" onclick="event.preventDefault();Soporte.captura=null;$('#sopCapImg').innerHTML='';$('#sopCapEst').textContent='Sin captura'" style="font-size:12px;color:var(--muted)">Quitar captura</a></div>`;
    }; im.onerror=()=>{ if(est) est.textContent='No se pudo leer la imagen'; }; im.src=rd.result; };
    rd.readAsDataURL(f);
  },
  async enviar(){
    if(this.enviando) return;
    const texto=($('#sopTexto').value||'').trim(), err=$('#sopErr');
    if(!texto){ err.textContent='Cuéntanos qué ha pasado.'; return; }
    const fila={origen:this.cfg.origen,autor:(this.cfg.autor&&this.cfg.autor())||null,texto:texto.slice(0,6000),contexto:this.contexto(),captura:this.captura||null};
    this.enviando=true; $('#sopEnviar').disabled=true; err.textContent='';
    try{
      const {error}=await sb.from('incidencias').insert(fila);
      if(error) throw error;
      this.cfg.ui.cerrar(); toast('Incidencia enviada. Gracias.','ok');
      if(this.cfg.esAdmin&&this.cfg.esAdmin()) this.refrescarInsignia();
    }catch(e){
      const m=String((e&&e.message)||e);
      if(/incidencias/.test(m)&&/(relation|schema cache|does not exist)/i.test(m)) err.textContent='Falta aplicar 04_incidencias.sql en la base de datos.';
      else if(!navigator.onLine||/fetch|network|Failed/i.test(m)){ this.guardarLocal(fila); this.cfg.ui.cerrar(); toast('Sin conexión: la incidencia se enviará al volver la red','err'); }
      else err.textContent='No se pudo enviar: '+m;
    }finally{ this.enviando=false; const b=$('#sopEnviar'); if(b) b.disabled=false; }
  },
  // sin red: se guarda en el dispositivo y se envía sola cuando vuelve
  guardarLocal(f){ try{ const a=JSON.parse(localStorage.getItem('molyn_inc_pend')||'[]'); a.push(f); localStorage.setItem('molyn_inc_pend',JSON.stringify(a.slice(-5))); }catch(e){} },
  async enviarPendientes(){
    let a=[]; try{ a=JSON.parse(localStorage.getItem('molyn_inc_pend')||'[]'); }catch(e){}
    if(!a.length||!navigator.onLine) return;
    const resto=[];
    for(const f of a){ try{ const {error}=await sb.from('incidencias').insert(f); if(error) resto.push(f); }catch(e){ resto.push(f); } }
    try{ if(resto.length) localStorage.setItem('molyn_inc_pend',JSON.stringify(resto)); else localStorage.removeItem('molyn_inc_pend'); }catch(e){}
    if(resto.length<a.length) toast('Incidencia enviada','ok');
  },
  // ---- lo que he enviado ----
  async cargar(){
    const {data,error}=await sb.from('incidencias').select('id,creada_at,origen,autor,texto,estado,respuesta,respondida_at,actualizada_at,contexto').order('creada_at',{ascending:false}).limit(200);
    if(error) throw error;
    this.lista=data||[]; return this.lista;
  },
  async pintarMias(){
    const box=$('#sopMias'); if(!box) return;
    try{
      const l=await this.cargar(), g=this.cfg.grande;
      const mias=this.cfg.esAdmin&&this.cfg.esAdmin()?[]:l;
      if(!mias.length){ box.innerHTML=''; return; }
      box.innerHTML=`<div style="font-weight:800;font-size:${g?'17px':'14px'};margin-bottom:8px">Mis incidencias (${mias.length})</div>`+mias.slice(0,15).map(i=>this.filaMia(i)).join('');
    }catch(e){ box.innerHTML=''; }
  },
  filaMia(i){
    const g=this.cfg.grande, f=new Date(i.actualizada_at||i.creada_at).toLocaleString('es-ES',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
    return `<div onclick="Soporte.detalle(${i.id})" style="border:1px solid var(--border);border-radius:8px;padding:10px 12px;margin-bottom:8px;font-size:${g?'15px':'13px'};cursor:pointer">
      <div style="display:flex;justify-content:space-between;gap:8px"><span style="color:var(--muted)">#${i.id} · ${f}</span><b style="color:${this.COLOR[i.estado]||'inherit'}">${esc(this.ESTADOS[i.estado]||i.estado)}</b></div>
      <div style="margin-top:4px;white-space:pre-wrap">${esc(String(i.texto).slice(0,120))}${String(i.texto).length>120?'…':''}</div>
      ${i.respuesta?`<div style="margin-top:6px;color:var(--muted)">↳ ${esc(String(i.respuesta).slice(0,100))}</div>`:''}
    </div>`;
  },
  // ---- administrador: gestión (solo Oficina) ----
  async refrescarInsignia(){
    if(!(this.cfg&&this.cfg.esAdmin&&this.cfg.esAdmin())) return;
    try{
      const {count,error}=await sb.from('incidencias').select('id',{count:'exact',head:true}).eq('estado','nueva');
      if(error) return;
      const b=$('#incInsignia'); if(b){ b.textContent=count||''; b.style.display=count?'inline-block':'none'; }
    }catch(e){}
  },
  async verLista(){
    const box=$('#incLista'); if(!box) return;
    const adm=this.cfg.esAdmin();
    try{
      await this.cargar(); this.refrescarInsignia();
      const abiertas=['nueva','en_revision','mas_datos'];
      const l=this.filtro==='abiertas'?this.lista.filter(i=>abiertas.includes(i.estado)):this.lista;
      const f=(k,t)=>`<button class="chip" style="background:${this.filtro===k?'var(--terra)':'var(--surf2)'};color:${this.filtro===k?'#fff':'var(--ink)'}" onclick="Soporte.filtro='${k}';Soporte.verLista()">${t}</button>`;
      box.innerHTML=`<div style="display:flex;gap:8px;margin-bottom:12px">${f('abiertas','Abiertas')}${f('todas','Todas')}</div>`+
        (l.length?l.map(i=>`<div class="card" style="padding:12px 16px;cursor:pointer;margin-bottom:10px" onclick="Soporte.detalle(${i.id})">
          <div style="display:flex;justify-content:space-between;gap:10px;font-size:12px;color:var(--muted)"><span>#${i.id} · ${new Date(i.creada_at).toLocaleString('es-ES',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})} · ${i.origen==='planta'?'Planta':'Oficina'}${adm?' · '+esc(i.autor||''):''}</span>
          <b style="color:${this.COLOR[i.estado]||'inherit'}">${esc(this.ESTADOS[i.estado]||i.estado)}</b></div>
          <div style="margin-top:6px;font-size:14px">${esc(String(i.texto).slice(0,200))}${String(i.texto).length>200?'…':''}</div></div>`).join('')
        :`<div class="vacio">${adm?'No hay incidencias '+(this.filtro==='abiertas'?'abiertas':''):'No has enviado ninguna incidencia'}.</div>`);
    }catch(e){ const m=String(e.message||e); box.innerHTML='<div class="vacio">'+(/incidencias/.test(m)&&/(relation|schema cache|does not exist)/i.test(m)?'Falta aplicar 04_incidencias.sql en la base de datos.':'Error: '+esc(m))+'</div>'; }
  },
  // conversación: el texto original es el primer mensaje; después, las respuestas de soporte y las de quien la envió
  burbujas(i,msgs){
    const g=this.cfg.grande, fs=g?'15px':'13px', fh=d=>new Date(d).toLocaleString('es-ES',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
    const b=(de,autor,fecha,txt)=>`<div style="display:flex;justify-content:${de==='admin'?'flex-start':'flex-end'};margin-bottom:8px"><div style="max-width:88%;background:${de==='admin'?'#E1EAEF':'var(--surf2)'};border-radius:10px;padding:9px 12px;font-size:${fs}">
      <div style="font-size:${g?'13px':'11px'};color:var(--muted);margin-bottom:3px">${de==='admin'?'Soporte':esc(autor||'')} · ${fh(fecha)}</div><div style="white-space:pre-wrap;word-break:break-word">${esc(txt)}</div></div></div>`;
    return b('usuario',i.autor,i.creada_at,i.texto)+msgs.map(m=>b(m.de,m.autor,m.creado_at,m.texto)).join('');
  },
  async detalle(id){
    this.cfg.ui.abrir('Incidencia #'+id);
    try{
      const {data:fl,error}=await sb.from('incidencias').select('*').eq('id',id).limit(1);
      if(error) throw error;
      const i=fl&&fl[0]; if(!i) throw new Error('no se encuentra la incidencia');
      const {data:msgs,error:e2}=await sb.from('incidencia_mensajes').select('*').eq('incidencia_id',id).order('creado_at',{ascending:true});
      if(e2) throw e2;
      const adm=this.cfg.esAdmin(), est=this.ESTADOS, g=this.cfg.grande, cerrada=['resuelta','no_posible'].includes(i.estado);
      this._det=i; this._msgs=msgs||[];
      const caja=`<textarea id="incResp" rows="3" placeholder="${adm?'Tu respuesta (opcional si solo cambias el estado)':'Escribe tu respuesta…'}" style="width:100%;padding:10px;border:1px solid var(--border);border-radius:8px;font-family:inherit;font-size:${g?'16px':'14px'}"></textarea>`;
      this.cfg.ui.body(`
        <div style="font-size:${g?'14px':'12px'};color:var(--muted);margin-bottom:8px">${new Date(i.creada_at).toLocaleString('es-ES')} · ${i.origen==='planta'?'Planta':'Oficina'} · <b style="color:${this.COLOR[i.estado]}">${esc(est[i.estado]||i.estado)}</b></div>
        ${this.burbujas(i,this._msgs)}
        ${i.captura?`<a href="${i.captura}" target="_blank"><img src="${i.captura}" style="max-width:100%;border-radius:8px;border:1px solid var(--border);margin:4px 0 12px"></a>`:''}
        ${adm?`<details style="margin-bottom:12px"><summary style="cursor:pointer;font-weight:700;font-size:13px">Información técnica adjunta</summary>
          <pre style="font-size:11px;white-space:pre-wrap;word-break:break-word;background:var(--surf2);border-radius:8px;padding:10px;margin-top:8px;max-height:260px;overflow:auto">${esc(JSON.stringify(i.contexto,null,2))}</pre></details>`:''}
        ${adm?`<div style="border-top:1px solid var(--border);padding-top:12px">
          ${caja}
          <div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap;align-items:center">
            <select id="incEst" style="padding:9px 10px;border:1px solid var(--border);border-radius:6px;font-family:inherit">${Object.keys(est).map(k=>`<option value="${k}" ${k===i.estado?'selected':''}>${est[k]}</option>`).join('')}</select>
            <button class="chip" onclick="Soporte.responder(${i.id})">Enviar / guardar</button>
            <button class="chip" style="background:var(--surf2);color:var(--ink);border:1px solid var(--border)" onclick="Soporte.copiar()">Copiar informe</button>
            <button class="chip" style="background:var(--surf2);color:var(--red);border:1px solid var(--border);margin-left:auto" onclick="Soporte.borrar(${i.id})">Borrar</button></div></div>`
        :(cerrada?`<div style="background:var(--surf2);border-radius:8px;padding:10px 12px;font-size:${g?'15px':'13px'}">Esta incidencia está <b>${esc(est[i.estado].toLowerCase())}</b>. Si sigue el problema, envía una nueva.</div>`
          :`<div style="border-top:1px solid var(--border);padding-top:12px">${caja}<button class="${g?'btn-ink full':'chip'}" ${g?'':'style="margin-top:10px"'} onclick="Soporte.responder(${i.id})">Responder</button></div>`)}
        ${adm?'':`<button class="${g?'btn-ghost full':'chip'}" ${g?'':'style="background:var(--surf2);color:var(--ink);margin-top:10px"'} onclick="Soporte.abrir()">← Volver</button>`}`);
      const bd=$('#modalBody')||$('#soporteBody'); if(bd) bd.scrollTop=bd.scrollHeight;
    }catch(e){ this.cfg.ui.body('<div class="vacio">Error: '+esc(e.message||e)+'</div>'); }
  },
  async responder(id){
    const adm=this.cfg.esAdmin(), texto=($('#incResp').value||'').trim(), estado=adm?$('#incEst').value:null;
    if(!adm&&!texto){ toast('Escribe algo','err'); return; }
    if(adm&&!texto&&estado===(this._det||{}).estado){ toast('No hay nada que guardar','err'); return; }
    try{
      const {error}=await sb.rpc('incidencia_responder',{p_id:id,p_texto:texto||null,p_estado:estado});
      if(error) throw error;
      toast(adm?'Guardado':'Respuesta enviada','ok');
      if(adm){ this.detalle(id); this.verLista(); } else this.detalle(id);
    }catch(e){ toast('No se pudo enviar: '+(e.message||e),'err'); }
  },
  async borrar(id){
    if(!confirm('¿Borrar esta incidencia para siempre?')) return;
    try{ const {data,error}=await sb.from('incidencias').delete().eq('id',id).select('id'); if(error) throw error; if(!data||!data.length) throw new Error('no se ha borrado'); this.cfg.ui.cerrar(); this.verLista(); }
    catch(e){ toast('No se pudo borrar: '+(e.message||e),'err'); }
  },
  // texto listo para pegar (por ejemplo, para pasárselo a quien lo va a diagnosticar)
  copiar(){
    const i=this._det; if(!i) return;
    const t=`INCIDENCIA #${i.id} · ${new Date(i.creada_at).toLocaleString('es-ES')} · ${i.origen} · ${i.autor||''}\nEstado: ${this.ESTADOS[i.estado]||i.estado}\n\n${i.texto}\n\n--- información técnica ---\n${JSON.stringify(i.contexto,null,2)}${i.captura?'\n\n(lleva captura de pantalla adjunta en la aplicación)':''}`;
    const ok=()=>toast('Informe copiado','ok');
    if(navigator.clipboard&&navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(ok,()=>this._copiaVieja(t,ok)); else this._copiaVieja(t,ok);
  },
  _copiaVieja(t,ok){ const a=document.createElement('textarea'); a.value=t; document.body.appendChild(a); a.select(); try{ document.execCommand('copy'); ok(); }catch(e){ toast('No se pudo copiar','err'); } a.remove(); }
};
window.addEventListener('online',()=>Soporte.enviarPendientes());

Soporte.init({
  origen:'planta', grande:true,
  esAdmin:()=>false,
  autor:()=>{ const u=Login.savedUser(); return u?(u.tipo==='puesto'?'Puesto ':'Encargado ')+(u.nombre||''):null; },
  pantalla:()=>{ const u=Login.savedUser(); return !u?'login':(u.tipo==='puesto'?'operario':'encargado'); },
  extra:()=>{
    const u=Login.savedUser(), x={usuario:u?{tipo:u.tipo,nombre:u.nombre}:null,cola_pendiente:Q.items.length,cola_con_errores:Q.failed.length,tablet:(typeof Disp!=='undefined'&&Disp.nombre)||undefined};
    try{ if(typeof Op!=='undefined'&&Op.user){ x.turno_abierto=!!Op.turno; x.serie_activa=!!Op.serie; x.unidades_en_curso=Op.enCurso.size; } }catch(e){}
    if(Q.failed.length) x.operaciones_con_error=Q.failed.slice(0,5).map(o=>({que:Q.descOp(o),error:o._error}));
    return x;
  },
  ui:{
    abrir:t=>{ let el=$('#soporteModal'); if(el) el.remove(); el=document.createElement('div'); el.id='soporteModal'; el.className='modal';
      el.onclick=e=>{ if(e.target===el) el.remove(); };
      el.innerHTML='<div class="modal-box" style="max-height:90vh;overflow:auto"><h3>'+esc(t)+'</h3><div id="soporteBody"></div></div>'; document.body.appendChild(el); },
    body:h=>{ const b=$('#soporteBody'); if(b) b.innerHTML=h; },
    cerrar:()=>{ const el=$('#soporteModal'); if(el) el.remove(); }
  }
});

// ============================================================
//  VISTA OPERARIO
// ============================================================
const Op = {
  user:null, enCurso:new Map(), ultimas:[], hechasHoy:0, duracionesHoy:[],
  serie:null, serieSel:0,
  paro:null, paroInicio:null, prodMap:{}, cam:null, camOn:false,
  lastScan:{code:null, t:0}, ticking:false,
  turno:null, turnoInicio:null, paradasSeg:0, paradasSesion:[], cfg:{descanso_min:60}, stdSku:{},
  lastActivityTs:null,

  async init(u){
    this.user=u;
    this.pintarIconos();
    const cfg=await readCached('config', async()=>{
      const {data}=await sb.from('config').select('descanso_min,hora_inicio,hora_fin,umbral_semanal,dias_historico').eq('id',1).single(); return data;
    });
    if(cfg) this.cfg=Object.assign(this.cfg,cfg);
    // mínimo de tiradas para usar el tiempo propio de un núcleo (Oficina → Tiempo por núcleo); 7 si falta la columna
    try{ const {data:mt}=await sb.from('config').select('min_tiradas').eq('id',1).single(); if(mt&&Number(mt.min_tiradas)>0) this.minTiradas=Number(mt.min_tiradas); }catch(e){}
    const prods=await readCached('productos', async()=>{
      const {data}=await sb.from('productos').select('sku,nombre'); return data;
    });
    (prods||[]).forEach(p=>this.prodMap[p.sku]=p.nombre);
    await this.clasificarNucleos();
    const ts=await readCached('tiempos_vig2', async()=>{
      const {data}=await sb.from('tiempos_sku').select('sku,mediana_seg,n_unidades').eq('vigente',true); return data;
    });
    // solo los tiempos con el mínimo de tiradas o más; el resto usa el estándar del programa
    (ts||[]).forEach(t=>{ if(Number(t.n_unidades)>=(this.minTiradas||7) && Number(t.mediana_seg)>0) this.stdSku[t.sku]=Number(t.mediana_seg); });
    this.tiempoTeoricoPrograma={};
    try{
      const {data:lp}=await sb.from('lotes_programa').select('programa,tiempo_teorico_seg');
      (lp||[]).forEach(r=>{ if(r.tiempo_teorico_seg) this.tiempoTeoricoPrograma[r.programa]=r.tiempo_teorico_seg; });
    }catch(e){}
    await this.comprobarTurno();
    this.loadSerie();
    await this.reconstruir();
    await this.comprobarParadaActiva();
    this.lastActivityTs=Date.now();
    if(!this.ticking){ this.ticking=true; setInterval(()=>this.tick(),1000); }
    this.renderTurno(); this.render(); Q.badge();
    this.revisarAbiertos();
  },

  markActivity(){ this.lastActivityTs=Date.now(); },

  // tablet encendida toda la noche: al cambiar de día se recarga el estado desde la base de datos
  // (el turno de ayer lo cierra el servidor y los contadores de "hoy" vuelven a cero)
  async revisarCambioDia(){
    const hoy=ymdLocal(new Date());
    if(!this._dia){ this._dia=hoy; return; }
    if(this._dia===hoy || this._cambiandoDia) return;
    this._cambiandoDia=true;
    try{
      this._dia=hoy;
      await Q.flush();
      this.turno=null; this.turnoInicio=null; this.paradasSeg=0; this.paradasSesion=[];
      this.paro=null; this.paroInicio=null; $('#paroBanner').classList.add('hidden');
      await this.comprobarTurno(); await this.reconstruir(); await this.comprobarParadaActiva();
      this.markActivity(); this.renderTurno(); this.render();
      if(!this.turno) toast('Nuevo día: pulsa "Comenzar turno"','ok');
      this.revisarAbiertos();
    }finally{ this._cambiandoDia=false; }
  },

  // iconos fijos de la interfaz
  pintarIconos(){
    const set=(sel,html)=>{ const el=$(sel); if(el) el.innerHTML=html; };
    set('#turnoOff button', ICO.play+'Comenzar turno');
    set('#turnoOn .btn-turno-fin', ICO.stop+'Finalizar');
    set('#paroIco', '<span style="display:inline-flex;width:26px;height:26px">'+ICO.pause+'</span>');
    set('#camBtn', ICO.cam+'Cámara');
    set('.scan-tools .btn-paro', ICO.pause+'Parada');
    set('#motivosBox', MOTIVOS.map(m=>`<button onclick="Op.iniciarParada('${m[0]}')">${ICO[m[1]]}${m[0]}</button>`).join(''));
  },

  // tiempo teórico por defecto de un núcleo: el de su programa (N001-N012) si está configurado, si no 4:30
  tiempoDefaultDe(sku){ return (this.tiempoTeoricoPrograma&&this.tiempoTeoricoPrograma[progDe(sku)])||270; },

  async clasificarNucleos(){
    this.tipoSku={};
    const umbral=Number(this.cfg.umbral_semanal!=null?this.cfg.umbral_semanal:1);
    const diasHist=Number(this.cfg.dias_historico||30);
    try{
      // igual que Oficina: solo el consumo de los últimos 35 días, paginado (antes traía TODO el
      // histórico y, al pasar de 1000 consumos, se cortaba y la clasificación salía mal)
      const cutoff=new Date(Date.now()-35*86400000).toISOString();
      const data=await selAll(()=>sb.from('unidades').select('sku,consumida_at').eq('estado','consumida').gte('consumida_at',cutoff),['id']);
      const byS={};
      (data||[]).forEach(u=>{
        if(!u.consumida_at) return;
        const day=u.consumida_at.slice(0,10);
        byS[u.sku]=byS[u.sku]||{}; byS[u.sku][day]=(byS[u.sku][day]||0)+1;
      });
      for(const sku in byS){
        const days=Object.keys(byS[sku]).sort().reverse().slice(0,diasHist);
        const tot=days.reduce((a,d)=>a+byS[sku][d],0);
        const D=days.length? tot/days.length : 0;
        this.tipoSku[sku]= D<umbral ? 'personalizado' : 'diario';
      }
    }catch(e){}
    // "forzar a diario" manda por encima del cálculo por consumo (igual que en Oficina)
    try{
      const {data:forz}=await sb.from('productos').select('sku').eq('forzar_diario',true);
      (forz||[]).forEach(p=>{ this.tipoSku[p.sku]='diario'; });
    }catch(e){}
  },
  esDiario(sku){ return this.tipoSku && this.tipoSku[sku]==='diario'; },

  // ---------- TURNO ----------
  async comprobarTurno(){
    try{
      // solo turnos de HOY: uno abierto de un día anterior lo cierra el cierre automático del
      // servidor (cierre_turnos.sql) y no debe arrastrarse al turno de hoy
      const {data}=await sb.from('turnos').select('id,inicio').eq('puesto_id',this.user.id).is('fin',null).gte('inicio',inicioHoyIso()).order('inicio',{ascending:false}).limit(1);
      if(data&&data.length){
        this.turno=data[0]; this.turnoInicio=new Date(data[0].inicio).getTime();
        const {data:pars}=await sb.from('paradas').select('inicio,fin').eq('puesto_id',this.user.id).gte('inicio',data[0].inicio);
        this.paradasSeg=(pars||[]).filter(p=>p.fin).reduce((a,p)=>a+(new Date(p.fin)-new Date(p.inicio))/1000,0);
        this.paradasSesion=(pars||[]).map(p=>({inicio:new Date(p.inicio).getTime(), fin:p.fin?new Date(p.fin).getTime():null}));
      }
    }catch(e){}
  },
  async comenzarTurno(){
    if(this.turno) return; // evita abrir dos turnos con un doble toque
    const inicio=new Date().toISOString();
    qInsert('turnos',{puesto_id:this.user.id, inicio});
    this.turno={inicio}; this.turnoInicio=new Date(inicio).getTime(); this.paradasSeg=0; this.paradasSesion=[];
    this.markActivity();
    toast('Turno iniciado','ok'); beep(true);
    this.renderTurno();
    this.autoPreparacion(); // hasta que se escanee la primera unidad, cuenta como preparación
  },
  async finalizarTurno(){
    if(!this.turno) return;
    if(this.paro && this.paro.motivo!=='Preparación' && this.paro.motivo!=='Inactividad'){ toast('Reanuda la parada antes de finalizar','err'); return; }
    const abierto=this.serie?'un lote abierto':(this.enCurso.size?this.enCurso.size+' unidad(es) en fabricación':'');
    if(!confirm(abierto?'Tienes '+abierto+' sin terminar. Seguirá abierto para el próximo turno.\n\n¿Finalizar tu turno igualmente?':'¿Finalizar tu turno?')) return;
    // la parada automática (preparación/inactividad) se cierra junto con el turno
    if(this.paro) await this.reanudar(true);
    const fin=Date.now();
    qUpdate('turnos', {puesto_id:this.user.id, fin:null}, {fin:new Date().toISOString()});
    const dur=(fin-this.turnoInicio)/1000;
    const prod=Math.max(0,dur-this.paradasSeg);
    const ocup=dur>0?Math.round(prod/dur*100):0;
    alert(`Turno finalizado.\n\nTurno: ${fmtHM(dur)}\nParadas: ${fmtHM(this.paradasSeg)}\nProductivo: ${fmtHM(prod)}\nOcupación: ${ocup}%\nHechas: ${this.hechasHoy}`);
    this.turno=null; this.turnoInicio=null; this.paradasSeg=0; this.paradasSesion=[];
    this.renderTurno();
  },
  async autoParada(){
    if(this.paro || !this.turno) return;
    const inicio=new Date().toISOString();
    qInsert('paradas',{puesto_id:this.user.id, motivo:'Inactividad', inicio});
    this.paro={motivo:'Inactividad', inicio}; this.paroInicio=new Date(inicio).getTime();
    this.mostrarParo();
    this.paradasSesion.push({inicio:this.paroInicio, fin:null});
    toast('Parada automática por inactividad','err');
  },
  // se llama justo al terminar una unidad si no queda nada más en curso: cuenta el
  // hueco hasta la siguiente OT como "Preparación" en vez de dejarlo sin contar
  async autoPreparacion(){
    if(this.paro || !this.turno || this.enCurso.size>0 || this.serie) return;
    const inicio=new Date().toISOString();
    qInsert('paradas',{puesto_id:this.user.id, motivo:'Preparación', inicio});
    this.paro={motivo:'Preparación', inicio}; this.paroInicio=new Date(inicio).getTime();
    this.mostrarParo();
    this.paradasSesion.push({inicio:this.paroInicio, fin:null});
  },
  renderTurno(){
    const on=!!this.turno;
    $('#turnoOn').classList.toggle('hidden',!on);
    $('#turnoOff').classList.toggle('hidden',on);
    $('#reader').closest('.scan-card').style.opacity = on? '1':'.5';
  },

  async reconstruir(){
    // OJO: no tocar this.serie aquí — loadSerie() ya lo restauró de localStorage justo antes
    // de llamar a esta función, y machacarlo a null deshacía la recuperación del lote en curso
    this.enCurso.clear(); this.hechasHoy=0; this.duracionesHoy=[]; this.ultimas=[]; this.__algunas=false;
    try{
      // solo las últimas 2 semanas y paginado: antes traía TODO el historial del puesto y, al pasar
      // de 1000 eventos, Supabase cortaba y se perdían precisamente los más recientes (lo de hoy)
      const desde=new Date(Date.now()-14*86400000).toISOString();
      const evs=await selAll(()=>sb.from('fabricacion_eventos')
        .select('unidad_id,ot,sku,tipo,ts').eq('puesto_id',this.user.id).gte('ts',desde),['ts','unidad_id','tipo']);
      const byU={};
      (evs||[]).forEach(e=>{(byU[e.unidad_id]=byU[e.unidad_id]||[]).push(e);});
      const hoy=new Date(); hoy.setHours(0,0,0,0);
      for(const uid in byU){
        const arr=byU[uid];
        const inis=arr.filter(e=>e.tipo==='inicio');
        const fins=arr.filter(e=>e.tipo==='fin');
        if(inis.length>fins.length){
          const li=inis[inis.length-1];
          this.enCurso.set(uid,{unidad_id:uid,ot:li.ot,sku:li.sku,start:new Date(li.ts).getTime(),ts:li.ts});
        }
        fins.forEach((f,idx)=>{
          if(new Date(f.ts)>=hoy){
            this.hechasHoy++;
            const ini=inis[idx];
            if(ini){ const d=(new Date(f.ts)-new Date(ini.ts))/1000; if(d>0&&d<86400){this.duracionesHoy.push(d); this.ultimas.unshift({unidad_id:f.unidad_id,sku:f.sku,seg:d});}}
          }
        });
      }
      this.ultimas=this.ultimas.slice(0,10);
    }catch(e){ }
    try{
      const qev=Q.items.filter(o=>o.t==='insert'&&o.table==='fabricacion_eventos'&&o.payload.puesto_id===this.user.id);
      const inis=qev.filter(o=>o.payload.tipo==='inicio');
      const fins=new Set(qev.filter(o=>o.payload.tipo==='fin').map(o=>o.payload.unidad_id));
      inis.forEach(o=>{ const p=o.payload; if(!fins.has(p.unidad_id) && !this.enCurso.has(p.unidad_id)){
        this.enCurso.set(p.unidad_id,{unidad_id:p.unidad_id,ot:p.ot,sku:p.sku,start:new Date(p.ts).getTime(),ts:p.ts});
      }});
      const tq=Q.items.filter(o=>o.table==='turnos'&&o.t==='insert'&&o.payload.puesto_id===this.user.id);
      if(tq.length && !this.turno && tq[tq.length-1].payload.inicio>=inicioHoyIso()){ const p=tq[tq.length-1].payload; this.turno={inicio:p.inicio}; this.turnoInicio=new Date(p.inicio).getTime(); }
      const pq=Q.items.filter(o=>o.table==='paradas'&&o.t==='insert'&&o.payload.puesto_id===this.user.id);
      if(pq.length && !this.paro && pq[pq.length-1].payload.inicio>=inicioHoyIso()){ const p=pq[pq.length-1].payload; this.paro={motivo:p.motivo,inicio:p.inicio}; this.paroInicio=new Date(p.inicio).getTime(); this.mostrarParo(); }
    }catch(e){}
    if(this.serie && this.serie.marker){ this.enCurso.delete(this.serie.marker); }
  },

  async comprobarParadaActiva(){
    try{
      const {data}=await sb.from('paradas').select('id,motivo,inicio')
        .eq('puesto_id',this.user.id).is('fin',null).gte('inicio',inicioHoyIso()).order('inicio',{ascending:false}).limit(1);
      if(data&&data.length){ this.paro=data[0]; this.paroInicio=new Date(data[0].inicio).getTime(); this.mostrarParo(); }
    }catch(e){}
  },

  // ---------- escaneo ----------
  async manual(){
    const c=$('#manualCode').value.trim().toUpperCase();
    if(c){ $('#manualCode').value=''; this.scan(c); }
  },
  async scan(code){
    code=String(code).trim().toUpperCase();
    if(!this.turno){ toast('Comienza el turno primero','err'); beep(false); return; }
    if(this.paro){
      if(this.paro.motivo==='Inactividad'||this.paro.motivo==='Preparación'){ await this.reanudar(true); }
      else { toast('Hay una parada activa. Reanuda para seguir.','err'); beep(false); return; }
    }
    if(this.serie){ toast('Tienes un lote en curso. Ciérralo con los botones.','err'); beep(false); return; }
    this.markActivity();
    if(this.enCurso.has(code)){ return this.finalizar(code); }
    return this.iniciar(code);
  },
  async iniciar(code){
    let u=null, notFound=false;
    try{
      // supabase-js no lanza excepción sin red: devuelve {error}. Con error se sigue en local (u=null)
      const {data,error}=await sb.from('unidades').select('id,ot,sku,estado').eq('id',code).limit(1);
      if(error) u=null; else if(data && data.length) u=data[0]; else notFound=true;
    }catch(e){ u=null; }
    if(notFound){ avisoEscaneo(await porQueNoExiste(code)); beep(false); return; }
    if(u){
      if(u.estado!=='pendiente'){
        toast(u.estado==='stock'?'Esa unidad ya está fabricada':'Unidad '+u.estado+', no válida','err'); beep(false); return;
      }
    }else{
      u={id:code, ot:(code.split('-')[0]||''), sku:''};
    }
    try{
      const {data:od}=await sb.from('ordenes').select('nombre,sku').eq('ot',u.ot).limit(1);
      if(od&&od[0]){ if(!u.sku && od[0].sku) u.sku=od[0].sku; u._nombre=od[0].nombre; }
    }catch(e){}
    return this.iniciarSerie(u);
  },

  async iniciarSerie(u){
    let pend=[];
    try{
      const {data}=await sb.from('unidades').select('id').eq('ot',u.ot).eq('estado','pendiente').order('id');
      pend=(data||[]).map(x=>x.id);
    }catch(e){ pend=[]; }
    if(!pend.length) pend=[u.id];
    const start=Date.now();
    const marker=pend[0];
    const startIso=new Date(start).toISOString();
    const esPers=!this.esDiario(u.sku);
    this.serie={ot:u.ot, sku:u.sku, nombre:(this.prodMap[u.sku]||u._nombre||u.sku),
                start, pendientes:pend, marker, markerTs:startIso, personalizado:esPers};
    this.serieSel=pend.length;
    qInsert('fabricacion_eventos',{unidad_id:marker,ot:u.ot,sku:u.sku,puesto_id:this.user.id,tipo:'inicio',ts:startIso});
    this.saveSerie();
    toast('Lote abierto · '+pend.length+' uds pendientes','ok'); beep(true);
    this.render();
  },
  async terminarSerie(count){
    const s=this.serie; if(!s || this._terminando) return;
    this._terminando=true; // un doble toque en "Terminar" no debe cerrar el lote dos veces
    try{
      count=Math.max(1, Math.min(count, s.pendientes.length));
      const finMs=Date.now();
      const retra=await this.retrabajosDe(new Date(s.start).toISOString(), new Date(finMs).toISOString());
      const total=Math.max(1,(finMs-s.start)/1000 - solaparSeg(s.start,finMs,retra));
      const per=total/count;
      const units=s.pendientes.slice(0,count);
      units.forEach((uid,i)=>{
        const iniTs=new Date(s.start + per*i*1000).toISOString();
        const finTs=new Date(s.start + per*(i+1)*1000).toISOString();
        if(!(i===0 && uid===s.marker)){
          qInsert('fabricacion_eventos',{unidad_id:uid,ot:s.ot,sku:s.sku,puesto_id:this.user.id,tipo:'inicio',ts:iniTs});
        }
        qInsert('fabricacion_eventos',{unidad_id:uid,ot:s.ot,sku:s.sku,puesto_id:this.user.id,tipo:'fin',ts:finTs});
        qUpdate('unidades',{id:uid,estado:'pendiente'},{estado:'stock',fabricada_at:finTs});
        this.hechasHoy++; this.duracionesHoy.push(per);
        this.ultimas.unshift({unidad_id:uid,sku:s.sku,seg:per});
      });
      this.ultimas=this.ultimas.slice(0,10);
      const sku=s.sku;
      toast(count+' uds terminadas · '+fmtDur(per)+' c/u','ok'); beep(true,true);
      this.serie=null; this.serieSel=0; this.clearSerie();
      this.markActivity();
      if(sku) this.aprenderTiempo(sku);
      this.autoPreparacion();
      this.render();
    }finally{ this._terminando=false; }
  },
  cancelarSerie(){
    if(!this.serie) return;
    if(!confirm('¿Descartar el lote sin registrar nada?')) return;
    const s=this.serie;
    Q.dropInsert('fabricacion_eventos', p=>p.unidad_id===s.marker && p.tipo==='inicio' && p.ts===s.markerTs);
    qDelete('fabricacion_eventos',{unidad_id:s.marker, tipo:'inicio', ts:s.markerTs});
    this.serie=null; this.serieSel=0; this.clearSerie(); this.render();
  },
  saveSerie(){ try{ localStorage.setItem('molyn_serie_'+this.user.id, JSON.stringify(this.serie)); }catch(e){} },
  clearSerie(){ try{ localStorage.removeItem('molyn_serie_'+this.user.id); }catch(e){} },
  loadSerie(){ try{ const s=JSON.parse(localStorage.getItem('molyn_serie_'+this.user.id)||'null'); if(s&&s.ot){ this.serie=s; this.serieSel=s.pendientes?s.pendientes.length:1; } }catch(e){} },
  serieMas(){ if(this.serie){ this.serieSel=Math.min(this.serie.pendientes.length, this.serieSel+1); this.render(); } },
  serieMenos(){ if(this.serie){ this.serieSel=Math.max(1, this.serieSel-1); this.render(); } },
  toggleAlgunas(){ if(!this.serie) return; this.__algunas=!this.__algunas; if(this.__algunas){ const n=this.serie.pendientes.length; this.serieSel=Math.max(1,n-1); } this.render(); },
  async finalizar(code){
    const it=this.enCurso.get(code);
    if(!it) return;
    this.enCurso.delete(code); // ya, antes del await: un doble toque no debe registrar dos "fin"
    const ts=new Date().toISOString();
    const finMs=new Date(ts).getTime();
    const retra=await this.retrabajosDe(new Date(it.start).toISOString(), ts);
    const seg=Math.max(0,(finMs-it.start)/1000 - solaparSeg(it.start,finMs,retra));
    qInsert('fabricacion_eventos',{unidad_id:code,ot:it.ot,sku:it.sku,puesto_id:this.user.id,tipo:'fin',ts});
    qUpdate('unidades',{id:code,estado:'pendiente'},{estado:'stock',fabricada_at:ts});
    this.hechasHoy++; this.duracionesHoy.push(seg);
    this.ultimas.unshift({unidad_id:code,sku:it.sku,seg}); this.ultimas=this.ultimas.slice(0,10);
    toast('Terminada '+code+' ('+fmtDur(seg)+')','ok'); beep(true,true);
    this.markActivity();
    if(it.sku) this.aprenderTiempo(it.sku);
    this.autoPreparacion();
    this.render();
  },

  // TIEMPO de cada núcleo, con la misma regla que Oficina (Prod.calcRefs): sus unidades de los últimos 90 días
  // (inicio → fin sin las paradas del puesto), quitando los tiempos raros (menos de 1 min, o menos de la mitad o más del
  // doble de la mediana) y agrupadas por TIRADA: cada lote cerrado (sus unidades van encadenadas, el fin de una es el
  // inicio de la siguiente, misma OT y puesto); una unidad suelta es su propia tirada. Cada tirada es una
  // muestra (su tiempo medio por unidad). Con el mínimo de tiradas (config.min_tiradas, 7 por defecto) o más se guarda la mediana de las tiradas (n_unidades =
  // nº de tiradas); con menos, el estándar del programa.
  async aprenderTiempo(sku){
    const ahora=Date.now(); this._aprendido=this._aprendido||{};
    if(this._aprendido[sku] && ahora-this._aprendido[sku]<10*60000) return; // como mucho cada 10 min por núcleo
    this._aprendido[sku]=ahora;
    try{
      const ini=new Date(ahora-90*86400000).toISOString();
      const evs=await selAll(()=>sb.from('fabricacion_eventos').select('unidad_id,ot,puesto_id,tipo,ts').eq('sku',sku).gte('ts',ini),['ts','unidad_id']);
      const pids=[...new Set(evs.map(e=>e.puesto_id).filter(x=>x!=null))];
      const pars=pids.length?await selAll(()=>sb.from('paradas').select('puesto_id,inicio,fin').in('puesto_id',pids).gte('inicio',ini).not('fin','is',null),['inicio']):[];
      const parP={}; pars.forEach(x=>(parP[x.puesto_id]=parP[x.puesto_id]||[]).push([new Date(x.inicio).getTime(),new Date(x.fin).getTime()]));
      const g={}; evs.forEach(e=>{ const k=e.unidad_id+'|'+e.puesto_id; (g[k]=g[k]||[]).push(e); });
      const us=[];
      Object.values(g).forEach(arr=>{ arr.sort((a,b)=>new Date(a.ts)-new Date(b.ts)); let i0=null;
        arr.forEach(e=>{ if(e.tipo==='inicio'){ i0=e; return; } if(e.tipo!=='fin'||!i0) return;
          const a=new Date(i0.ts).getTime(), b=new Date(e.ts).getTime(), ot=e.ot||i0.ot||null; i0=null;
          const d=(b-a)/1000-solaparSeg(a,b,parP[e.puesto_id]||[]); if(d>0&&d<8*3600) us.push({seg:d,ot,puesto_id:e.puesto_id,ini:a,fin:b}); }); });
      // fuera lo de menos de 1 min (nunca es un tiempo real) y, con lo que queda, lo de menos de la mitad o más del doble
      const ok1=us.filter(x=>x.seg>=60), base=ok1.length>=3?medianaJs(ok1.map(x=>x.seg)):0;
      const okU=new Set(base?ok1.filter(x=>x.seg>=base*0.5&&x.seg<=base*2):ok1);
      // tiradas: misma OT y puesto, encadenadas (inicio = fin de la anterior, ±1 s)
      const gt={}; us.forEach(x=>{ const k=(x.ot||'')+'|'+x.puesto_id; (gt[k]=gt[k]||[]).push(x); });
      const mues=[]; Object.values(gt).forEach(arr=>{ arr.sort((a,b)=>a.ini-b.ini); let cur=null, finAnt=null; const tir=[];
        arr.forEach(x=>{ if(!cur||!x.ot||finAnt==null||Math.abs(x.ini-finAnt)>1000){ cur=[]; tir.push(cur); } cur.push(x); finAnt=x.fin; });
        tir.forEach(t=>{ const v=t.filter(x=>okU.has(x)); if(v.length) mues.push(v.reduce((a,x)=>a+x.seg,0)/v.length); }); });
      const wk=isoWeekInfo(new Date());
      if(mues.length>=(this.minTiradas||7)){
        const med=Math.round(medianaJs(mues));
        await sb.from('tiempos_sku').update({vigente:false}).eq('sku',sku).eq('vigente',true);
        await sb.from('tiempos_sku').upsert({sku, semana:wk.label, ini_semana:wk.monday, mediana_seg:med, n_unidades:mues.length, vigente:true},{onConflict:'sku,semana'});
        this.stdSku[sku]=med;
      }else if(this.stdSku[sku]!==undefined){
        // ya no llega al mínimo de tiradas (p. ej. un tiempo de antes con 1 muestra): vuelve al estándar
        await sb.from('tiempos_sku').update({vigente:false}).eq('sku',sku).eq('vigente',true);
        delete this.stdSku[sku];
      }
      this.render();
    }catch(e){}
  },

  // ---------- retrabajo (paradas con motivo Retrabajo dentro de una pieza) ----------
  async retrabajosDe(desdeIso, hastaIso){
    try{
      const {data}=await sb.from('paradas').select('inicio,fin').eq('puesto_id',this.user.id).eq('motivo','Retrabajo').gte('inicio',desdeIso).lte('inicio',hastaIso);
      return (data||[]).filter(p=>p.fin).map(p=>[new Date(p.inicio).getTime(), new Date(p.fin).getTime()]);
    }catch(e){ return []; }
  },

  // ---------- trabajo que se quedó abierto de un día anterior ----------
  // Al entrar (o al cambiar de día con la app abierta) se revisa si hay un lote o una unidad
  // "en fabricación" que empezó otro día. Se pregunta qué hacer: registrar las terminadas con el
  // tiempo estimado (no las horas que estuvo abierto), reiniciar la cuenta, o decidir luego.
  revisarAbiertos(){
    const h0=new Date(); h0.setHours(0,0,0,0);
    const items=[];
    if(this.serie && this.serie.start<h0.getTime()) items.push({tipo:'serie'});
    for(const it of this.enCurso.values()) if(it.start<h0.getTime()) items.push({tipo:'unidad',it});
    this._abiertos=items;
    if(items.length) this.siguienteAbierto();
  },
  async siguienteAbierto(){
    const x=(this._abiertos||[]).shift();
    if(!x){ $('#abiertoModal').classList.add('hidden'); this.render(); return; }
    if(x.tipo==='serie'){
      const s=this.serie; if(!s) return this.siguienteAbierto();
      // estado real: puede que la OT ya se haya fabricado o cerrado desde oficina
      let pend=s.pendientes||[];
      try{ const {data,error}=await sb.from('unidades').select('id').eq('ot',s.ot).eq('estado','pendiente').order('id'); if(!error) pend=(data||[]).map(u=>u.id); }catch(e){}
      if(!pend.length){ this.descartarSerie(); toast(s.ot+' ya no tiene unidades pendientes: se quita de en curso','ok'); return this.siguienteAbierto(); }
      if(pend.includes(s.marker)) pend=[s.marker,...pend.filter(i=>i!==s.marker)];
      s.pendientes=pend; this.serieSel=pend.length; this.saveSerie();
      this.pintarAbierto({serie:true,ot:s.ot,sku:s.sku,nombre:s.nombre||this.prodMap[s.sku]||s.sku,start:s.start,n:pend.length});
    }else{
      const it=x.it;
      let estado='pendiente';
      try{ const {data,error}=await sb.from('unidades').select('estado').eq('id',it.unidad_id).maybeSingle(); if(!error) estado=data?data.estado:'borrada'; }catch(e){}
      if(estado!=='pendiente'){
        this.quitarInicio(it);
        toast(it.unidad_id+(estado==='stock'?' ya estaba fabricada':' ya no está pendiente')+': se quita de en curso','ok');
        return this.siguienteAbierto();
      }
      this.pintarAbierto({serie:false,ot:it.ot,sku:it.sku,nombre:this.prodMap[it.sku]||it.sku,start:it.start,n:1,unidad:it});
    }
  },
  pintarAbierto(d){
    this._ab=d;
    const fecha=new Date(d.start).toLocaleString('es-ES',{weekday:'long',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
    const std=this.stdSku[d.sku]||this.tiempoDefaultDe(d.sku);
    $('#abBody').innerHTML=`
      <p style="font-size:17px;line-height:1.45;margin:0 0 14px">${d.serie?'El lote de la OT':'La unidad'} <b>${esc(d.serie?d.ot:d.unidad.unidad_id)}</b> (${esc(d.nombre)}) se quedó abierto desde el <b>${esc(fecha)}</b>${d.serie?` con <b>${d.n}</b> uds pendientes`:''}. ¿Qué hacemos?</p>
      ${d.serie?`<div class="frow"><span style="font-weight:800;font-size:17px">¿Cuántas se terminaron?</span>
        <input id="abN" type="number" min="0" max="${d.n}" value="${d.n}" class="buscar" style="max-width:110px;margin-bottom:0;text-align:center"><span style="font-weight:700">de ${d.n}</span></div>`:''}
      <button class="btn-ink full" onclick="Op.abiertoFabricar(this)">${d.serie?'Registrar las terminadas':'Se terminó: registrarla'}</button>
      <div class="vacio" style="text-align:left;padding:8px 0 14px">Se apunta el tiempo estimado (${fmtDur(std)} por unidad), no las horas que estuvo abierto.${d.serie?' Las que no se terminaron siguen pendientes en la OT.':''}</div>
      <button class="btn-ghost full" onclick="Op.abiertoReiniciar()">Reiniciar la cuenta: empezar de nuevo</button>
      <button class="btn-ghost full" style="margin-top:8px" onclick="Op.abiertoLuego()">Decidir más tarde</button>`;
    $('#abiertoModal').classList.remove('hidden');
  },
  // quita el "inicio" de una unidad que quedó colgado (para que deje de salir en fabricación)
  quitarInicio(it){
    const ts=it.ts||new Date(it.start).toISOString();
    Q.dropInsert('fabricacion_eventos', p=>p.unidad_id===it.unidad_id && p.tipo==='inicio' && p.ts===ts);
    qDelete('fabricacion_eventos',{unidad_id:it.unidad_id, tipo:'inicio', ts});
    this.enCurso.delete(it.unidad_id);
  },
  // cierra el lote abierto sin registrar nada (quita su "inicio")
  descartarSerie(){
    const s=this.serie; if(!s) return;
    Q.dropInsert('fabricacion_eventos', p=>p.unidad_id===s.marker && p.tipo==='inicio' && p.ts===s.markerTs);
    qDelete('fabricacion_eventos',{unidad_id:s.marker, tipo:'inicio', ts:s.markerTs});
    this.serie=null; this.serieSel=0; this.clearSerie();
  },
  async abiertoFabricar(btn){
    const d=this._ab; if(!d || this._abBusy) return;
    this._abBusy=true; if(btn) btn.disabled=true;
    try{
      const std=this.stdSku[d.sku]||this.tiempoDefaultDe(d.sku);
      if(d.serie){
        const s=this.serie; if(!s) return;
        const n=Math.max(0,Math.min(d.n,parseInt($('#abN').value)||0));
        if(n===0){ toast('Pon cuántas se terminaron, o reinicia la cuenta','err'); return; }
        const units=s.pendientes.slice(0,n);
        // cada unidad con el tiempo estimado, seguidas desde que se abrió el lote
        units.forEach((uid,i)=>{
          const iniTs=new Date(s.start+std*i*1000).toISOString(), finTs=new Date(s.start+std*(i+1)*1000).toISOString();
          if(uid!==s.marker) qInsert('fabricacion_eventos',{unidad_id:uid,ot:s.ot,sku:s.sku,puesto_id:this.user.id,tipo:'inicio',ts:i===0?s.markerTs:iniTs});
          qInsert('fabricacion_eventos',{unidad_id:uid,ot:s.ot,sku:s.sku,puesto_id:this.user.id,tipo:'fin',ts:finTs});
          qUpdate('unidades',{id:uid,estado:'pendiente'},{estado:'stock',fabricada_at:finTs});
        });
        // si el marcador del lote no estaba entre las terminadas, su "inicio" quedaría colgado
        if(!units.includes(s.marker)){
          Q.dropInsert('fabricacion_eventos', p=>p.unidad_id===s.marker && p.tipo==='inicio' && p.ts===s.markerTs);
          qDelete('fabricacion_eventos',{unidad_id:s.marker, tipo:'inicio', ts:s.markerTs});
        }
        this.serie=null; this.serieSel=0; this.clearSerie();
        toast(n+' uds registradas en '+s.ot+(n<d.n?' · '+(d.n-n)+' siguen pendientes':''),'ok');
      }else{
        const it=d.unidad, finTs=new Date(it.start+std*1000).toISOString();
        qInsert('fabricacion_eventos',{unidad_id:it.unidad_id,ot:it.ot,sku:it.sku,puesto_id:this.user.id,tipo:'fin',ts:finTs});
        qUpdate('unidades',{id:it.unidad_id,estado:'pendiente'},{estado:'stock',fabricada_at:finTs});
        this.enCurso.delete(it.unidad_id);
        toast(it.unidad_id+' registrada','ok');
      }
      this.siguienteAbierto();
    }finally{ this._abBusy=false; if(btn) btn.disabled=false; }
  },
  abiertoReiniciar(){
    const d=this._ab; if(!d) return;
    if(d.serie){
      const s=this.serie; if(!s) return this.siguienteAbierto();
      if(this.turno){
        // el lote sigue abierto, pero la cuenta empieza ahora
        const iso=new Date().toISOString();
        qUpdate('fabricacion_eventos',{unidad_id:s.marker,tipo:'inicio',ts:s.markerTs},{ts:iso});
        s.start=new Date(iso).getTime(); s.markerTs=iso; this.saveSerie();
        toast('Cuenta reiniciada: el lote de '+s.ot+' empieza ahora','ok');
      }else{
        this.descartarSerie();
        toast('Cuenta reiniciada. Comienza el turno y escanea una etiqueta de '+s.ot+' para empezar','ok');
      }
    }else{
      this.quitarInicio(d.unidad);
      toast('Cuenta reiniciada. Escanea '+d.unidad.unidad_id+' para empezarla de nuevo','ok');
    }
    this.siguienteAbierto();
  },
  abiertoLuego(){ this._abiertos=[]; $('#abiertoModal').classList.add('hidden'); this.render(); },

  // ---------- avisos a oficina: sobran etiquetas de una OT / salió uno de más ----------
  setAviso(t){
    this.avTipo=t;
    $('#avMenos').classList.toggle('on',t==='ot'); $('#avMas').classList.toggle('on',t==='alta');
    $('#avCantLbl').textContent=t==='ot'?'etiquetas que sobran':'núcleos de más';
  },
  async abrirAviso(){
    this.setAviso('ot');
    // propone la OT con la que está trabajando el puesto
    const cur=(this.serie&&this.serie.ot)||[...this.enCurso.values()].map(x=>x.ot).filter(Boolean).pop()||'';
    $('#avOT').value=cur; $('#avCant').value='1'; $('#avNota').value='';
    $('#avisoModal').classList.remove('hidden');
    try{
      const {data}=await sb.from('ordenes').select('ot,sku,cantidad').eq('estado','abierta').order('ot',{ascending:false}).limit(300);
      this.otMap={}; (data||[]).forEach(o=>this.otMap[o.ot]=o);
      $('#avOtList').innerHTML=(data||[]).map(o=>`<option value="${esc(o.ot)}">${esc(this.prodMap[o.sku]||o.sku)} · ${o.cantidad} uds</option>`).join('');
    }catch(e){}
  },
  cerrarAviso(){ $('#avisoModal').classList.add('hidden'); },
  async enviarAviso(btn){
    const ot=$('#avOT').value.trim().toUpperCase(), cant=parseInt($('#avCant').value)||0;
    if(!ot){ toast('Escribe la OT','err'); return; }
    if(cant<1){ toast('Cantidad no válida','err'); return; }
    if(!navigator.onLine){ toast('Sin conexión: envíalo cuando vuelva la red','err'); return; }
    btn.disabled=true;
    try{
      let o=this.otMap&&this.otMap[ot];
      if(!o){ const {data}=await sb.from('ordenes').select('ot,sku').eq('ot',ot).maybeSingle(); o=data; }
      if(!o){ toast('Esa OT no existe','err'); return; }
      const mas=this.avTipo==='alta', nota=$('#avNota').value.trim();
      // "salió de más" es un alta de ese núcleo (que madure, recién cortado); oficina imprime su etiqueta
      const row={sku:o.sku, tipo:mas?'alta':'ot_menos', ot, cantidad:cant, madurar:mas, estado:'pendiente',
                 puesto_id:this.user.id, nota:[mas?'Salió de más en '+ot:'',nota].filter(Boolean).join(' · ')||null};
      const {error}=await sb.from('ajustes_inventario').insert(row);
      if(error) throw new Error(/puesto_id|\bot\b|column/i.test(error.message)?'falta ejecutar peticiones_puesto.sql en Supabase ('+error.message+')':error.message);
      this.cerrarAviso(); toast('Enviado a oficina','ok');
    }catch(e){ toast('Error: '+e.message,'err'); }
    finally{ btn.disabled=false; }
  },

  // ---------- paradas ----------
  abrirParada(){ $('#paroModal').classList.remove('hidden'); },
  cerrarModal(){ $('#paroModal').classList.add('hidden'); },
  async iniciarParada(motivo){
    this.cerrarModal();
    const inicio=new Date().toISOString();
    qInsert('paradas',{puesto_id:this.user.id, motivo, inicio});
    this.paro={motivo, inicio}; this.paroInicio=new Date(inicio).getTime(); this.mostrarParo();
    this.paradasSesion.push({inicio:this.paroInicio, fin:null});
  },
  async reanudar(silent){
    if(!this.paro) return;
    qUpdate('paradas', {puesto_id:this.user.id, fin:null}, {fin:new Date().toISOString()});
    if(this.turno && this.paroInicio){ this.paradasSeg += (Date.now()-this.paroInicio)/1000; }
    const abierta=this.paradasSesion[this.paradasSesion.length-1];
    if(abierta && abierta.fin==null) abierta.fin=Date.now();
    this.paro=null; this.paroInicio=null;
    this.markActivity();
    $('#paroBanner').classList.add('hidden');
    if(!silent) toast('Trabajo reanudado','ok');
  },
  mostrarParo(){
    $('#paroMotivo').textContent=this.paro.motivo;
    $('#paroBanner').classList.remove('hidden');
  },

  // ---------- cámara ----------
  async toggleCam(){
    if(this.camOn){ await this.stopCam(); return; }
    $('#reader').innerHTML='';
    try{
      this.cam=new Html5Qrcode('reader', {verbose:false});
      const cfg={fps:10, qrbox:{width:230,height:230}, aspectRatio:1.0};
      const onScan=txt=>{ const now=Date.now(); if(txt===this.lastScan.code && now-this.lastScan.t<3000) return; this.lastScan={code:txt,t:now}; this.scan(txt); };
      try{
        await this.cam.start({facingMode:'environment'}, cfg, onScan, ()=>{});
      }catch(e1){
        const cams=await Html5Qrcode.getCameras();
        if(cams && cams.length){ await this.cam.start(cams[cams.length-1].id, cfg, onScan, ()=>{}); }
        else throw e1;
      }
      this.camOn=true; $('#camBtn').innerHTML=ICO.camOff+'Apagar';
    }catch(e){ toast('No se pudo abrir la cámara: '+(e.message||e),'err'); $('#reader').innerHTML=''; }
  },
  async stopCam(){
    try{ if(this.cam){ await this.cam.stop(); this.cam.clear(); } }catch(e){}
    this.camOn=false; this.cam=null; $('#camBtn').innerHTML=ICO.cam+'Cámara'; $('#reader').innerHTML='';
  },

  // ---------- render / tick ----------
  tick(){
    const now=Date.now();
    this.revisarCambioDia();
    const intervalosParo=this.paradasSesion.map(p=>[p.inicio, p.fin==null?now:p.fin]);
    this.enCurso.forEach((it)=>{
      const seg=(now-it.start)/1000 - solaparSeg(it.start,now,intervalosParo);
      const el=document.getElementById('c_'+cssId(it.unidad_id));
      if(el) el.textContent=fmtDur(seg);
      const std=this.stdSku[it.sku]||0;
      const bar=document.getElementById('p_'+cssId(it.unidad_id));
      const row=document.getElementById('row_'+cssId(it.unidad_id));
      if(std>0 && bar){
        const pct=Math.min(100, seg/std*100);
        bar.style.width=pct+'%';
        const pasado = seg>std;
        bar.style.background = pasado? 'var(--red)' : (pct>80? '#C9862B' : 'var(--green)');
        if(row){ row.classList.toggle('over', pasado); if(el) el.style.color = pasado? 'var(--red)':''; }
      }
    });
    if(this.paro){ $('#paroTiempo').textContent=fmtDur((now-this.paroInicio)/1000); }
    if(this.serie){
      const seg=(now-this.serie.start)/1000 - solaparSeg(this.serie.start,now,intervalosParo);
      const el=document.getElementById('serieCrono'); if(el) el.textContent=fmtDur(seg);
      const std=(this.stdSku[this.serie.sku]||this.tiempoDefaultDe(this.serie.sku))*this.serie.pendientes.length;
      const bar=document.getElementById('serieProg');
      if(bar && std>0){
        const pct=Math.min(100, seg/std*100);
        bar.style.width=pct+'%';
        bar.style.background = seg>std? 'var(--red)' : (pct>80? '#C9862B' : 'var(--green)');
      }
    }
    if(this.turno){
      const dur=(now-this.turnoInicio)/1000;
      let paradas=this.paradasSeg + (this.paro? (now-this.paroInicio)/1000 : 0);
      const prod=Math.max(0,dur-paradas);
      const ocup=dur>0?Math.round(prod/dur*100):0;
      $('#turnoCrono').textContent=fmtHM(dur);
      $('#turnoProd').textContent='Productivo '+fmtHM(prod);
      $('#turnoOcup').textContent='Ocupación '+ocup+'%';
    }
    if(this.turno && !this.paro && this.enCurso.size===0 && !this.serie){
      const idleMs = now - (this.lastActivityTs||now);
      if(idleMs >= 3*60*1000) this.autoParada();
    }
  },
  render(){
    const sb2=$('#serieBox');
    if(this.serie){
      const s=this.serie, n=s.pendientes.length, sel=Math.min(this.serieSel||n, n);
      const esPers=s.personalizado;
      sb2.innerHTML=`<div class="serie"${esPers?' style="border-color:#7A4B8C"':''}>
        <span class="stag"${esPers?' style="background:#7A4B8C"':''}>${esPers?'LOTE PERSONALIZADO':'LOTE DE STOCK'}</span>
        <div class="snom">${esc(s.nombre)}</div>
        <div class="ssub">${esc(s.ot)} · ${n} unidad${n===1?'':'es'} pendiente${n===1?'':'s'}</div>
        <div class="ssub" style="margin-top:4px">Llevas <b id="serieCrono">0:00</b> con este lote</div>
        <div class="ssub" style="margin-top:2px">Tiempo teórico para terminar: <b>${fmtDur((this.stdSku[s.sku]||this.tiempoDefaultDe(s.sku))*n)}</b></div>
        <div class="prog" style="margin-top:8px"><i id="serieProg"></i></div>
        <div class="sbtns">
          <button class="btodas" onclick="Op.terminarSerie(${n})">${ICO.check}Terminar ${n===1?'la unidad':'las '+n}</button>
          <button class="balgunas" onclick="Op.toggleAlgunas()">Terminar solo algunas</button>
        </div>
        ${this.__algunas?`<div class="stepper">
            <button onclick="Op.serieMenos()">−</button>
            <div class="num">${sel}</div>
            <button onclick="Op.serieMas()">+</button>
          </div>
          <button class="sconfirm" onclick="Op.__algunas=false;Op.terminarSerie(${sel})">${ICO.check}Terminar ${sel} de ${n}</button>`:''}
        <div style="text-align:center;margin-top:6px"><a href="#" onclick="event.preventDefault();Op.cancelarSerie()">Descartar lote</a></div>
      </div>`;
    } else { sb2.innerHTML=''; this.__algunas=false; }

    $('#kHoy').textContent=this.hechasHoy;
    $('#kEnCurso').textContent=this.enCurso.size;
    const uxh = this.duracionesHoy.length ? Math.round(3600/(this.duracionesHoy.reduce((a,b)=>a+b,0)/this.duracionesHoy.length)) : 0;
    $('#kUxh').textContent=uxh;
    $('#curCount').textContent=this.enCurso.size;

    const cont=$('#enCurso'); const arr=[...this.enCurso.values()];
    $('#enCursoVacio').classList.toggle('hidden', arr.length>0);
    cont.innerHTML=arr.map(it=>{
      const nom=this.prodMap[it.sku]||it.sku;
      const std=this.stdSku[it.sku]||this.tiempoDefaultDe(it.sku);
      const refTxt = this.stdSku[it.sku]? `ref. ${fmtDur(std)}` : `teórico ${fmtDur(std)}`;
      return `<div class="urow curso" id="row_${cssId(it.unidad_id)}">
        <div style="flex:1;min-width:0">
          <div class="uid">${esc(it.unidad_id)}</div>
          <div class="usub">${esc(nom)} · <span class="ref">${refTxt}</span></div>
          <div class="prog"><i id="p_${cssId(it.unidad_id)}"></i></div>
        </div>
        <div style="display:flex;align-items:center;gap:10px">
          <div class="crono" id="c_${cssId(it.unidad_id)}">0:00</div>
          <button class="btnfin" data-uid="${esc(it.unidad_id)}" onclick="Op.finalizar(this.dataset.uid)">${ICO.check}Terminar</button>
        </div></div>`;
    }).join('');

    $('#ultimasVacio').classList.toggle('hidden', this.ultimas.length>0);
    $('#ultimas').innerHTML=this.ultimas.map(u=>{
      const nom=this.prodMap[u.sku]||u.sku;
      return `<div class="urow done">
        <div style="min-width:0"><div class="uid">${esc(u.unidad_id)}</div><div class="usub">${esc(nom)}</div></div>
        <div class="crono" style="display:flex;align-items:center;gap:7px"><span style="display:inline-flex;width:19px;height:19px">${ICO.check}</span>${fmtDur(u.seg)}</div></div>`;
    }).join('');
  }
};

function progDe(sku){ const m=(sku||'').match(/N\d{3}/); return m?m[0]:'—'; }
function fmtDur(s){s=Math.max(0,Math.floor(s));const m=Math.floor(s/60),ss=s%60;if(m>=60){const h=Math.floor(m/60);return h+':'+String(m%60).padStart(2,'0')+':'+String(ss).padStart(2,'0');}return m+':'+String(ss).padStart(2,'0');}
function medianaJs(a){if(!a.length)return 0;const v=[...a].sort((x,y)=>x-y);const n=v.length;return n%2?v[(n-1)/2]:(v[n/2-1]+v[n/2])/2;}
function isoWeekInfo(d){
  const dt=new Date(Date.UTC(d.getFullYear(),d.getMonth(),d.getDate()));
  const day=(dt.getUTCDay()+6)%7;
  const monday=new Date(dt); monday.setUTCDate(dt.getUTCDate()-day);
  const thursday=new Date(monday); thursday.setUTCDate(monday.getUTCDate()+3);
  const yStart=new Date(Date.UTC(thursday.getUTCFullYear(),0,1));
  const week=Math.ceil((((thursday-yStart)/86400000)+1)/7);
  return {label:thursday.getUTCFullYear()+'-W'+String(week).padStart(2,'0'), monday:monday.toISOString().slice(0,10)};
}
function fmtHM(s){s=Math.max(0,Math.floor(s));const h=Math.floor(s/3600),m=Math.floor((s%3600)/60);return h>0?(h+'h '+String(m).padStart(2,'0')+'m'):(m+'m');}
function cssId(s){return String(s).replace(/[^a-zA-Z0-9]/g,'_');}
let _ac;
function beep(ok,dbl){
  try{ _ac=_ac||new (window.AudioContext||window.webkitAudioContext)();
    const t=_ac.currentTime; const mk=(f,s,d)=>{const o=_ac.createOscillator(),g=_ac.createGain();o.frequency.value=f;o.connect(g);g.connect(_ac.destination);g.gain.setValueAtTime(.12,t+s);g.gain.exponentialRampToValueAtTime(.001,t+s+d);o.start(t+s);o.stop(t+s+d);};
    if(!ok){mk(220,0,.25);} else if(dbl){mk(660,0,.1);mk(880,.12,.14);} else {mk(720,0,.12);}
  }catch(e){}
}

// ============================================================
//  VISTA ENCARGADO
// ============================================================
const Enc = {
  user:null, sec:'consumo', cart:new Map(), sust:new Map(), cam:null, camOn:false,
  lastScan:{code:null,t:0}, mad:2, prodMap:{}, ajTipo:'alta',
  stockData:[], ticking:false,

  async init(u){
    this.user=u;
    this.pintarIconos();
    try{
      const {data:cfg}=await sb.from('config').select('maduracion').eq('id',1).single();
      if(cfg && cfg.maduracion!=null) this.mad=cfg.maduracion;
    }catch(e){}
    try{
      const {data:prods}=await sb.from('productos').select('sku,nombre').order('sku');
      (prods||[]).forEach(p=>this.prodMap[p.sku]=p.nombre);
      $('#nucList').innerHTML=(prods||[]).map(p=>`<option value="${esc(p.sku)}">${esc(p.nombre)}</option>`).join('');
    }catch(e){}
    $('#parteFecha').value=ymdLocal(new Date());
    if(!this.ticking){ this.ticking=true; setInterval(()=>this.tick(),1000); }
    this.go('consumo');
  },

  pintarIconos(){
    $('#camBtnC').innerHTML=ICO.cam+'Cámara'; $('#camBtnI').innerHTML=ICO.cam+'Cámara';
    document.querySelectorAll('#secOperarios .btn-ghost.sm, #secLotes .btn-ghost.sm').forEach(b=>{ b.innerHTML=ICO.refresh; });
  },

  go(sec){
    this.sec=sec;
    document.querySelectorAll('#encNav button').forEach(b=>b.classList.toggle('on', b.dataset.sec===sec));
    ['consumo','stock','operarios','inventario','partes','lotes'].forEach(s=>{
      $('#sec'+s.charAt(0).toUpperCase()+s.slice(1)).classList.toggle('hidden', s!==sec);
    });
    if(this.camOn && this.camSec!==sec) this.stopCam();
    if(sec==='inventario'){ this.setTipo('ot'); this.recCargar(); }
    if(sec==='stock') this.loadStock();
    if(sec==='operarios') this.loadOperarios();
    if(sec==='inventario') this.loadAjustes();
    if(sec==='partes') this.loadPartes();
    if(sec==='lotes') this.loadLotes();
    this.startAutoSec();
  },
  // refresco automático de la pestaña abierta (stock/puestos/inventario/partes), cada 5s.
  // "consumo" y "lotes" no se tocan: ahí el encargado está escribiendo/escaneando activamente
  // (antes el refresco de "lotes" borraba cada 5 s lo que se estaba tecleando).
  startAutoSec(){
    this.stopAutoSec();
    const recargar={stock:()=>this.loadStock(true), operarios:()=>this.loadOperarios(true), inventario:()=>this.loadAjustes(), partes:()=>this.loadPartes()};
    const fn=recargar[this.sec];
    // el stock completo es una consulta más pesada: cada 15 s basta
    if(fn) this._secTimer=setInterval(fn,this.sec==='stock'?15000:5000);
  },
  stopAutoSec(){ if(this._secTimer){ clearInterval(this._secTimer); this._secTimer=null; } },

  // ---------- CONSUMO ----------
  manualConsumo(){ const c=$('#manualC').value.trim().toUpperCase(); if(c){ $('#manualC').value=''; this.addCart(c); } },
  async addCart(code){
    code=String(code).trim().toUpperCase();
    if(this.cart.has(code)){ avisoEscaneo(code+': ya está en la lista'); return; }
    let u=null, notFound=false;
    try{ const {data,error}=await sb.from('unidades').select('id,ot,sku,estado,fabricada_at,consumida_at').eq('id',code).limit(1); if(error) u=null; else if(data&&data.length) u=data[0]; else notFound=true; }
    catch(e){ u=null; }
    if(notFound){
      // la etiqueta ya no existe (p. ej. sobraba y se quitó de la OT): si la OT tiene stock, se ofrece consumir otra unidad suya
      if(this.sust.has(code)){ toast(code+' ya se sustituyó por '+this.sust.get(code),'err'); beep(false); return; }
      const s=await this.buscarSustituta(code);
      if(!s){ avisoEscaneo(await porQueNoExiste(code)); beep(false); return; }
      const enMad=s.fabricada_at && Date.now()<new Date(s.fabricada_at).getTime()+this.mad*86400000;
      if(!confirm('La etiqueta '+code+' ya no existe (se retiró de la OT).\n\n¿Consumir en su lugar la unidad '+s.id+' (la más antigua de '+s.ot+' en stock)?'+(enMad?'\n\n⚠️ Ojo: todavía está en MADURACIÓN.':'')+'\n\nQuedará registrado.')){ beep(false); return; }
      this.sust.set(code,s.id);
      this.cart.set(s.id,{unidad_id:s.id,ot:s.ot,sku:s.sku,nombre:this.prodMap[s.sku]||s.sku,sustituye:code});
      beep(true); this.renderCart(); return;
    }
    if(u){
      if(u.estado!=='stock'){ avisoEscaneo(u.estado==='pendiente'?code+': aún no fabricada':code+': no consumible ('+u.estado+(u.estado==='consumida'&&u.consumida_at?' el '+fechaHoraES(u.consumida_at):'')+')'); beep(false); return; }
      if(u.fabricada_at){
        const dispo=new Date(u.fabricada_at).getTime()+this.mad*86400000;
        if(Date.now()<dispo){
          const fFecha=new Date(dispo).toLocaleDateString('es-ES',{day:'2-digit',month:'2-digit',year:'numeric'});
          if(!confirm('⚠️ '+code+' todavía está en MADURACIÓN (disponible el '+fFecha+').\n\n¿Seguro que quieres consumirlo de todos modos?')){ beep(false); return; }
        }
      }
      this.cart.set(code,{unidad_id:code,ot:u.ot,sku:u.sku,nombre:this.prodMap[u.sku]||u.sku});
    }else{
      this.cart.set(code,{unidad_id:code,ot:(code.split('-')[0]||''),sku:'',nombre:code});
    }
    beep(true); this.renderCart();
  },
  // unidad de la misma OT, en stock y más antigua, que no esté ya en la lista (null si no hay o el código no es de una OT)
  async buscarSustituta(code){
    const m=/^(OT\d+)-\d+$/.exec(code); if(!m) return null;
    try{
      const {data,error}=await sb.from('unidades').select('id,ot,sku,estado,fabricada_at').eq('ot',m[1]).eq('estado','stock').order('fabricada_at',{ascending:true}).order('id',{ascending:true}).limit(60);
      if(error||!data) return null;
      return data.find(x=>!this.cart.has(x.id))||null;
    }catch(e){ return null; }
  },
  removeCart(code){
    const it=this.cart.get(code); if(it&&it.sustituye) this.sust.delete(it.sustituye);
    this.cart.delete(code); this.renderCart();
  },
  renderCart(){
    const arr=[...this.cart.values()];
    $('#cartCount').textContent=arr.length;
    $('#cartVacio').classList.toggle('hidden', arr.length>0);
    $('#btnAceptar').disabled=arr.length===0;
    $('#btnAceptar').textContent=arr.length? `Aceptar consumo (${arr.length})`:'Aceptar consumo';
    $('#cartList').innerHTML=arr.map(it=>`<div class="urow">
      <div style="min-width:0"><div class="uid">${esc(it.unidad_id)}</div><div class="usub">${esc(it.nombre)} · ${esc(it.ot)}${it.sustituye?' · en lugar de '+esc(it.sustituye):''}</div></div>
      <button class="btn-ghost sm" data-uid="${esc(it.unidad_id)}" onclick="Enc.removeCart(this.dataset.uid)">${ICO.x}</button></div>`).join('');
  },
  async aceptarConsumo(){
    const arr=[...this.cart.values()];
    if(!arr.length) return;
    if(!confirm(`¿Consumir ${arr.length} núcleos?`)) return;
    const now=new Date().toISOString();
    for(const it of arr){
      qConsumir(it.unidad_id,now); // consume la unidad y, solo si se consumió, descuenta su reserva
      if(it.sustituye) qInsert('consumos_sustituidos',{etiqueta:it.sustituye,unidad_id:it.unidad_id,ot:it.ot,sku:it.sku,usuario:(this.user&&this.user.nombre)||null});
    }
    this.sust.clear();
    toast(arr.length+' en cola de consumo','ok'); beep(true,true);
    this.cart.clear(); this.renderCart();
  },

  // ---------- STOCK ----------
  async loadStock(silent){
    if(!silent || !this.stockData.length) $('#stockList').innerHTML='<div class="cargando">Cargando stock…</div>';
    try{
      const data=await selAll(()=>sb.from('unidades').select('sku,fabricada_at').eq('estado','stock'),['id']);
      const now=Date.now(), madms=this.mad*86400000, g={};
      (data||[]).forEach(u=>{
        const b=g[u.sku]||(g[u.sku]={sku:u.sku,disp:0,madur:0});
        const f=u.fabricada_at?new Date(u.fabricada_at).getTime():0;
        if(f && now-f>=madms) b.disp++; else b.madur++;
      });
      this.stockData=Object.values(g).sort((a,b)=>a.sku.localeCompare(b.sku));
      this.renderStock();
    }catch(e){ if(!silent) toast('Error stock: '+e.message,'err'); }
  },
  renderStock(){
    const q=($('#stockSearch').value||'').toLowerCase().trim();
    let arr=this.stockData;
    if(q) arr=arr.filter(b=>b.sku.toLowerCase().includes(q)||(this.prodMap[b.sku]||'').toLowerCase().includes(q));
    $('#stockList').innerHTML=arr.map(b=>{
      const nom=this.prodMap[b.sku]||b.sku, tot=b.disp+b.madur;
      return `<div class="urow">
        <div style="min-width:0"><div class="uid" style="font-family:var(--sans);font-size:17px">${esc(nom)}</div><div class="usub">${esc(b.sku)}</div></div>
        <div style="text-align:right">
          <div style="font-family:var(--mono);font-size:26px;font-weight:700">${tot}</div>
          <div><span class="stat-chip" style="background:#F7E8E0;color:#8F4222">Disp ${b.disp}</span><span class="stat-chip" style="background:#E1EAEF;color:#3C6375">Mad ${b.madur}</span></div>
        </div></div>`;
    }).join('')||'<div class="vacio">Sin stock.</div>';
  },

  // ---------- PUESTOS (ritmo y estado en vivo) ----------
  async loadOperarios(silent){
    if(!silent || !this._ops) $('#opsList').innerHTML='<div class="cargando">Cargando puestos…</div>';
    if(this.mad==null){ try{ const {data:cfg}=await sb.from('config').select('maduracion').eq('id',1).single(); if(cfg&&cfg.maduracion!=null) this.mad=cfg.maduracion; }catch(e){} }
    try{
      const hoy=new Date(); hoy.setHours(0,0,0,0); const hIso=hoy.toISOString();
      const ops=(await Login.lista()).filter(u=>u.tipo==='puesto'&&u.activo);
      const evs=await selAll(()=>sb.from('fabricacion_eventos').select('unidad_id,ot,sku,puesto_id,tipo,ts').gte('ts',hIso),['ts','unidad_id','tipo']);
      const {data:pars}=await sb.from('paradas').select('puesto_id,motivo,inicio,fin').gte('inicio',hIso);
      const {data:turs}=await sb.from('turnos').select('puesto_id,inicio,fin').gte('inicio',hIso);
      const now=Date.now();
      this._ops=(ops||[]).map(o=>{
        const evO=(evs||[]).filter(e=>e.puesto_id===o.id);
        const byU={}; evO.forEach(e=>{(byU[e.unidad_id]=byU[e.unidad_id]||[]).push(e);});
        let enCurso=[], hechas=0, durs=[];
        for(const uid in byU){
          const a=byU[uid].sort((x,y)=>new Date(x.ts)-new Date(y.ts));
          const inis=a.filter(x=>x.tipo==='inicio'), fins=a.filter(x=>x.tipo==='fin');
          fins.forEach((f,i)=>{ hechas++; const ini=inis[i]; if(ini){const d=(new Date(f.ts)-new Date(ini.ts))/1000; if(d>0&&d<86400)durs.push(d);} });
          if(inis.length>fins.length){ const li=inis[inis.length-1]; enCurso.push({sku:li.sku,ot:li.ot,uid,start:new Date(li.ts).getTime()}); }
        }
        const paroAct=(pars||[]).find(p=>p.puesto_id===o.id && !p.fin);
        const parosHoy=(pars||[]).filter(p=>p.puesto_id===o.id);
        const media=durs.length?durs.reduce((a,b)=>a+b,0)/durs.length:0;
        const uxh=media?Math.round(3600/media):0;
        const turno=(turs||[]).filter(t=>t.puesto_id===o.id).sort((a,b)=>new Date(b.inicio)-new Date(a.inicio))[0];
        let turnoDur=0, prodSeg=0, ocup=null, turnoAbierto=false;
        if(turno){
          const ini=new Date(turno.inicio).getTime();
          const finT=turno.fin? new Date(turno.fin).getTime(): now;
          turnoAbierto=!turno.fin;
          turnoDur=(finT-ini)/1000;
          let ps=parosHoy.filter(p=>new Date(p.inicio).getTime()>=ini)
            .reduce((a,p)=>a+((p.fin?new Date(p.fin).getTime():now)-new Date(p.inicio).getTime())/1000,0);
          prodSeg=Math.max(0,turnoDur-ps);
          ocup=turnoDur>0?Math.round(prodSeg/turnoDur*100):0;
        }
        return {o,enCurso,hechas,media,uxh,paroAct,parosHoy,turnoDur,prodSeg,ocup,turnoAbierto};
      });
      this.renderOperarios();
    }catch(e){ if(!silent || !this._ops) $('#opsList').innerHTML='<div class="vacio">Error: '+esc(e.message)+'</div>'; }
  },
  renderOperarios(){
    if(!this._ops||!this._ops.length){ $('#opsList').innerHTML='<div class="vacio">Sin puestos.</div>'; return; }
    $('#opsList').innerHTML=this._ops.map((x,xi)=>{
      const st = x.paroAct ? `<span class="badge par">${esc(x.paroAct.motivo)}</span>`
               : x.enCurso.length ? `<span class="badge act">Fabricando</span>`
               : `<span class="badge off">Sin turno</span>`;
      const cur = x.enCurso.map((c,ci)=>`<span class="stat-chip" style="background:#F7E8E0;color:#8F4222;cursor:pointer" onclick="Enc.verUnidad(${xi},${ci})">${esc(this.prodMap[c.sku]||c.sku)} · <span data-crono="${c.start}">0:00</span></span>`).join('');
      const parInfo = x.parosHoy.length? `${x.parosHoy.length} paradas`:'sin paradas';
      const turnoInfo = x.turnoDur? `Turno <b>${fmtHM(x.turnoDur)}</b>${x.turnoAbierto?'':' (cerrado)'} · Ocupación ${x.ocup}% · ${parInfo}`:'Sin turno abierto';
      return `<div class="op-card ${x.paroAct?'paro':''}">
        <div class="op-head"><div class="op-name">${esc(x.o.nombre)}</div>${st}</div>
        <div class="usub">Hechas hoy <b>${x.hechas}</b> · ${x.uxh} uds/h · media ${x.media?fmtDur(x.media):'—'}<br>${turnoInfo}</div>
        ${cur?`<div style="margin-top:9px">${cur}</div>`:''}
      </div>`;
    }).join('');
  },
  verUnidad(xi,ci){
    const x=this._ops[xi]; if(!x) return; const c=x.enCurso[ci]; if(!c) return;
    const nom=this.prodMap[c.sku]||c.sku;
    const ini=new Date(c.start);
    const mad=Number(this.mad||0);
    const dispo=new Date(c.start); dispo.setDate(dispo.getDate()+mad);
    const fH=d=>d.toLocaleTimeString('es-ES',{hour:'2-digit',minute:'2-digit'});
    const fD=d=>d.toLocaleDateString('es-ES',{weekday:'long',day:'2-digit',month:'long'});
    $('#opModalBx').innerHTML=`
      <button class="mclose" onclick="Enc.cerrarDetalle()">${ICO.x}</button>
      <h3 style="margin:0 0 2px">${esc(nom)}</h3>
      <div class="usub" style="margin-bottom:14px;color:var(--muted)">${esc(x.o.nombre)} · fabricando</div>
      <div class="det-row"><span class="k">Orden (OT)</span><span class="v">${esc(c.ot||'—')}</span></div>
      <div class="det-row"><span class="k">Hora de inicio</span><span class="v">${fH(ini)}</span></div>
      <div class="det-row"><span class="k">Maduración</span><span class="v">${mad} día${mad===1?'':'s'}</span></div>
      <div class="det-row"><span class="k">Disponible (aprox.)</span><span class="v">${fD(dispo)}</span></div>
      <div class="usub" style="margin-top:14px;font-size:14px;line-height:1.5;color:var(--muted)">La disponibilidad es una estimación (inicio + maduración). Se confirmará al terminar la fabricación.</div>`;
    $('#opModal').classList.add('on');
  },
  cerrarDetalle(){ $('#opModal').classList.remove('on'); },
  tick(){
    if(this.sec==='operarios'){
      document.querySelectorAll('#opsList [data-crono]').forEach(el=>{
        el.textContent=fmtDur((Date.now()-Number(el.dataset.crono))/1000);
      });
    }
  },

  // ---------- RECUENTO CON QR ----------
  // El QR de la hoja de Oficina es MOLYN-INV:<núcleo>|<total al imprimir>|<fecha>. También vale la etiqueta de una
  // unidad (se busca su núcleo) o escribir el SKU. Enseña lo que hay AHORA en la app (disponibles + madurando) y,
  // con lo contado, propone: cuadra / pedir alta / pedir baja (peticiones que aprueba Oficina, como el formulario).
  recManual(){ const c=$('#manualI').value.trim(); if(c){ $('#manualI').value=''; this.recScan(c); } },
  async recScan(txt){
    txt=String(txt||'').trim(); let sku=null, hoja=null, fechaHoja=null;
    const m=/^MOLYN-INV:(.+)$/i.exec(txt);
    try{
      if(m){ const p=m[1].split('|'); sku=p[0].trim().toUpperCase(); hoja=p[1]!==undefined&&p[1]!==''?Number(p[1]):null; fechaHoja=p[2]||null; }
      else{ const c=txt.toUpperCase();
        if(this.prodMap[c]) sku=c;
        else{ const {data}=await sb.from('unidades').select('sku').eq('id',c).limit(1); if(data&&data.length) sku=data[0].sku; } }
      if(!sku){ toast('Código no reconocido: '+txt,'err'); beep(false); return; }
      const [uds,pets]=await Promise.all([
        selAll(()=>sb.from('unidades').select('id,ot,estado,fabricada_at').eq('sku',sku).in('estado',['stock','pendiente']),['id']),
        sb.from('ajustes_inventario').select('tipo,cantidad').eq('sku',sku).eq('estado','pendiente').then(r=>r.data||[]).catch(()=>[])]);
      const now=Date.now(), madms=this.mad*86400000; let disp=0,madur=0,fab=0;
      uds.forEach(u=>{ if(u.estado==='pendiente'){ fab++; return; } const f=u.fabricada_at?new Date(u.fabricada_at).getTime():0; if(f&&now-f>=madms) disp++; else madur++; });
      // LOTES: lo que hay ahora de este núcleo agrupado por orden de trabajo (como la ficha del Dashboard en Oficina),
      // los más antiguos primero (FIFO), y las unidades más antiguas para saber cuáles buscar
      const porOt={};
      uds.forEach(u=>{ const k=u.ot||'—'; const o=porOt[k]||(porOt[k]={ot:k,disp:0,madur:0,fab:0,f0:null});
        if(u.estado==='pendiente'){ o.fab++; return; }
        const f=u.fabricada_at?new Date(u.fabricada_at).getTime():0;
        if(f&&now-f>=madms) o.disp++; else o.madur++;
        if(f&&(o.f0==null||f<o.f0)) o.f0=f; });
      const ots=Object.keys(porOt).filter(k=>k!=='—');
      try{ if(ots.length){ const {data:od}=await sb.from('ordenes').select('ot,cantidad,lanzada_at').in('ot',ots); (od||[]).forEach(o=>{ if(porOt[o.ot]){ porOt[o.ot].total=o.cantidad; porOt[o.ot].lanzada=o.lanzada_at; } }); } }catch(e){}
      const lotes=Object.values(porOt).sort((a,b)=>((b.disp+b.madur>0)-(a.disp+a.madur>0))||((a.f0==null)-(b.f0==null))||((a.f0||0)-(b.f0||0))||String(a.ot).localeCompare(String(b.ot)));
      const fifo=uds.filter(u=>u.estado==='stock').map(u=>({id:u.id,f:u.fabricada_at?new Date(u.fabricada_at).getTime():0})).sort((a,b)=>(a.f-b.f)||String(a.id).localeCompare(String(b.id))).slice(0,6).map(x=>x.id);
      this.rec={sku,disp,madur,total:disp+madur,fab,hoja,fechaHoja,pets,lotes,fifo};
      beep(true); this.pintarRec(this.rec.total);
    }catch(e){ toast('Error: '+(e.message||e),'err'); }
  },
  pintarRec(contado){
    const r=this.rec; if(!r) return;
    const med=(r.sku.replace(/^N\d{3}/,'').match(/(\d{2,3})\s*[xX]\s*(\d{3})/)||[]);
    const fHoja=r.fechaHoja?new Date(r.fechaHoja).toLocaleString('es-ES',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}):'';
    const avisos=[];
    if(r.hoja!=null) avisos.push(r.hoja===r.total?`<div class="rec-aviso inf">En la hoja (${esc(fHoja)}) ponía <b>${r.hoja}</b>: no ha cambiado.</div>`
      :`<div class="rec-aviso warn">En la hoja (${esc(fHoja)}) ponía <b>${r.hoja}</b> y ahora hay <b>${r.total}</b>: se ha fabricado o consumido desde que se imprimió. Cuenta lo que hay ahora.</div>`);
    if(r.pets.length) avisos.push(`<div class="rec-aviso warn">Ya hay ${r.pets.length===1?'una petición':r.pets.length+' peticiones'} pendiente${r.pets.length===1?'':'s'} de este núcleo en oficina (${r.pets.map(p=>(p.tipo==='alta'?'alta ':p.tipo==='baja'?'baja ':'OT ')+Math.abs(p.cantidad)).join(', ')}). Cuando la aprueben, cambiará lo que ves.</div>`);
    if(r.fab) avisos.push(`<div class="rec-aviso inf">Además hay <b>${r.fab}</b> fabricándose (no cuentan: aún no están en el almacén).</div>`);
    const pi=this._pistas&&this._pistas[r.sku]; if(pi) avisos.push(`<div class="rec-aviso warn">Este núcleo tiene ${pi.etq?pi.etq+' etiquetas sin terminar desde hace días':''}${pi.etq&&pi.res?' y ':''}${pi.res?pi.res+' reservas viejas sin consumir':''}: puede ser la causa si no cuadra.</div>`);
    const ya=(this.recLineas||[]).find(x=>x.sku===r.sku); if(ya) avisos.push(`<div class="rec-aviso inf">Ya lo contaste en este recuento: <b>${ya.contado}</b>. Si lo guardas otra vez, se sustituye.</div>`);
    const fD=ts=>ts?new Date(ts).toLocaleDateString('es-ES',{day:'2-digit',month:'2-digit'}):'';
    const lotesHtml=`<div class="rec-lotes"><div class="rl-t">Lotes ahora mismo</div>${(r.lotes||[]).length?(r.lotes||[]).map(l=>`<div class="rec-lote">
        <div class="rl-n">${esc(l.ot)}<small>${l.lanzada?'lanzada '+fD(l.lanzada):''}${l.total?(l.lanzada?' · ':'')+'de '+l.total:''}</small></div>
        <div class="rl-c"><span class="d${l.disp?'':' z'}">${l.disp} disp</span><span class="m${l.madur?'':' z'}">${l.madur} mad</span><span class="f${l.fab?'':' z'}">${l.fab} fab</span></div></div>`).join('')
      :'<div class="vacio" style="padding:10px 0;text-align:left">Este núcleo no tiene stock ni unidades en fabricación.</div>'}
      ${(r.fifo||[]).length?`<div class="rec-fifo">Más antiguas: ${r.fifo.map(esc).join(' → ')}</div>`:''}</div>`;
    $('#recNuc').innerHTML=`<div class="rec-nuc">
      <div class="rn-t">${esc(med[1]?(+med[1])+' × '+(+med[2]):(this.prodMap[r.sku]||r.sku))}</div><div class="rn-c">${esc(r.sku)}${this.prodMap[r.sku]&&this.prodMap[r.sku]!==r.sku?' · '+esc(this.prodMap[r.sku]):''}</div>
      <div class="rec-nums"><div>Disponibles<b>${r.disp}</b></div><div>Madurando<b>${r.madur}</b></div><div class="tot">En la app<b>${r.total}</b></div></div>
      ${lotesHtml}
      ${avisos.join('')}
      <div class="rec-cont"><span>Maduros<small>disponibles ya</small></span><div class="stp"><button onclick="Enc.recPaso('D',-1)">−</button><input id="recContD" type="number" min="0" inputmode="numeric" value="${r.disp}" oninput="Enc.recRes()"><button onclick="Enc.recPaso('D',1)">+</button></div></div>
      <div class="rec-cont"><span>Madurando<small>aún en maduración</small></span><div class="stp"><button onclick="Enc.recPaso('M',-1)">−</button><input id="recContM" type="number" min="0" inputmode="numeric" value="${r.madur}" oninput="Enc.recRes()"><button onclick="Enc.recPaso('M',1)">+</button></div></div>
      <div id="recRes"></div>
      <label class="chk" id="recMadWrap" style="display:none"><input type="checkbox" id="recMad"> Las que sobran están madurando</label>
      <button id="recBtn" class="btn-ink full" onclick="Enc.recEnviar()"></button>
    </div>`;
    this.recRes();
    const el=$('#recNuc'); if(el&&el.scrollIntoView) el.scrollIntoView({behavior:'smooth',block:'start'});
  },
  recPaso(k,d){ const i=$('#recCont'+k); i.value=Math.max(0,(parseInt(i.value)||0)+d); this.recRes(); },
  recContado(){ const D=Math.max(0,parseInt($('#recContD').value)||0), M=Math.max(0,parseInt($('#recContM').value)||0); return {D,M,c:D+M}; },
  recRes(){
    const r=this.rec; if(!r) return; const {D,M,c}=this.recContado(), d=c-r.total, cambia=D!==r.disp||M!==r.madur;
    const det=`<div style="font-size:14px;font-weight:600;margin-top:4px">Total contado ${c}${cambia&&d===0?' · cambia cuántos están maduros ('+r.disp+' → '+D+')':''}</div>`;
    $('#recRes').innerHTML=(d===0?(cambia?'<div class="rec-res alta">Mismo total, distinta maduración':'<div class="rec-res ok">✓ Cuadra con la app'):d>0?`<div class="rec-res alta">Sobran ${d} respecto a la app`:`<div class="rec-res baja">Faltan ${-d} respecto a la app`)+det+'</div>';
    $('#recMadWrap').style.display='none';
    $('#recBtn').textContent=d===0&&!cambia?'✓ Cuadra · guardar y siguiente':`Guardar en el recuento (${d>0?'+':''}${d})`;
  },
  // ---- recuento: un recuento abierto a la vez (compartido por los encargados); cada núcleo, una línea ----
  async recAbierto(crear){
    if(this.recId) return this.recId;
    const {data,error}=await sb.from('recuentos').select('id,tipo,creado_at').eq('estado','abierto').order('creado_at',{ascending:false}).limit(1);
    if(error) throw new Error(/recuento/.test(error.message)?'falta ejecutar 01_recuentos.sql en la base de pruebas':error.message);
    if(data&&data.length){ this.recId=data[0].id; this.recInfo=data[0]; return this.recId; }
    if(!crear) return null;
    const tipo=this.recEsDiaCiclo()?'ciclico':'completo';
    const ins=await sb.from('recuentos').insert({tipo,estado:'abierto',creado_por:this.user.id,creado_at:new Date().toISOString()}).select().single();
    if(ins.error) throw ins.error;
    this.recId=ins.data.id; this.recInfo=ins.data; return this.recId;
  },
  async recEnviar(){
    const r=this.rec; if(!r) return; const {D,M,c}=this.recContado();
    const btn=$('#recBtn'); btn.disabled=true;
    try{
      const id=await this.recAbierto(true);
      const fila={recuento_id:id,sku:r.sku,app_disp:r.disp,app_madur:r.madur,app_total:r.total,contado:c,contado_disp:D,contado_madur:M,hoja:r.hoja,contado_por:this.user.id,contado_at:new Date().toISOString(),estado:'pendiente'};
      const ya=(this.recLineas||[]).find(x=>x.sku===r.sku);
      if(ya&&fila.hoja==null) fila.hoja=ya.hoja; // si se vuelve a contar sin el QR de la hoja, se conserva lo que ponía
      const res=ya?await sb.from('recuento_lineas').update(fila).eq('id',ya.id):await sb.from('recuento_lineas').insert(fila);
      if(res.error) throw new Error(/contado_disp|contado_madur/.test(res.error.message||'')?'falta volver a ejecutar "Aplicar SQL a PRUEBAS" (columnas nuevas del recuento)':res.error.message);
      const d=c-r.total; toast(d===0?'✓ '+r.sku+' cuadra':r.sku+': '+(d>0?'+':'')+d+' guardado en el recuento','ok');
      this.rec=null; $('#recNuc').innerHTML=''; beep(true,true); await this.recCargar();
    }catch(e){ toast('Error: '+(e.message||e),'err'); btn.disabled=false; }
  },
  async recQuitar(id){
    if(!confirm('¿Quitar este núcleo del recuento?')) return;
    try{ const {error}=await sb.from('recuento_lineas').delete().eq('id',id); if(error) throw error; await this.recCargar(); }catch(e){ toast('Error: '+(e.message||e),'err'); }
  },
  async recTerminar(){
    const n=(this.recLineas||[]).length; if(!n) return;
    const dif=(this.recLineas||[]).filter(x=>x.contado!==x.app_total).length;
    if(!confirm(`¿Terminar el recuento y mandarlo a oficina?\n\n${n} núcleos contados · ${dif} con diferencia.\n\nOficina lo revisará contigo antes de cambiar el stock.`)) return;
    try{
      const {error}=await sb.from('recuentos').update({estado:'terminado',terminado_at:new Date().toISOString()}).eq('id',this.recId); if(error) throw error;
      toast('Recuento enviado a oficina','ok'); this.recId=null; this.recInfo=null; await this.recCargar();
    }catch(e){ toast('Error: '+(e.message||e),'err'); }
  },
  async recCargar(){
    try{
      this.recId=null; const id=await this.recAbierto(false);
      this.recLineas=id?await selAll(()=>sb.from('recuento_lineas').select('*').eq('recuento_id',id),['id']):[];
    }catch(e){ this.recLineas=[]; $('#recCab').innerHTML='<div class="rec-aviso warn">'+esc(e.message||e)+'</div>'; return; }
    this.pintarRecHechos(); this.recPintarCiclo(); this.recPintarPistas();
  },
  pintarRecHechos(){
    const a=(this.recLineas||[]).slice().sort((x,y)=>String(y.contado_at).localeCompare(String(x.contado_at)));
    const cab=$('#recCab'), el=$('#recHechos'); if(!el) return;
    cab.innerHTML=this.recInfo?`<div class="rec-aviso inf">Recuento ${this.recInfo.tipo==='ciclico'?'cíclico':''} abierto desde el <b>${new Date(this.recInfo.creado_at).toLocaleString('es-ES',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})}</b> · ${a.length} núcleos contados</div>`:'';
    if(!a.length){ el.innerHTML=''; return; }
    const ok=a.filter(x=>x.contado===x.app_total).length;
    el.innerHTML=`<h3 class="sec" style="margin-top:16px">Contados en este recuento <span class="pill-count">${a.length}</span></h3>
      <div style="font-size:14px;color:var(--muted);margin-bottom:4px">${ok} cuadran · ${a.length-ok} con diferencia · toca uno para volver a contarlo</div>
      ${a.map(x=>{ const d=x.contado-x.app_total; return `<div class="rec-hecho"><span class="rh-n" style="cursor:pointer" onclick="Enc.recScan('${esc(x.sku).replace(/'/g,"\\'")}')">${esc(x.sku)}</span>
        <span style="display:flex;align-items:center;gap:10px"><span style="font-family:var(--mono);font-weight:800;color:${d===0?'var(--green)':d>0?'#2F5566':'var(--red)'}">${d===0?'✓ '+x.contado:(d>0?'+':'')+d+' ('+x.contado+')'}</span>
        <button class="btn-ghost sm" style="min-height:40px;padding:6px 12px" onclick="Enc.recQuitar(${x.id})">${ICO.x}</button></span></div>`; }).join('')}
      <button class="btn-ink full" style="margin-top:14px" onclick="Enc.recTerminar()">Terminar recuento y mandar a oficina</button>`;
  },
  // ---- recuento cíclico: dos días por semana se proponen unos pocos núcleos para contar ----
  // CICLO_DIAS: 1 = lunes … 4 = jueves. CICLO_N: cuántos núcleos se proponen.
  CICLO_DIAS:[1,4], CICLO_N:5,
  recEsDiaCiclo(){ return this.CICLO_DIAS.includes(new Date().getDay()); },
  async recPintarCiclo(forzar){
    const el=$('#recCiclo'); if(!el) return;
    const nombres=['domingo','lunes','martes','miércoles','jueves','viernes','sábado'];
    if(!this.recEsDiaCiclo()&&!forzar){
      const prox=[1,2,3,4,5,6,7].map(k=>(new Date().getDay()+k)%7).find(d=>this.CICLO_DIAS.includes(d));
      el.innerHTML=`<div class="rec-aviso inf" style="display:flex;align-items:center;gap:10px">Próximo recuento cíclico: <b>${nombres[prox]}</b><button class="btn-ghost sm" style="margin-left:auto;min-height:40px;padding:6px 12px;font-size:14px" onclick="Enc.recPintarCiclo(true)">Ver propuesta</button></div>`; return; }
    try{
      if(!this.recProp||Date.now()-this.recProp.t>10*60000) this.recProp={t:Date.now(),lista:await this.recProponer()};
      const hechos=new Set((this.recLineas||[]).map(x=>x.sku)), L=this.recProp.lista;
      const n=L.filter(x=>hechos.has(x.sku)).length;
      el.innerHTML=`<div class="form-card" style="border:2px solid var(--terra);box-shadow:none">
        <div style="display:flex;align-items:center;gap:8px"><b style="font-size:17px">Hoy toca contar</b><span class="pill-count" style="margin-left:auto">${n}/${L.length}</span></div>
        <div style="font-size:14px;color:var(--muted);margin:2px 0 8px">Recuento cíclico: los que más se mueven, los que hace más que no se cuentan y los que tienen algo raro.</div>
        ${L.map(x=>`<div class="rec-hecho" style="cursor:pointer" onclick="Enc.recScan('${esc(x.sku).replace(/'/g,"\\'")}')"><span class="rh-n">${hechos.has(x.sku)?'✓ ':''}${esc(x.sku)}</span><span style="font-size:13px;color:var(--muted);text-align:right">${esc(x.por)}</span></div>`).join('')||'<div class="vacio">Nada que proponer.</div>'}</div>`;
    }catch(e){ el.innerHTML=''; }
  },
  async recProponer(){
    const ahora=Date.now(), D=86400000, desde=new Date(ahora-14*D).toISOString();
    const [stock,cons,lin,piste]=await Promise.all([
      selAll(()=>sb.from('unidades').select('sku').eq('estado','stock'),['id']),
      selAll(()=>sb.from('unidades').select('sku').eq('estado','consumida').gte('consumida_at',desde),['id']).catch(()=>[]),
      selAll(()=>sb.from('recuento_lineas').select('sku,contado_at'),['id']).catch(()=>[]),
      this.recPistas()]);
    const st={},co={},ult={}; stock.forEach(u=>st[u.sku]=(st[u.sku]||0)+1); cons.forEach(u=>co[u.sku]=(co[u.sku]||0)+1);
    lin.forEach(l=>{ const t=new Date(l.contado_at).getTime(); if(!ult[l.sku]||t>ult[l.sku]) ult[l.sku]=t; });
    const cand=new Set([...Object.keys(st),...Object.keys(piste.porSku)]);
    return [...cand].filter(s=>!(ult[s]&&ahora-ult[s]<3*D)).map(s=>{
      const dias=ult[s]?Math.floor((ahora-ult[s])/D):null, p=piste.porSku[s];
      const score=(co[s]||0)+Math.min(dias??30,30)*0.5+(p?20:0);
      const por=p?(p.etq?p.etq+' etiquetas sin cerrar':'')+(p.etq&&p.res?' · ':'')+(p.res?p.res+' reservas viejas':''):(co[s]?co[s]+' gastados en 14 días':'')+(dias==null?(co[s]?' · ':'')+'nunca contado':(dias>=7?' · '+dias+' días sin contar':''));
      return {sku:s,score,por}; }).sort((a,b)=>b.score-a.score).slice(0,this.CICLO_N);
  },
  // ---- pistas de por qué puede no cuadrar: etiquetas sin cerrar y reservas viejas sin consumir ----
  ETQ_DIAS:3, RES_DIAS:7,
  async recPistas(){
    const D=86400000;
    const [etq,res]=await Promise.all([
      selAll(()=>sb.from('unidades').select('sku,ot').eq('estado','pendiente').lt('lanzada_at',new Date(Date.now()-this.ETQ_DIAS*D).toISOString()),['id']).catch(()=>[]),
      selAll(()=>sb.from('reservas').select('sku,cantidad').eq('estado','pendiente').lt('created_at',new Date(Date.now()-this.RES_DIAS*D).toISOString()),['id']).catch(()=>[])]);
    const porSku={}; etq.forEach(u=>{ const x=porSku[u.sku]||(porSku[u.sku]={etq:0,res:0}); x.etq++; });
    res.forEach(r=>{ const x=porSku[r.sku]||(porSku[r.sku]={etq:0,res:0}); x.res+=Number(r.cantidad)||0; });
    return {etq:etq.length,res:res.reduce((a,r)=>a+(Number(r.cantidad)||0),0),porSku};
  },
  async recPintarPistas(){
    const el=$('#recPistas'); if(!el) return;
    try{ const p=await this.recPistas(); this._pistas=p.porSku;
      el.innerHTML=(p.etq||p.res)?`<div class="rec-aviso warn">Ojo: hay <b>${p.etq}</b> etiquetas lanzadas hace más de ${this.ETQ_DIAS} días sin terminar${p.res?` y <b>${p.res}</b> núcleos reservados hace más de ${this.RES_DIAS} días sin consumir`:''}. Si se fabricaron o se gastaron sin escanear, el stock no cuadrará: avisa a oficina.</div>`:'';
    }catch(e){ el.innerHTML=''; }
  },

  // ---------- INVENTARIO ----------
  setTipo(t){
    this.ajTipo=t;
    $('#tipoAlta').classList.toggle('on',t==='alta'); $('#tipoBaja').classList.toggle('on',t==='baja'); $('#tipoOT').classList.toggle('on',t==='ot');
    $('#ajMadurWrap').style.display=t==='alta'?'':'none';
    $('#ajNuc').style.display=t==='ot'?'none':'';
    $('#ajOTWrap').style.display=t==='ot'?'':'none';
    $('#ajCantLbl').textContent=t==='ot'?'etiquetas que sobran':'uds';
    if(t==='ot') this.loadOTs();
  },
  // OT abiertas para el desplegable de "OT: salieron menos"
  async loadOTs(){
    try{
      const {data}=await sb.from('ordenes').select('ot,sku,nombre,cantidad').eq('estado','abierta').order('ot',{ascending:false}).limit(300);
      this.otMap={}; (data||[]).forEach(o=>this.otMap[o.ot]=o);
      $('#otList').innerHTML=(data||[]).map(o=>`<option value="${esc(o.ot)}">${esc(this.prodMap[o.sku]||o.sku)} · ${o.cantidad} uds</option>`).join('');
    }catch(e){}
  },
  // desde "Partes": prepara la petición de esa OT (sobran etiquetas / salió una de más)
  pedirDesdeOT(btn,tipo){
    const ot=btn.dataset.ot, sku=btn.dataset.sku;
    if(tipo==='alta'){ this.go('inventario'); this.recScan(sku); toast('Cuenta los que hay de '+sku+' y guárdalo en el recuento'); return; }
    this.go('inventario'); this.setTipo(tipo);
    if(tipo==='ot'){ $('#ajOT').value=ot; }
    else{ $('#ajNuc').value=sku; $('#ajMadur').checked=true; $('#ajNota').value='Salió de más en '+ot; }
    $('#ajCant').value='1'; $('#ajCant').focus();
  },
  async enviarAjuste(){
    if(this.ajTipo==='ot') return this.enviarAjusteOT();
    const sku=$('#ajNuc').value.trim().toUpperCase();
    const cant=parseInt($('#ajCant').value)||0;
    if(!sku || !this.prodMap[sku]){ toast('Elige un núcleo válido','err'); return; }
    if(cant<1){ toast('Cantidad no válida','err'); return; }
    const row={sku, tipo:this.ajTipo, cantidad:cant, madurar:this.ajTipo==='alta'?$('#ajMadur').checked:false,
               estado:'pendiente', solicitado_por:this.user.id, nota:$('#ajNota').value.trim()||null};
    try{
      const {error}=await sb.from('ajustes_inventario').insert(row);
      if(error) throw error;
      toast('Enviado a oficina','ok');
      $('#ajNuc').value='';$('#ajCant').value='1';$('#ajNota').value='';$('#ajMadur').checked=false;
      this.loadAjustes();
    }catch(e){ toast('Error: '+e.message,'err'); }
  },
  // petición a oficina: en esta OT salieron menos núcleos y sobran etiquetas
  async enviarAjusteOT(){
    const ot=$('#ajOT').value.trim().toUpperCase();
    const cant=parseInt($('#ajCant').value)||0;
    if(!ot){ toast('Escribe la OT','err'); return; }
    if(cant<1){ toast('Cantidad no válida','err'); return; }
    try{
      let o=this.otMap&&this.otMap[ot];
      if(!o){ const {data}=await sb.from('ordenes').select('ot,sku,cantidad,estado').eq('ot',ot).maybeSingle(); o=data; }
      if(!o){ toast('Esa OT no existe','err'); return; }
      const row={sku:o.sku, tipo:'ot_menos', ot, cantidad:cant, madurar:false,
                 estado:'pendiente', solicitado_por:this.user.id, nota:$('#ajNota').value.trim()||null};
      const {error}=await sb.from('ajustes_inventario').insert(row);
      if(error) throw new Error(/\bot\b|column/i.test(error.message)?'falta ejecutar peticiones_ot.sql en Supabase ('+error.message+')':error.message);
      toast('Enviado a oficina','ok');
      $('#ajOT').value='';$('#ajCant').value='1';$('#ajNota').value='';
      this.loadAjustes();
    }catch(e){ toast('Error: '+e.message,'err'); }
  },
  async loadAjustes(){
    try{
      const {data}=await sb.from('ajustes_inventario').select('*').eq('solicitado_por',this.user.id).order('created_at',{ascending:false}).limit(30);
      const arr=data||[];
      $('#ajVacio').classList.toggle('hidden', arr.length>0);
      $('#ajList').innerHTML=arr.map(a=>{
        const nom=this.prodMap[a.sku]||a.sku;
        const est=a.estado==='aprobado'?'aprob':a.estado==='rechazado'?'rech':'pend';
        if(a.tipo==='ot_menos') return `<div class="aj-card">
          <div style="min-width:0"><div class="uid" style="display:flex;align-items:center;gap:8px"><span style="display:inline-flex;width:19px;height:19px;color:var(--terra)">${ICO.down}</span>${esc(a.ot||'OT')} · sobran ${a.cantidad} etiqueta${a.cantidad==1?'':'s'}</div>
          <div class="usub" style="color:var(--muted);font-size:14px">${esc(nom)}${a.nota?' · '+esc(a.nota):''}</div></div>
          <span class="aj-est ${est}">${esc(a.estado)}</span></div>`;
        const ico=a.tipo==='alta'?ICO.up:ICO.down;
        return `<div class="aj-card">
          <div style="min-width:0"><div class="uid" style="display:flex;align-items:center;gap:8px"><span style="display:inline-flex;width:19px;height:19px;color:${a.tipo==='alta'?'var(--green)':'var(--red)'}">${ico}</span>${a.tipo==='alta'?'Alta':'Baja'} · ${a.cantidad} uds</div>
          <div class="usub" style="color:var(--muted);font-size:14px">${esc(nom)}${a.nota?' · '+esc(a.nota):''}</div></div>
          <span class="aj-est ${est}">${esc(a.estado)}</span></div>`;
      }).join('');
    }catch(e){ $('#ajList').innerHTML='<div class="vacio">Error: '+esc(e.message)+'</div>'; }
  },

  // ---------- PARTES ----------
  // una OT con sus botones para pedir ajustes a oficina
  filaOT(o,conEstado){
    const est=conEstado?` · <b>${esc(o.estado||'')}</b>${o.lanzada_at?' · '+new Date(o.lanzada_at).toLocaleDateString('es-ES'):''}`:'';
    return `<div class="urow" style="flex-wrap:wrap"><div style="min-width:0;flex:1"><div class="uid">${esc(o.ot)} · ${esc(o.sku)}</div><div class="usub">${esc(o.nombre||'')}${est}</div></div><div style="font-family:var(--mono);font-weight:700;font-size:24px">${o.cantidad}</div>
      ${String(o.ot).startsWith('OTINV')?'':`<div style="display:flex;gap:8px;width:100%"><button class="btn-ghost sm" style="flex:1;font-size:15px" data-ot="${esc(o.ot)}" data-sku="${esc(o.sku)}" onclick="Enc.pedirDesdeOT(this,'ot')">Sobran etiquetas</button><button class="btn-ghost sm" style="flex:1;font-size:15px" data-ot="${esc(o.ot)}" data-sku="${esc(o.sku)}" onclick="Enc.pedirDesdeOT(this,'alta')">Salió de más</button></div>`}</div>`;
  },
  // busca OT por número o núcleo, sin importar el día en que se lanzó
  async buscarOT(){
    const q=$('#parteBuscar').value.trim().toUpperCase();
    if(!q){ $('#parteBusq').innerHTML=''; return; }
    try{
      const pat='%'+q.replace(/[%,()]/g,'')+'%';
      const {data,error}=await sb.from('ordenes').select('ot,sku,nombre,cantidad,estado,lanzada_at').or(`ot.ilike.${pat},sku.ilike.${pat}`).order('ot',{ascending:false}).limit(20);
      if(error) throw error;
      $('#parteBusq').innerHTML=(data&&data.length)?data.map(o=>this.filaOT(o,true)).join(''):'<div class="vacio">No hay ninguna OT con "'+esc(q)+'".</div>';
    }catch(e){ toast('Error buscando: '+e.message,'err'); }
  },
  async loadPartes(){
    const f=$('#parteFecha').value; if(!f) return;
    const ini=new Date(f+'T00:00:00'); const fin=new Date(f+'T23:59:59.999');
    const iIso=ini.toISOString(), fIso=fin.toISOString();
    try{
      const {data:ords}=await sb.from('ordenes').select('ot,sku,nombre,cantidad,lanzada_at').gte('lanzada_at',iIso).lte('lanzada_at',fIso).order('ot');
      const oarr=ords||[];
      $('#parteLanzVacio').classList.toggle('hidden', oarr.length>0);
      $('#parteLanz').innerHTML=oarr.map(o=>this.filaOT(o)).join('');

      const evs=await selAll(()=>sb.from('fabricacion_eventos').select('sku,tipo,ts').eq('tipo','fin').gte('ts',iIso).lte('ts',fIso),['ts','unidad_id']);
      const cons=await selAll(()=>sb.from('unidades').select('sku,consumida_at').gte('consumida_at',iIso).lte('consumida_at',fIso),['id']);
      const g={};
      (evs||[]).forEach(e=>{(g[e.sku]=g[e.sku]||{sku:e.sku,fab:0,con:0}).fab++;});
      (cons||[]).forEach(c=>{(g[c.sku]=g[c.sku]||{sku:c.sku,fab:0,con:0}).con++;});
      const marr=Object.values(g).sort((a,b)=>a.sku.localeCompare(b.sku));
      $('#parteMovVacio').classList.toggle('hidden', marr.length>0);
      $('#parteMov').innerHTML=marr.map(m=>{
        const nom=this.prodMap[m.sku]||m.sku;
        return `<div class="urow"><div style="min-width:0"><div class="uid" style="font-family:var(--sans);font-size:17px">${esc(nom)}</div><div class="usub">${esc(m.sku)}</div></div>
          <div style="text-align:right"><span class="stat-chip" style="background:#DFEEE3;color:#1F5A31">Fabr ${m.fab}</span><span class="stat-chip" style="background:#F8E2DC;color:#B23A22">Cons ${m.con}</span></div></div>`;
      }).join('');
    }catch(e){ toast('Error partes: '+e.message,'err'); }
  },

  // ---------- LOTES por programa ----------
  async loadLotes(){
    $('#lotesList').innerHTML='<div class="cargando">Cargando programas…</div>';
    try{
      const {data:prods}=await sb.from('productos').select('sku,descripcion');
      const progs=[...new Set((prods||[]).map(p=>{ const m=(p.descripcion||'').match(/\s*(N\d+)/); return m?m[1]:null; }).filter(Boolean))]
        .sort((a,b)=>a.length-b.length||a.localeCompare(b));
      let lotes={};
      try{ const {data:lt}=await sb.from('lotes_programa').select('programa,lote'); (lt||[]).forEach(r=>lotes[r.programa]=r.lote); }catch(e){}
      const nombres={N001:'Extra Firm',N002:'040',N003:'030',N004:'V50',N005:'Medium',N006:'V65/32',N007:'V65/40',N008:'V80 Soft',N009:'V80/40',N010:'Abatible',N011:'Kids',N012:'Articulado'};
      $('#lotesList').innerHTML=progs.map(p=>{
        const val=lotes[p]!=null?lotes[p]:10;
        const nom=nombres[p]||'';
        return `<div class="urow"><div style="min-width:0"><div class="uid">${esc(p)}</div><div class="usub">${esc(nom)}</div></div>
          <input type="number" min="1" max="9999" value="${val}" data-prog="${esc(p)}" class="loteInput" style="width:104px;padding:0 10px;border:2px solid var(--border);border-radius:var(--r-sm);text-align:center"></div>`;
      }).join('');
      if(!progs.length) $('#lotesList').innerHTML='<div class="vacio">No hay programas en el catálogo.</div>';
    }catch(e){ $('#lotesList').innerHTML='<div class="vacio">Error: '+esc(e.message)+'</div>'; }
  },
  async saveLotes(){
    const filas=[...document.querySelectorAll('#lotesList .loteInput')].map(i=>({programa:i.dataset.prog, lote:Math.max(1,parseInt(i.value)||10)}));
    if(!filas.length) return;
    try{
      const {error}=await sb.from('lotes_programa').upsert(filas,{onConflict:'programa'});
      if(error) throw error;
      toast('Lotes guardados','ok');
    }catch(e){ toast('Error al guardar: '+(e.message||e),'err'); }
  },

  // ---------- cámara ----------
  // la cámara sirve en Consumo (añade a la lista) y en Inventario (recuento con QR)
  async toggleCam(){
    if(this.camOn){ await this.stopCam(); return; }
    const rec=this.sec==='inventario', el=rec?'readerI':'readerC';
    $('#'+el).innerHTML='';
    try{
      this.cam=new Html5Qrcode(el,{verbose:false}); this.camSec=this.sec;
      const cfg={fps:10,qrbox:{width:230,height:230},aspectRatio:1.0};
      const onScan=txt=>{ const now=Date.now(); if(txt===this.lastScan.code && now-this.lastScan.t<3000) return; this.lastScan={code:txt,t:now}; rec?this.recScan(txt):this.addCart(txt); };
      try{ await this.cam.start({facingMode:'environment'},cfg,onScan,()=>{}); }
      catch(e1){ const cams=await Html5Qrcode.getCameras(); if(cams&&cams.length){ await this.cam.start(cams[cams.length-1].id,cfg,onScan,()=>{}); } else throw e1; }
      this.camOn=true; $(rec?'#camBtnI':'#camBtnC').innerHTML=ICO.camOff+'Apagar';
    }catch(e){ toast('No se pudo abrir la cámara: '+(e.message||e),'err'); $('#'+el).innerHTML=''; }
  },
  async stopCam(){
    try{ if(this.cam){ await this.cam.stop(); this.cam.clear(); } }catch(e){}
    this.camOn=false; this.cam=null; this.camSec=null;
    $('#camBtnC').innerHTML=ICO.cam+'Cámara'; $('#readerC').innerHTML='';
    $('#camBtnI').innerHTML=ICO.cam+'Cámara'; $('#readerI').innerHTML='';
  }
};

function fmtClock(d){
  let dia=d.toLocaleDateString('es-ES',{weekday:'short',day:'2-digit',month:'short'});
  dia=dia.replace('.','');
  dia=dia.charAt(0).toUpperCase()+dia.slice(1);
  const hora=d.toLocaleTimeString('es-ES',{hour:'2-digit',minute:'2-digit',second:'2-digit'});
  return dia+' · '+hora;
}
function tickClock(){ const el=$('#clockTxt'); if(el) el.textContent=fmtClock(new Date()); }
tickClock();
setInterval(tickClock,1000);

Q.load();
setInterval(()=>Q.flush(), 15000);
Disp.init().then(()=>Login.init()); // primero, que la tablet esté autorizada
// permite abrir la app sin conexión (ver sw.js). Solo en HTTPS (GitHub Pages).
if('serviceWorker' in navigator && location.protocol==='https:'){
  window.addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{}));
}
