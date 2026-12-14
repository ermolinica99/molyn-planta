
// ============================================================
//  ENTORNO: esta misma página sirve para la app real y para el entorno de pruebas.
//  Si está en una carpeta /pruebas/ usa la base de datos de pruebas, guarda en el navegador
//  con el prefijo "pruebas:" (la app real y la de pruebas comparten dirección y si no se
//  mezclarían la sesión, la cola sin enviar y la caché) y muestra una franja roja.
// ============================================================
// Esta copia es la de PRUEBAS: siempre usa la base de datos de pruebas, se abra desde donde se abra
// (antes dependía de que la dirección tuviera /pruebas/; servida desde otra ruta habría usado la real).
// Al pasarla a la app real se vuelve a poner: const ES_PRUEBAS=/\/pruebas\//.test(location.pathname);
const ES_PRUEBAS=true;
if(ES_PRUEBAS){
  ['getItem','setItem','removeItem'].forEach(m=>{ const o=Storage.prototype[m]; Storage.prototype[m]=function(k,...a){ return o.call(this,'pruebas:'+k,...a); }; });
  document.title='[PRUEBAS] '+document.title;
  document.addEventListener('DOMContentLoaded',()=>{
    const b=document.createElement('div');
    b.textContent='ENTORNO DE PRUEBAS · los datos no son reales';
    b.style.cssText='position:fixed;left:0;right:0;bottom:0;z-index:99999;background:#C62828;color:#fff;text-align:center;font:700 13px/1 Arial,sans-serif;padding:6px;letter-spacing:.06em;pointer-events:none';
    document.body.appendChild(b);
  });
}
