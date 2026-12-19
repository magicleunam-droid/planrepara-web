/* Plan Repara · Conectar tu número de WhatsApp (solo el admin, con el código del móvil).
   El número pasa entero a Plan Repara: deja la app WhatsApp Business del móvil y contestas
   a los clientes desde el panel. (Meta solo deja usar la app y el asistente a la vez si eres
   «proveedor de tecnología», y para eso hace falta tener la empresa dada de alta.)
   Aquí pegas la llave permanente de Meta (usuario del sistema) y un PIN de 6 cifras que te
   inventas; el servidor (función "whatsapp", /activar) activa el número y guarda la llave.
   La llave no se guarda en el navegador ni vuelve nunca a la página. */
(function () {
  'use strict';
  var P = window.PR, sb = P.sb, esc = P.esc, ic = P.ic;
  var raiz = document.getElementById('raiz');
  var estado = {};

  function bonito(d) {
    d = String(d || '').replace(/\D/g, '');
    return d.length === 11 ? '+' + d.slice(0, 2) + ' ' + d.slice(2, 5) + ' ' + d.slice(5, 8) + ' ' + d.slice(8) : (d ? '+' + d : '');
  }

  function cabecera() {
    return '<a class="volver" href="./">← Volver al panel</a><h1>Conectar WhatsApp</h1>';
  }

  function sinEntrar() {
    raiz.innerHTML = cabecera() + '<div class="card"><p>Para conectar tu WhatsApp, entra primero en el panel con tu contraseña y el código del móvil, y luego vuelve aquí.</p>' +
      '<a class="btn btn-green" href="./">Entrar en el panel</a></div>';
  }

  function pintar(arriba) {
    var est = estado, h = cabecera() + (arriba || '');
    if (est.conectado) {
      h += '<div class="card estado ok"><b>✓ Tu WhatsApp está conectado</b><span>Número: <b>' + esc(est.telefono || '') + '</b>' + (est.nombre ? ' · ' + esc(est.nombre) : '') + '</span>' +
        (est.coexistencia ? '<span>Sigues usando WhatsApp Business en el móvil.</span>'
          : '<span>El asistente contesta a los clientes y tú les escribes desde el panel (en cada conversación de WhatsApp).</span>') +
        (est.desde ? '<span class="small">Conectado el ' + esc(P.fecha(est.desde, true)) + '</span>' : '') + '</div>';
    } else if (est.estado === 'desconectado') {
      h += '<div class="card estado mal"><b>Tu WhatsApp se ha desconectado</b><span>Meta nos ha avisado' + (est.evento ? ' (' + esc(est.evento) + ')' : '') +
        '. Mientras tanto el asistente no contesta. Vuelve a activarlo abajo.</span></div>';
    } else {
      h += '<div class="card estado mal"><b>Tu número de WhatsApp aún no está conectado</b><span>Conéctalo para que el asistente conteste a los clientes y veas sus vídeos en el panel.</span></div>';
    }
    if (!est.conectado) {
      h += '<div class="card"><b>Cómo se pasa el número a Plan Repara</b><ol>' +
        '<li>Guarda los chats que quieras conservar: en WhatsApp Business, abre el chat, pulsa el nombre y elige <b>«Exportar chat»</b>.</li>' +
        '<li>Borra la cuenta de ese número en WhatsApp Business: <b>Ajustes → Cuenta → Eliminar mi cuenta</b>. Espera unos 3 minutos.</li>' +
        '<li>En Meta, añade el número a tu cuenta de WhatsApp y verifícalo con el <b>código que te llega por SMS</b>.</li>' +
        '<li>En Meta, crea la <b>llave permanente</b> (usuario del sistema de Plan Repara, con los permisos de WhatsApp) y cópiala.</li>' +
        '<li>Pégala abajo, inventa un <b>PIN de 6 cifras</b> (apúntalo: Meta lo pide si algún día se vuelve a activar) y pulsa «Activar».</li></ol></div>';
    }
    h += '<form class="card" id="activar" autocomplete="off"><b>' + (est.conectado ? '¿Has cambiado la llave o el número?' : 'Activar el número') + '</b>' +
      '<div class="field"><label for="a-tel">Número</label><input id="a-tel" inputmode="tel" required value="' + esc(est.telefono || bonito(P.WHATSAPP)) + '"></div>' +
      '<div class="field"><label for="a-llave">Llave permanente de Meta</label><input id="a-llave" type="password" required autocomplete="off" spellcheck="false" placeholder="Pégala aquí"></div>' +
      '<div class="field"><label for="a-pin">PIN de 6 cifras (te lo inventas)</label><input id="a-pin" type="password" required inputmode="numeric" pattern="\\d{6}" maxlength="6" autocomplete="new-password"></div>' +
      '<button type="submit" class="btn btn-green btn-block">' + ic('wa') + (est.conectado ? 'Volver a activar' : 'Activar') + '</button>' +
      '<p class="small">La llave solo la guarda el servidor de Plan Repara: no se queda en este navegador ni se puede volver a ver.</p></form>' +
      '<details class="card"><summary>¿Qué cambia y cómo se deshace?</summary><p>Mientras el número esté en Plan Repara no se puede usar en la app WhatsApp Business del móvil: ' +
      'los clientes te escriben igual, les contesta el asistente y tú les escribes desde el panel. Los chats de esta etapa se quedan en el panel.</p>' +
      '<p>Para volver a usarlo en el móvil: se da de baja en Meta, se borra de tu cuenta de WhatsApp en Meta (si ha mandado mensajes de pago, Meta obliga a esperar 30 días) ' +
      'y lo vuelves a verificar en WhatsApp Business con el código SMS. Los chats de antes no vuelven: por eso conviene exportarlos.</p></details>';
    raiz.innerHTML = h;
    raiz.querySelector('#activar').addEventListener('submit', activar);
  }

  async function leerEstado() {
    var r = await sb.rpc('whatsapp_conexion_estado');
    if (r.error) throw r.error;
    estado = r.data || {};
  }

  async function activar(ev) {
    ev.preventDefault();
    var f = ev.currentTarget, btn = f.querySelector('button[type=submit]');
    var cuerpo = {telefono: f.querySelector('#a-tel').value.trim(), token: f.querySelector('#a-llave').value.trim(), pin: f.querySelector('#a-pin').value.trim()};
    if (!/^\d{6}$/.test(cuerpo.pin)) { P.aviso('El PIN tiene que ser de 6 cifras.', true); return; }
    try {
      var d = await P.conBoton(btn, async function () {
        var res = await sb.functions.invoke('whatsapp/activar', {body: cuerpo});
        if (res.error) {
          var msg = P.traducir(res.error);
          try { var j = await res.error.context.json(); if (j && j.error) msg = j.error; } catch (er) { /* sin detalle */ }
          throw new Error(msg);
        }
        return res.data || {};
      }, true);
      cuerpo = null;
      try { await leerEstado(); } catch (e) { estado = {conectado: true, telefono: d.telefono, nombre: d.nombre}; }
      pintar();
      P.aviso('¡WhatsApp conectado!');
    } catch (e) {
      f.querySelector('#a-llave').value = '';
      var viejo = raiz.querySelector('.estado.error');
      if (viejo) viejo.remove();
      f.insertAdjacentHTML('beforebegin', '<div class="card estado error" role="alert"><b>No se ha podido activar</b><span>' + esc(e.message || String(e)) + '</span></div>');
    }
  }

  (async function empezar() {
    try {
      var s = await sb.auth.getSession();
      if (!s.data.session) return sinEntrar();
      var nivel = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
      if (nivel.error || nivel.data.currentLevel !== 'aal2') return sinEntrar();
      await leerEstado();
      pintar();
    } catch (e) {
      raiz.innerHTML = cabecera() + '<div class="card estado error"><b>No hemos podido mirar si está conectado</b><span>' + esc(P.traducir(e)) + '</span></div>';
    }
  })();
})();
