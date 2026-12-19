/* Plan Repara · Conectar tu número de WhatsApp (solo el admin, con el código del móvil).
   Abre la ventana de Meta (registro insertado) para conectar el WhatsApp Business que ya
   usas en el móvil. Meta nos da un permiso de un solo uso que el servidor (función
   "whatsapp", /conectar) cambia por la llave: la llave nunca pasa por el navegador.
   Los dos números de abajo no son secretos: son la app y la configuración de Meta. */
(function () {
  'use strict';
  var P = window.PR, sb = P.sb, esc = P.esc, ic = P.ic;
  var APP_META = '1168915602546213';
  var CONFIG_META = '1059112183877886';
  var raiz = document.getElementById('raiz');
  var estado = {};
  var datos = {}; // lo que nos cuenta la ventana de Meta (qué cuenta has elegido)

  window.addEventListener('message', function (ev) {
    if (!/^https:\/\/([a-z0-9-]+\.)*facebook\.com$/i.test(ev.origin)) return;
    var d;
    try { d = typeof ev.data === 'string' ? JSON.parse(ev.data) : ev.data; } catch (e) { return; }
    if (!d || d.type !== 'WA_EMBEDDED_SIGNUP') return;
    var x = d.data || {};
    if (/^FINISH/.test(d.event || '')) {
      datos.waba_id = x.waba_id || datos.waba_id;
      datos.phone_id = x.phone_number_id || datos.phone_id;
    } else if (d.event === 'CANCEL') {
      datos.cancelado = true;
    } else if (d.event === 'ERROR') {
      datos.error = x.error_message || 'error sin detalle';
    }
  });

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
      '<li>Pulsa <b>«Conectar mi WhatsApp»</b>. Se abre una ventana de Facebook: entra con tu cuenta.</li>' +
      '<li>Si te pide un portfolio comercial, elige <b>Plan Repara</b>.</li>' +
      '<li>Cuando te pregunte por el número, elige <b>conectar la app WhatsApp Business que ya usas</b> (tu número 747 748 812), no un número nuevo.</li>' +
      '<li>En el móvil, abre WhatsApp Business y sigue lo que te pide (te llegará un mensaje para escanear un código).</li>' +
      '<li>Si te pregunta si quieres compartir el historial de chats, puedes decir que sí: solo guardamos los números, para que el asistente no moleste a la gente que ya conoces.</li></ol>' +
      '<button type="button" class="btn btn-green btn-block" id="conectar" disabled><span class="spin"></span>Cargando Facebook…</button>' +
      '<details><summary>¿Qué cambia en el móvil?</summary><p>Sigues usando WhatsApp Business igual: ves todos los mensajes y puedes contestar. ' +
      'Mientras esté conectado: las listas de difusión solo se pueden leer, los mensajes temporales y los de «ver una vez» se desactivan, ' +
      'y los dispositivos vinculados (como WhatsApp en el ordenador) se desconectan una vez; después los puedes volver a vincular (WhatsApp para Windows no). ' +
      'Los mensajes que mandas tú desde el móvil siguen siendo gratis.</p>' +
      '<p>Para quitarlo cuando quieras: en WhatsApp Business, entra en Ajustes → Cuenta, busca la plataforma de empresas (Business Platform) y pulsa Desconectar.</p></details></div>';
    raiz.innerHTML = h;
    var btn = raiz.querySelector('#conectar');
    btn.addEventListener('click', conectar);
    // Facebook se carga antes de pulsar: si no, el navegador bloquea la ventana
    cargarSdk().then(function () {
      btn.disabled = false;
      btn.innerHTML = ic('wa') + 'Conectar mi WhatsApp';
    }, function (e) {
      btn.innerHTML = 'Facebook no se ha cargado';
      btn.insertAdjacentHTML('afterend', '<p class="small" role="alert">' + esc(e.message) + '</p>');
    });
  }

  var sdk = null;
  function cargarSdk() {
    if (sdk) return sdk;
    sdk = new Promise(function (ok, ko) {
      if (window.FB) return ok();
      window.fbAsyncInit = function () {
        window.FB.init({appId: APP_META, autoLogAppEvents: true, xfbml: false, version: 'v27.0'});
        ok();
      };
      var s = document.createElement('script');
      s.async = true; s.defer = true; s.crossOrigin = 'anonymous';
      s.src = 'https://connect.facebook.net/es_ES/sdk.js';
      s.onerror = function () {
        sdk = null;
        ko(new Error('No se ha podido abrir Facebook. Si usas un bloqueador de anuncios, desactívalo en esta página y vuelve a cargarla.'));
      };
      document.head.appendChild(s);
    });
    return sdk;
  }

  function conectar() {
    var btn = raiz.querySelector('#conectar');
    if (!window.FB) return;
    datos = {};
    btn.disabled = true;
    // Meta no acepta aquí una función "async": por eso se llama a terminar() aparte
    window.FB.login(function (res) {
      var code = res && res.authResponse && res.authResponse.code;
      if (!code) {
        btn.disabled = false;
        pintar(datos.error ? tarjetaError('Meta ha dado un error: ' + datos.error)
          : '<div class="card estado mal" role="alert"><b>No se ha terminado</b><span>Has cerrado la ventana antes de acabar. Puedes volver a probar cuando quieras.</span></div>');
        return;
      }
      terminar(code);
    }, {
      config_id: CONFIG_META,
      response_type: 'code',
      override_default_response_type: true,
      extras: {setup: {}, featureType: 'whatsapp_business_app_onboarding', sessionInfoVersion: '3'}
    });
  }

  async function terminar(code) {
    var btn = raiz.querySelector('#conectar');
    btn.innerHTML = '<span class="spin"></span>Conectando…';
    try {
      // El aviso de la ventana de Meta (qué cuenta has elegido) puede llegar un poco después
      for (var i = 0; i < 20 && !datos.waba_id; i++) await new Promise(function (ok) { setTimeout(ok, 250); });
      var res = await sb.functions.invoke('whatsapp/conectar', {body: {code: code, waba_id: datos.waba_id || null, phone_id: datos.phone_id || null}});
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
      pintar(tarjetaError(e.message || String(e)));
    }
  }

  (async function empezar() {
    try {
      var s = await sb.auth.getSession();
      if (!s.data.session) return sinEntrar();
      var nivel = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
      if (nivel.error || nivel.data.currentLevel !== 'aal2') return sinEntrar();
      var r = await sb.rpc('whatsapp_conexion_estado');
      if (r.error) throw r.error;
      estado = r.data || {};
      pintar();
    } catch (e) {
      raiz.innerHTML = cabecera() + '<div class="card estado error"><b>No hemos podido mirar si está conectado</b><span>' + esc(P.traducir(e)) + '</span></div>';
    }
  })();
})();
