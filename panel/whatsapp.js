/* Plan Repara · Conectar tu número de WhatsApp (solo el admin, con el código del móvil).
   Abre Meta en esta misma pestaña (registro insertado) para conectar el WhatsApp Business que
   ya usas en el móvil. Al acabar, Meta vuelve aquí con un permiso de un solo uso que el servidor
   (función "whatsapp", /conectar) cambia por la llave: la llave nunca pasa por el navegador.
   (La ventana emergente de Facebook se quedaba cargando: por eso se usa la misma pestaña.)
   Los dos números de abajo no son secretos: son la app y la configuración de Meta. */
(function () {
  'use strict';
  var P = window.PR, sb = P.sb, esc = P.esc, ic = P.ic;
  var APP_META = '1168915602546213';
  var CONFIG_META = '1059112183877886';
  var VUELTA = location.origin + '/panel/whatsapp.html'; // también está en Meta y en el servidor
  var CLAVE_ESTADO = 'pr-wa-estado';
  var raiz = document.getElementById('raiz');
  var estado = {};

  // ¿Volvemos de Meta? Se lee y se limpia la dirección enseguida (el permiso es de un solo uso)
  var q = new URLSearchParams(location.search);
  var vuelta = q.has('code') || q.has('error') ? {code: q.get('code'), state: q.get('state'), error: q.get('error'), motivo: q.get('error_reason')} : null;
  if (vuelta) { try { history.replaceState(null, '', location.pathname); } catch (e) { /* sin historial */ } }

  function cabecera() {
    return '<a class="volver" href="./">← Volver al panel</a><h1>Conectar WhatsApp</h1>';
  }

  function sinEntrar() {
    raiz.innerHTML = cabecera() + '<div class="card"><p>Para conectar tu WhatsApp, entra primero en el panel con tu contraseña y el código del móvil, y luego vuelve aquí.</p>' +
      '<a class="btn btn-green" href="./">Entrar en el panel</a></div>';
  }

  function tarjetaError(texto) {
    return '<div class="card estado error" role="alert"><b>No se ha podido conectar</b><span>' + esc(texto) + '</span></div>';
  }

  function pintar(arriba) {
    var est = estado, h = cabecera() + (arriba || '');
    if (est.conectado) {
      h += '<div class="card estado ok"><b>✓ Tu WhatsApp está conectado</b><span>Número: <b>' + esc(est.telefono || '') + '</b>' + (est.nombre ? ' · ' + esc(est.nombre) : '') + '</span>' +
        (est.coexistencia ? '<span>Sigues usando WhatsApp Business en el móvil. Si contestas tú a un cliente desde el móvil, el asistente se calla con él.</span>' : '') +
        (est.conocidos ? '<span>' + Number(est.conocidos) + ' números que ya conoces (agenda y chats de antes): el asistente no les pregunta nada, los atiendes tú.</span>' : '') +
        (est.desde ? '<span class="small">Conectado el ' + esc(P.fecha(est.desde, true)) + '</span>' : '') + '</div>';
    } else if (est.estado === 'desconectado') {
      h += '<div class="card estado mal"><b>Tu WhatsApp se ha desconectado</b><span>Meta nos ha avisado' + (est.evento ? ' (' + esc(est.evento) + ')' : '') +
        '. Mientras tanto el asistente no contesta. Vuelve a conectarlo con el botón de abajo.</span></div>';
    } else {
      h += '<div class="card estado mal"><b>Tu número de WhatsApp aún no está conectado</b><span>Conéctalo para que el asistente conteste a los clientes y veas sus vídeos en el panel.</span></div>';
    }
    h += '<div class="card"><b>' + (est.conectado ? '¿Lo quieres volver a conectar?' : 'Cómo se conecta (unos 5 minutos)') + '</b><ol>' +
      '<li>Ten a mano el móvil con <b>WhatsApp Business</b> actualizado.</li>' +
      '<li>Pulsa <b>«Conectar mi WhatsApp»</b>. Se abre Facebook en esta misma pestaña: entra con tu cuenta.</li>' +
      '<li>Si te pide un portfolio comercial, elige <b>Plan Repara</b>.</li>' +
      '<li>Cuando te pregunte por el número, elige <b>conectar la app WhatsApp Business que ya usas</b> (tu número 747 748 812), no un número nuevo.</li>' +
      '<li>En el móvil, abre WhatsApp Business y sigue lo que te pide (te llegará un mensaje para escanear un código).</li>' +
      '<li>Si te pregunta si quieres compartir el historial de chats, puedes decir que sí: solo guardamos los números, para que el asistente no moleste a la gente que ya conoces.</li>' +
      '<li>Al terminar, Facebook te devuelve a esta página y se acaba de conectar solo.</li></ol>' +
      '<button type="button" class="btn btn-green btn-block" id="conectar">' + ic('wa') + 'Conectar mi WhatsApp</button>' +
      '<details><summary>¿Qué cambia en el móvil?</summary><p>Sigues usando WhatsApp Business igual: ves todos los mensajes y puedes contestar. ' +
      'Mientras esté conectado: las listas de difusión solo se pueden leer, los mensajes temporales y los de «ver una vez» se desactivan, ' +
      'y los dispositivos vinculados (como WhatsApp en el ordenador) se desconectan una vez; después los puedes volver a vincular (WhatsApp para Windows no). ' +
      'Los mensajes que mandas tú desde el móvil siguen siendo gratis.</p>' +
      '<p>Para quitarlo cuando quieras: en WhatsApp Business, entra en Ajustes → Cuenta, busca la plataforma de empresas (Business Platform) y pulsa Desconectar.</p></details></div>';
    raiz.innerHTML = h;
    raiz.querySelector('#conectar').addEventListener('click', conectar);
  }

  function conectar() {
    var btn = raiz.querySelector('#conectar');
    btn.disabled = true;
    btn.innerHTML = '<span class="spin"></span>Abriendo Facebook…';
    // Un código al azar para comprobar, a la vuelta, que la petición la hicimos nosotros
    var bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    var st = Array.from(bytes, function (b) { return b.toString(16).padStart(2, '0'); }).join('');
    try { sessionStorage.setItem(CLAVE_ESTADO, st); } catch (e) { /* sin almacenamiento */ }
    var extras = {setup: {}, featureType: 'whatsapp_business_app_onboarding', sessionInfoVersion: '3'};
    location.href = 'https://www.facebook.com/v27.0/dialog/oauth?' + new URLSearchParams({
      client_id: APP_META,
      config_id: CONFIG_META,
      response_type: 'code',
      override_default_response_type: 'true',
      redirect_uri: VUELTA,
      state: st,
      extras: JSON.stringify(extras)
    }).toString();
  }

  async function terminar(code) {
    raiz.innerHTML = cabecera() + '<div class="card"><b>Conectando tu WhatsApp…</b><span class="small">Un momento, no cierres esta página.</span>' +
      '<div class="loading"><span class="spin" aria-label="Conectando"></span></div></div>';
    try {
      var res = await sb.functions.invoke('whatsapp/conectar', {body: {code: code, redirect_uri: VUELTA}});
      if (res.error) {
        var msg = P.traducir(res.error);
        try { var j = await res.error.context.json(); if (j && j.error) msg = j.error; } catch (er) { /* sin detalle */ }
        throw new Error(msg);
      }
      var d = res.data || {};
      var r = await sb.rpc('whatsapp_conexion_estado');
      estado = r.error ? {conectado: true, telefono: d.telefono, nombre: d.nombre, coexistencia: d.coexistencia} : (r.data || {});
      pintar((d.avisos || []).length ? '<div class="card estado mal"><b>Conectado, con un detalle</b><span>' + d.avisos.map(esc).join('<br>') +
        ' El asistente funciona igual; solo puede que pregunte a alguien que ya conoces.</span></div>' : '');
      P.aviso('¡WhatsApp conectado!');
    } catch (e) {
      var r2 = await sb.rpc('whatsapp_conexion_estado');
      if (!r2.error) estado = r2.data || {};
      pintar(tarjetaError(e.message || String(e)));
    }
  }

  (async function empezar() {
    try {
      var s = await sb.auth.getSession();
      if (!s.data.session) return sinEntrar();
      var nivel = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
      if (nivel.error || nivel.data.currentLevel !== 'aal2') return sinEntrar();
      if (vuelta) {
        var esperado = null;
        try { esperado = sessionStorage.getItem(CLAVE_ESTADO); sessionStorage.removeItem(CLAVE_ESTADO); } catch (e) { /* sin almacenamiento */ }
        if (vuelta.code && esperado && vuelta.state === esperado) return terminar(vuelta.code);
        var r0 = await sb.rpc('whatsapp_conexion_estado');
        if (!r0.error) estado = r0.data || {};
        if (vuelta.code) return pintar(tarjetaError('No hemos podido comprobar que la petición venía de esta página. Vuelve a pulsar «Conectar mi WhatsApp».'));
        return pintar('<div class="card estado mal" role="alert"><b>No se ha terminado</b><span>' +
          (vuelta.motivo === 'user_denied' || vuelta.error === 'access_denied' ? 'Has cancelado en Facebook.' : 'Facebook ha devuelto un error' + (vuelta.error ? ' (' + esc(vuelta.error) + ')' : '') + '.') +
          ' Puedes volver a probar cuando quieras.</span></div>');
      }
      var r = await sb.rpc('whatsapp_conexion_estado');
      if (r.error) throw r.error;
      estado = r.data || {};
      pintar();
    } catch (e) {
      raiz.innerHTML = cabecera() + '<div class="card estado error"><b>No hemos podido mirar si está conectado</b><span>' + esc(P.traducir(e)) + '</span></div>';
    }
  })();
})();
