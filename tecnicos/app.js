/* Plan Repara · App para técnicos (versión oficial, con datos reales) */
(function () {
  'use strict';
  var P = window.PR, sb = P.sb, esc = P.esc, ic = P.ic, eur = P.eur;
  var raiz = document.getElementById('raiz');

  var E = {
    user: null, perfil: null, tec: null, aj: null, tab: 'disp',
    trabajos: [], privado: {}, cambios: [], pagos: [], tarifa: [], cargado: false, entrando: false
  };

  var CONDICIONES = [
    'Plan Repara te ofrece trabajos ya diagnosticados por vídeo y con el <b>precio cerrado</b> al cliente. Tú eliges cuáles aceptas.',
    'Cobras el precio del trabajo menos el servicio de Plan Repara (8,18 €) y una comisión del 15 %. <b>Ves lo que cobras antes de aceptar.</b>',
    'Tú pones la pieza y la mano de obra. Plan Repara te paga por transferencia en 48 h desde que el cliente confirma que funciona.',
    'Si la avería es otra, lo avisas desde la app con una foto o un vídeo. <b>El precio nuevo lo pone siempre Plan Repara</b> y se lo envía al cliente.',
    'Si el cliente no acepta el precio nuevo en la visita, cobras <b>20 € por la visita</b>.',
    'El precio es cerrado y lo cobra Plan Repara: <b>nunca cobres nada al cliente en mano</b> ni le vendas piezas o arreglos por tu cuenta. Si lo haces, dejas de recibir trabajos.',
    'Si no tienes la pieza, dinos desde la app qué día te llega. Al terminar, haz una foto de <b>la pieza nueva puesta y de la vieja</b>, apunta su referencia y sube el <b>tique</b>.',
    'Lo que cobras ya incluye la pieza al precio de nuestra tarifa. Si te cuesta más, <b>pídenos permiso antes de comprarla</b> desde la app (con la captura del precio). Si lo aprobamos, te pagamos la diferencia, hasta lo que diga el tique.',
    'Las reparaciones tienen 12 meses de garantía. Si falla lo mismo, vuelves sin coste.',
    'Necesitas estar dado de alta como autónomo o empresa y tener un seguro de responsabilidad civil en vigor.',
    'Los datos del cliente (nombre, teléfono y dirección) solo los ves cuando aceptas el trabajo y solo para hacerlo.'
  ];
  var PRIVACIDAD = 'Responsable: puremagic (Plan Repara), NIF 46489124Y. Usamos tus datos para gestionar tu cuenta, ofrecerte trabajos y pagarte. ' +
    'No los vendemos ni los cedemos; el cliente de un trabajo que aceptas solo ve tu nombre. Se guardan en servidores de la Unión Europea. ' +
    'Puedes pedir verlos, corregirlos o borrarlos en planrepara@gmail.com, y borrar tu cuenta desde la app.';

  // ---------- Sesión ----------
  sb.auth.onAuthStateChange(function (ev, ses) {
    if (ev === 'PASSWORD_RECOVERY') { setTimeout(function () { mostrarAcceso('nueva'); }, 0); return; }
    if (ev === 'SIGNED_OUT') { E.user = null; E.cargado = false; setTimeout(function () { mostrarAcceso(); }, 0); return; }
    if (ses && ses.user && (ev === 'SIGNED_IN' || ev === 'INITIAL_SESSION') && !P.recuperacionPendiente()) {
      if (!E.user || E.user.id !== ses.user.id) setTimeout(function () { entrar(ses.user); }, 0);
    }
  });
  sb.auth.getSession().then(function (r) {
    if (P.recuperacionPendiente()) mostrarAcceso('nueva');
    else if (!r.data.session) mostrarAcceso();
  });

  function mostrarAcceso(modo) {
    P.acceso(raiz, {
      tag: 'Para técnicos', titulo: 'Tu app de trabajo',
      texto: 'Reparaciones cerca de ti, ya diagnosticadas por vídeo y con precio cerrado. Tú eliges cuáles haces.',
      tipo: 'tecnico', textoRegistro: 'Quiero trabajar con Plan Repara',
      subRegistro: 'Crea tu cuenta. Después completas tu perfil y lo revisamos en 24-48 h.',
      condiciones: 'Acepto las <button type="button" class="link" data-cond style="padding:0;font-size:inherit">condiciones para técnicos</button> y el tratamiento de mis datos.',
      modo: modo,
      alGuardarClave: function () { sb.auth.getUser().then(function (u) { if (u.data.user) entrar(u.data.user); }); }
    });
  }
  raiz.addEventListener('click', function (e) { if (e.target.closest('[data-cond]')) { e.preventDefault(); verCondiciones(); } });

  function verCondiciones() {
    P.abrirHoja(P.cabeceraHoja('Condiciones para técnicos', 'Resumen claro, sin letra pequeña') +
      '<ul class="cond">' + CONDICIONES.map(function (c) { return '<li>' + ic('check') + '<span>' + c + '</span></li>'; }).join('') + '</ul>' +
      '<div class="blk"><h4>Tus datos</h4><p class="small">' + esc(PRIVACIDAD) + '</p></div>' +
      '<button type="button" class="btn btn-navy btn-block" data-cerrar>Entendido</button>', 'Condiciones');
  }

  async function entrar(user) {
    if (E.entrando) return;
    E.entrando = true;
    E.user = user;
    raiz.innerHTML = '<div class="loading"><span class="spin" aria-label="Cargando"></span></div>';
    try {
      var r = await Promise.all([
        sb.from('perfiles').select('*').eq('id', user.id).maybeSingle(),
        sb.from('tecnicos').select('*').eq('id', user.id).maybeSingle(),
        sb.from('ajustes').select('*').maybeSingle()
      ]);
      r.forEach(function (x) { if (x.error) throw x.error; });
      E.perfil = r[0].data; E.tec = r[1].data; E.aj = r[2].data;
      if (E.aj) ['iva', 'servicio', 'comision', 'visita_no_aceptada'].forEach(function (k) { E.aj[k] = Number(E.aj[k]); });
      decidir();
    } catch (err) {
      raiz.innerHTML = pantalla('alert', 'No hemos podido cargar tu cuenta', esc(P.traducir(err)),
        '<button class="btn btn-green btn-block" type="button" data-reintentar>Volver a probar</button><button class="btn btn-ghost btn-block" type="button" data-salir>Cerrar sesión</button>');
    } finally { E.entrando = false; }
  }

  function decidir() {
    if (!E.perfil || E.perfil.rol !== 'tecnico' || !E.tec) {
      raiz.innerHTML = pantalla('user', 'Esta cuenta no es de técnico',
        'Has entrado con <b>' + esc(E.user.email) + '</b>, que no está registrada como técnico. Si quieres trabajar con Plan Repara, sal y crea una cuenta nueva con «Quiero trabajar con Plan Repara».',
        '<button class="btn btn-ghost btn-block" type="button" data-salir>Cerrar sesión</button>');
      return;
    }
    if (E.tec.estado === 'suspendido') {
      raiz.innerHTML = pantalla('lock', 'Tu cuenta está en pausa',
        'Ahora mismo no puedes recibir trabajos. Si crees que es un error, escríbenos y lo vemos.',
        '<a class="btn btn-green btn-block" href="https://wa.me/' + P.WHATSAPP + '">' + ic('wa') + 'Escribir a Plan Repara</a><button class="btn btn-ghost btn-block" type="button" data-salir>Cerrar sesión</button>');
      return;
    }
    if (!perfilCompleto()) { pantallaAlta(); return; }
    if (E.tec.estado === 'pendiente') { pantallaRevision(); return; }
    montarApp();
  }

  function perfilCompleto() {
    var t = E.tec;
    return t.zonas.length > 0 && t.aparatos.length > 0 && !!t.condiciones_aceptadas && !!t.nif && !!t.iban && !!(E.perfil.telefono);
  }

  function pantalla(icono, titulo, texto, botones) {
    return '<div class="auth-wrap"><div class="auth"><div class="auth-head"><span class="brand"><svg aria-hidden="true"><use href="#logo"/></svg><span>Plan <span class="r">Repara</span></span></span></div>' +
      '<div class="auth-card"><span class="ic">' + ic(icono) + '</span><h2>' + titulo + '</h2><p>' + texto + '</p>' + botones + '</div></div></div>';
  }

  raiz.addEventListener('click', function (e) {
    if (e.target.closest('[data-salir]')) { sb.auth.signOut(); return; }
    if (e.target.closest('[data-reintentar]') && E.user) { entrar(E.user); }
  });

  // ---------- Alta: completar el perfil ----------
  function formPerfil(modoAlta) {
    var t = E.tec, p = E.perfil;
    function chips(lista, sel, attr) {
      return '<div class="chips" data-grupo="' + attr + '">' + lista.map(function (x) {
        return '<button type="button" class="chip" data-val="' + esc(x[0]) + '" aria-pressed="' + (sel.indexOf(x[0]) >= 0) + '">' + esc(x[1]) + '</button>';
      }).join('') + '</div>';
    }
    return '<form id="f-perfil" style="display:grid;gap:14px">' +
      '<div class="field"><label for="p-nombre">Nombre y apellidos</label><input id="p-nombre" required maxlength="120" autocomplete="name" value="' + esc(p.nombre) + '"></div>' +
      '<div class="field"><label for="p-tel">Teléfono móvil</label><input id="p-tel" type="tel" required maxlength="20" autocomplete="tel" value="' + esc(p.telefono || '') + '"></div>' +
      '<div class="field"><span class="lab">¿En qué zonas trabajas?</span>' + chips(P.ZONAS.map(function (z) { return [z, z]; }), t.zonas, 'zonas') + '</div>' +
      '<div class="field"><span class="lab">¿Qué aparatos reparas?</span>' + chips(Object.keys(P.APARATOS).map(function (k) { return [k, P.APARATOS[k].n]; }), t.aparatos, 'aparatos') + '</div>' +
      '<div class="field"><span class="lab">¿Qué días puedes?</span>' + chips(P.DIAS, t.dias || [], 'dias') + '</div>' +
      '<div class="grid2"><div class="field"><label for="p-nif">NIF o CIF</label><input id="p-nif" required maxlength="12" autocapitalize="characters" value="' + esc(t.nif || '') + '"></div>' +
      '<div class="field"><label for="p-emp">Nombre comercial <span class="small">(opcional)</span></label><input id="p-emp" maxlength="120" value="' + esc(t.empresa || '') + '"></div></div>' +
      '<div class="field"><label for="p-iban">IBAN para cobrar</label><input id="p-iban" required maxlength="34" autocapitalize="characters" placeholder="ES00 0000 0000 0000 0000 0000" value="' + esc(t.iban || '') + '"></div>' +
      '<div class="field"><label for="p-seguro">Seguro de responsabilidad civil: válido hasta</label><input id="p-seguro" type="date" value="' + esc(t.seguro_rc_hasta || '') + '"><span class="hint">Lo necesitas para recibir trabajos. Si aún no lo tienes, déjalo en blanco y te ayudamos.</span></div>' +
      (modoAlta && !t.condiciones_aceptadas ? '<label class="check"><input type="checkbox" id="p-cond" required><span>He leído y acepto las <button type="button" class="link" data-cond style="padding:0;font-size:inherit">condiciones para técnicos</button>.</span></label>' : '') +
      '<button class="btn btn-green btn-block" type="submit">' + ic('check') + (modoAlta ? 'Enviar mi perfil' : 'Guardar cambios') + '</button></form>';
  }

  function leerChips(form, grupo) {
    return Array.prototype.map.call(form.querySelectorAll('[data-grupo="' + grupo + '"] [aria-pressed="true"]'), function (b) { return b.getAttribute('data-val'); });
  }

  async function guardarPerfil(form, modoAlta) {
    var zonas = leerChips(form, 'zonas'), aparatos = leerChips(form, 'aparatos'), dias = leerChips(form, 'dias');
    if (!zonas.length) throw new Error('Elige al menos una zona.');
    if (!aparatos.length) throw new Error('Elige al menos un aparato.');
    var nif = form.querySelector('#p-nif').value.replace(/[\s-]/g, '').toUpperCase();
    if (!/^[0-9XYZKLM][0-9]{7}[A-Z]$|^[ABCDEFGHJNPQRSUVW][0-9]{7}[0-9A-J]$/.test(nif)) throw new Error('Revisa el NIF o CIF: parece que no está completo.');
    var iban = form.querySelector('#p-iban').value.replace(/\s/g, '').toUpperCase();
    if (!/^[A-Z]{2}[0-9]{2}[A-Z0-9]{11,30}$/.test(iban)) throw new Error('Revisa el IBAN: debe empezar por ES y tener 24 caracteres.');
    var tel = form.querySelector('#p-tel').value.trim();
    if (tel.replace(/\D/g, '').length < 9) throw new Error('Revisa el teléfono.');
    var r1 = await sb.from('perfiles').update({nombre: form.querySelector('#p-nombre').value.trim(), telefono: tel}).eq('id', E.user.id);
    if (r1.error) throw r1.error;
    var cambios = {zonas: zonas, aparatos: aparatos, dias: dias, nif: nif, iban: iban,
      empresa: form.querySelector('#p-emp').value.trim() || null, seguro_rc_hasta: form.querySelector('#p-seguro').value || null};
    if (modoAlta && !E.tec.condiciones_aceptadas) cambios.condiciones_aceptadas = new Date().toISOString();
    var r2 = await sb.from('tecnicos').update(cambios).eq('id', E.user.id).select().single();
    if (r2.error) throw r2.error;
    E.tec = r2.data;
    E.perfil.nombre = form.querySelector('#p-nombre').value.trim();
    E.perfil.telefono = tel;
  }

  function enlazarForm(cont, modoAlta, despues) {
    cont.addEventListener('click', function (e) {
      var c = e.target.closest('.chip');
      if (c) c.setAttribute('aria-pressed', c.getAttribute('aria-pressed') === 'true' ? 'false' : 'true');
    });
    cont.addEventListener('submit', function (e) {
      if (e.target.id !== 'f-perfil') return;
      e.preventDefault();
      var btn = e.target.querySelector('button[type=submit]');
      P.conBoton(btn, function () { return guardarPerfil(e.target, modoAlta); }).then(despues).catch(function () {});
    });
  }

  function pantallaAlta() {
    raiz.innerHTML = '<div class="shell"><header class="top"><div class="top-row"><div class="hello"><span class="avatar" aria-hidden="true">' + esc(P.iniciales(E.perfil.nombre)) +
      '</span><div><small>Paso 2 de 3</small><b>Completa tu perfil</b></div></div><button type="button" class="refresh" data-salir aria-label="Cerrar sesión">' + ic('logout') + '</button></div></header>' +
      '<main class="content"><div class="card"><p>Con esto te enseñamos solo los trabajos de tus zonas y de los aparatos que reparas, y sabemos dónde pagarte.</p></div>' +
      '<div class="card">' + formPerfil(true) + '</div></main></div>';
    enlazarForm(raiz.querySelector('.content'), true, function () { P.aviso('Perfil enviado.'); decidir(); });
  }

  function pantallaRevision() {
    var t = E.tec;
    raiz.innerHTML = '<div class="shell"><header class="top"><div class="top-row"><div class="hello"><span class="avatar" aria-hidden="true">' + esc(P.iniciales(E.perfil.nombre)) +
      '</span><div><small>Hola</small><b>' + esc(E.perfil.nombre) + '</b></div></div><button type="button" class="refresh" data-recargar-estado aria-label="Comprobar de nuevo">' + ic('refresh') + '</button></div></header>' +
      '<main class="content"><div class="estado"><span class="ic">' + ic('clock') + '</span><h2>Estamos revisando tu perfil</h2>' +
      '<p>Normalmente tardamos 24-48 h. Te escribiremos por WhatsApp al ' + esc(E.perfil.telefono) + ' para conocerte y, en cuanto te aprobemos, aquí verás los trabajos de tu zona.</p></div>' +
      '<div class="card"><div class="steps">' +
      '<div class="stp ok"><i>' + ic('check') + '</i><span><b>Cuenta creada</b><small>' + esc(E.user.email) + '</small></span></div>' +
      '<div class="stp ok"><i>' + ic('check') + '</i><span><b>Perfil completo</b><small>' + esc(t.zonas.join(', ')) + ' · ' + esc(t.aparatos.map(function (a) { return P.aparato(a).n; }).join(', ')) + '</small></span></div>' +
      '<div class="stp"><i>3</i><span><b>Revisión de Plan Repara</b><small>Comprobamos tus datos y el seguro de responsabilidad civil.</small></span></div></div></div>' +
      '<details class="card"><summary style="font-weight:700;cursor:pointer">Cambiar mis datos</summary><div style="margin-top:12px">' + formPerfil(false) + '</div></details>' +
      '<button type="button" class="btn btn-ghost btn-block" data-instalar>' + ic('share') + 'Instalar la app en el móvil</button>' +
      '<button type="button" class="btn btn-ghost btn-block" data-salir>' + ic('logout') + 'Cerrar sesión</button></main></div>';
    enlazarForm(raiz.querySelector('.content'), false, function () { P.aviso('Datos guardados.'); });
    raiz.querySelector('[data-recargar-estado]').addEventListener('click', function () { entrar(E.user); });
  }

  // ---------- App principal ----------
  function montarApp() {
    raiz.innerHTML = '<div class="shell"><header class="top"><div class="top-row"><div class="hello"><span class="avatar" aria-hidden="true">' + esc(P.iniciales(E.perfil.nombre)) +
      '</span><div><small>' + saludo() + '</small><b>' + esc(E.perfil.nombre.split(' ')[0] || 'Técnico') + '</b></div></div>' +
      '<button type="button" class="refresh" id="b-recargar" aria-label="Actualizar">' + ic('refresh') + '</button></div>' +
      '<div class="avail"><p id="avail-txt"></p><button type="button" class="switch" id="online" role="switch" aria-label="Disponible para recibir trabajos"></button></div></header>' +
      '<main class="content" id="contenido" tabindex="-1"></main>' +
      '<nav class="tabs" role="tablist" aria-label="Secciones">' +
      tabBtn('disp', 'inbox', 'Disponibles') + tabBtn('mine', 'cal', 'Mis trabajos') + tabBtn('pay', 'euro', 'Cobros') + tabBtn('me', 'user', 'Perfil') + '</nav></div>';
    pintarDisponible();
    raiz.querySelector('#online').addEventListener('click', cambiarDisponible);
    raiz.querySelector('#b-recargar').addEventListener('click', function () { cargar(true); });
    raiz.querySelector('.tabs').addEventListener('click', function (e) {
      var b = e.target.closest('[data-tab]');
      if (b) { E.tab = b.getAttribute('data-tab'); pintar(); window.scrollTo(0, 0); }
    });
    raiz.querySelector('#contenido').addEventListener('click', clicContenido);
    raiz.querySelector('#contenido').addEventListener('submit', function (e) {
      if (e.target.id !== 'f-perfil') return;
      e.preventDefault();
      P.conBoton(e.target.querySelector('button[type=submit]'), function () { return guardarPerfil(e.target, false); })
        .then(function () { P.aviso('Datos guardados.'); }).catch(function () {});
    });
    pintar();
    cargar();
  }
  function tabBtn(id, icono, txt) {
    return '<button type="button" class="tab" role="tab" data-tab="' + id + '" aria-selected="' + (E.tab === id) + '">' + ic(icono) + txt + '<span class="badge" id="b-' + id + '"></span></button>';
  }
  function saludo() { var h = new Date().getHours(); return h < 14 ? 'Buenos días' : (h < 21 ? 'Buenas tardes' : 'Buenas noches'); }

  function pintarDisponible() {
    var on = !!E.tec.disponible;
    var sw = raiz.querySelector('#online');
    if (!sw) return;
    sw.setAttribute('aria-checked', String(on));
    raiz.querySelector('#avail-txt').innerHTML = on ? '<b>Disponible</b> · Te llegan trabajos de tus zonas' : '<b>En pausa</b> · No te llegan trabajos nuevos';
  }
  async function cambiarDisponible() {
    var nuevo = !E.tec.disponible;
    E.tec.disponible = nuevo; pintarDisponible();
    var r = await sb.from('tecnicos').update({disponible: nuevo}).eq('id', E.user.id);
    if (r.error) { E.tec.disponible = !nuevo; pintarDisponible(); P.aviso(P.traducir(r.error), true); return; }
    P.aviso(nuevo ? 'Ya estás disponible.' : 'Pausado: no te llegarán trabajos nuevos.');
    cargar();
  }

  var cargando = null;
  async function cargar(manual) {
    if (cargando) return cargando;
    var btn = raiz.querySelector('#b-recargar');
    if (btn) btn.classList.add('girando');
    cargando = (async function () {
      try {
        var r = await Promise.all([
          sb.from('trabajos').select('*').order('creado', {ascending: false}).limit(200),
          sb.from('cambios').select('*').order('id', {ascending: false}).limit(200),
          sb.from('pagos').select('*').order('creado', {ascending: false}).limit(500),
          E.tarifa.length ? {data: E.tarifa} : sb.from('tarifa').select('*').eq('activa', true).order('aparato').order('precio')
        ]);
        r.forEach(function (x) { if (x.error) throw x.error; });
        E.trabajos = r[0].data; E.cambios = r[1].data; E.pagos = r[2].data; E.tarifa = r[3].data;
        // El precio real de cada pieza y lo que te costó a ti (si aún no está instalado, no pasa nada)
        var rpp = await sb.rpc('precios_mis_trabajos');
        E.pp = {};
        if (!rpp.error) (rpp.data || []).forEach(function (x) { E.pp[x.trabajo_id] = x; });
        var mios = E.trabajos.filter(function (t) { return t.tecnico_id === E.user.id; }).map(function (t) { return t.id; });
        E.privado = {};
        if (mios.length) {
          var rp = await sb.from('trabajos_privado').select('*').in('trabajo_id', mios);
          if (rp.error) throw rp.error;
          rp.data.forEach(function (x) { E.privado[x.trabajo_id] = x; });
        }
        E.cargado = true;
        pintar();
        if (manual) P.aviso('Actualizado.');
      } catch (err) {
        if (/jwt|session/i.test(err.message || '')) { sb.auth.signOut(); return; }
        P.aviso(P.traducir(err), true);
      } finally {
        cargando = null;
        if (btn) btn.classList.remove('girando');
      }
    })();
    return cargando;
  }
  document.addEventListener('visibilitychange', function () { if (!document.hidden && E.cargado) cargar(); });
  setInterval(function () { if (!document.hidden && E.cargado && !document.querySelector('.sheet.on')) cargar(); }, 60000);

  function disponibles() {
    return E.trabajos.filter(function (t) { return t.estado === 'publicado' && !t.tecnico_id; });
  }
  function misTrabajos() {
    var hace30 = Date.now() - 30 * 864e5, hace7 = Date.now() - 7 * 864e5;
    var orden = {asignado: 0, terminado: 1, cobrado: 2, cancelado: 3};
    return E.trabajos.filter(function (t) {
      if (t.tecnico_id !== E.user.id) return false;
      if (t.estado === 'asignado') return true;
      if (t.estado === 'cancelado') return new Date(t.asignado || t.creado).getTime() > hace7;
      return new Date(t.terminado || t.creado).getTime() > hace30;
    }).sort(function (a, b) { return (orden[a.estado] - orden[b.estado]) || (new Date(b.asignado || 0) - new Date(a.asignado || 0)); });
  }
  function miCambio(id) {
    return E.cambios.find(function (c) { return c.trabajo_id === id && c.tecnico_id === E.user.id; });
  }
  function trabajo(id) { return E.trabajos.find(function (t) { return t.id === id; }); }

  function pintar() {
    var c = raiz.querySelector('#contenido');
    if (!c) return;
    raiz.querySelectorAll('.tab').forEach(function (b) { b.setAttribute('aria-selected', String(b.getAttribute('data-tab') === E.tab)); });
    var nd = disponibles().length, nm = misTrabajos().filter(function (t) { return t.estado === 'asignado'; }).length;
    raiz.querySelector('#b-disp').textContent = nd || '';
    raiz.querySelector('#b-mine').textContent = nm || '';
    if (!E.cargado) { c.innerHTML = '<div class="empty"><span class="spin" style="width:28px;height:28px;border:3px solid #cdd8e2;border-top-color:var(--green);border-radius:50%;animation:spin .8s linear infinite"></span>Cargando…</div>'; return; }
    c.innerHTML = E.tab === 'disp' ? vistaDisponibles() : E.tab === 'mine' ? vistaMios() : E.tab === 'pay' ? vistaCobros() : vistaPerfil();
  }

  // Si el cliente eligió entre dos opciones (p. ej. pantalla compatible u original), el técnico lo ve claro
  function elegida(t) { return t.opcion ? ' <b>El cliente ha elegido: ' + esc(t.opcion) + '.</b>' : ''; }
  function cabeceraTrabajo(t, etiqueta) {
    var a = P.aparato(t.aparato);
    return '<div class="job-head"><span class="ic">' + ic(a.i) + '</span><div><h3>' + esc(a.n) + (t.marca_modelo ? ' · ' + esc(t.marca_modelo) : '') + '</h3>' +
      '<small>' + esc(t.zona) + (t.barrio && t.barrio !== t.zona ? ' · ' + esc(t.barrio) : '') + (t.edad ? ' · ' + esc(t.edad) + ' años' : '') + '</small></div>' + (etiqueta || '') + '</div>';
  }
  function dinero(t) {
    return '<div class="money"><div><small>Paga el cliente</small><b>' + eur(t.precio) + '</b></div><div class="you"><small>Tú cobras (+ IVA)</small><b>' + eur(P.cobroTecnico(Number(t.precio), E.aj)) + '</b></div></div>';
  }
  function bloqueCambio(c, enDisponibles) {
    if (!c) return '';
    var tr = E.tarifa.find(function (x) { return x.id === c.tarifa_id; });
    var que = tr ? tr.nombre : (c.nota ? '«' + c.nota + '»' : 'otra avería');
    if (c.estado === 'pendiente') return '<div class="pending">' + ic('clock') + '<div><b>En revisión por Plan Repara</b><small>Has propuesto: ' + esc(que) + '. ' +
      (enDisponibles ? 'Si tienes razón, se lo enviamos al cliente con el precio nuevo y el trabajo queda reservado para ti.' : 'Revisamos tus pruebas y le mandamos al cliente el precio nuevo.') + '</small></div></div>';
    if (c.estado === 'enviado_cliente') return '<div class="pending">' + ic('clock') + '<div><b>Esperando al cliente</b><small>Le hemos enviado el precio nuevo (' + eur(c.precio_nuevo) + ', tú cobrarías ' + eur(P.cobroTecnico(Number(c.precio_nuevo), E.aj)) + ' + IVA).</small></div></div>';
    if (c.estado === 'aceptado') return '<div class="okbox">' + ic('check') + '<div><b>El cliente aceptó el precio nuevo</b><small>Diagnóstico corregido por ti: ' + esc(que) + '.</small></div></div>';
    if (c.estado === 'no_aceptado') return '<div class="pending">' + ic('alert') + '<div><b>El cliente no aceptó el precio nuevo</b><small>' + (c.momento === 'visita' ? 'Cobras ' + eur(E.aj.visita_no_aceptada) + ' por la visita. Lo verás en Cobros.' : 'El trabajo se ha cancelado.') + '</small></div></div>';
    if (c.estado === 'descartado' && enDisponibles) return '<div class="lock">' + ic('alert') + '<span>Revisamos tu propuesta y mantenemos el diagnóstico original.</span></div>';
    return '';
  }

  function vistaDisponibles() {
    var lista = disponibles();
    var h = '<div class="sec-title"><h2>Trabajos disponibles</h2><span>' + lista.length + ' cerca de ti</span></div>';
    if (!E.tec.disponible) h += '<div class="pending">' + ic('alert') + '<div><b>Estás en pausa</b><small>Activa «Disponible» arriba para ver los trabajos nuevos de tus zonas.</small></div></div>';
    if (!lista.length) return h + '<div class="empty">' + ic('inbox') + '<b>Ahora mismo no hay trabajos</b><span>Cuando salga uno en ' + esc(E.tec.zonas.join(', ')) + ' aparecerá aquí.</span></div>';
    return h + lista.map(function (t) {
      var c = miCambio(t.id);
      var tag = t.reservado_para === E.user.id ? '<span class="tagp navy">Para ti</span>' : (Date.now() - new Date(t.publicado || t.creado) < 864e5 ? '<span class="tagp">Nuevo</span>' : '');
      return '<article class="card">' + cabeceraTrabajo(t, tag) +
        '<div class="diag">' + ic('wrench') + '<span>' + esc(t.diagnostico || 'Diagnóstico pendiente') + elegida(t) + '</span></div>' +
        '<div class="meta">' + (t.franja ? '<span>' + ic('cal') + esc(t.franja) + '</span>' : '') + (t.tiempo ? '<span>' + ic('clock') + esc(t.tiempo) + '</span>' : '') +
        (P.llevaPieza(t.pieza_txt) ? '<span>' + ic('wrench') + esc(t.pieza_txt) + (t.pieza_dias > 0 ? ' · si no la tienes, ' + esc(P.textoPlazo(t.pieza_dias, true)) : '') + '</span>' : '') + '</div>' +
        dinero(t) + bloqueCambio(c, true) +
        '<button type="button" class="btn btn-navy btn-block" data-ver="' + t.id + '">Ver el trabajo</button></article>';
    }).join('');
  }

  function vistaMios() {
    var lista = misTrabajos();
    var h = '<div class="sec-title"><h2>Mis trabajos</h2><span>' + lista.filter(function (t) { return t.estado === 'asignado'; }).length + ' por hacer</span></div>';
    if (!lista.length) return h + '<div class="empty">' + ic('cal') + '<b>Aún no tienes trabajos</b><span>Acepta uno en «Disponibles» y aparecerá aquí con la dirección del cliente.</span></div>';
    return h + lista.map(function (t) {
      var pv = E.privado[t.id] || {}, c = miCambio(t.id);
      var tag = {asignado: '<span class="tagp navy">Por hacer</span>', terminado: '<span class="tagp">Hecho</span>', cobrado: '<span class="tagp">Cobrado</span>', cancelado: '<span class="tagp grey">Cancelado</span>'}[t.estado] || '';
      var h2 = '<article class="card">' + cabeceraTrabajo(t, tag);
      if (t.franja && t.estado === 'asignado') h2 += '<span class="when">' + ic('cal') + esc(t.franja) + '</span>';
      if (pv.nombre) {
        h2 += '<div class="client"><b>' + esc(pv.nombre) + '</b>' +
          '<a href="' + P.mapa(pv.direccion) + '" target="_blank" rel="noopener">' + ic('pin') + esc(pv.direccion) + '</a>' +
          '<a href="tel:' + esc(P.telLimpio(pv.telefono)) + '">' + ic('phonecall') + esc(pv.telefono) + '</a>' +
          (pv.notas ? '<span>' + ic('doc') + esc(pv.notas) + '</span>' : '') + '</div>';
      }
      h2 += '<div class="diag">' + ic('wrench') + '<span>' + esc(t.diagnostico || '') + (t.pieza_txt ? ' <b>Pieza:</b> ' + esc(t.pieza_txt) + '.' : '') + elegida(t) + '</span></div>' + dinero(t) + bloqueCambio(c, false) + bloquePieza(t) + bloquePrecio(t);
      if (t.estado === 'asignado') {
        var bloqueado = c && (c.estado === 'pendiente' || c.estado === 'enviado_cliente');
        h2 += '<div class="row2"><a class="btn btn-ghost" href="tel:' + esc(P.telLimpio(pv.telefono)) + '">' + ic('phonecall') + 'Llamar</a>' +
          '<a class="btn btn-ghost" href="' + P.mapa(pv.direccion || '') + '" target="_blank" rel="noopener">' + ic('nav') + 'Cómo llegar</a></div>' +
          (bloqueado ? '' : '<button type="button" class="btn btn-ghost btn-block" data-otra="' + t.id + '">' + ic('swap') + 'La avería es otra</button>') +
          '<button type="button" class="btn btn-green btn-block" data-terminar="' + t.id + '"' + (bloqueado ? ' disabled' : '') + '>' + ic('check') + 'Terminar el trabajo</button>';
      } else if (t.estado === 'cobrado') {
        h2 += '<div class="okbox">' + ic('check') + '<div><b>El cliente ya ha pagado a Plan Repara</b><small>Te pagamos en 48 h. Lo ves en Cobros.</small></div></div>';
      } else if (t.estado === 'terminado') {
        h2 += t.cliente_confirma ? '<div class="okbox">' + ic('check') + '<div><b>El cliente confirmó que funciona</b><small>Te pagamos en 48 h. Lo ves en Cobros.</small></div></div>'
          : '<div class="pending">' + ic('clock') + '<div><b>Esperando que el cliente confirme</b><small>Le hemos pedido que confirme que funciona. Te pagamos en 48 h desde que lo haga.</small></div></div>';
      }
      return h2 + '</article>';
    }).join('');
  }

  // ¿Tiene la pieza? Si no, qué día le llega (el cliente lo ve en su ficha)
  function bloquePieza(t) {
    if (t.estado !== 'asignado' || !P.llevaPieza(t.pieza_txt)) return '';
    if (t.pieza_llega) {
      var ya = t.pieza_llega <= P.hoyMadrid();
      return '<div class="okbox">' + ic(ya ? 'check' : 'cal') + '<div><b>' + (ya ? 'Tienes la pieza' : 'La pieza te llega el ' + esc(P.diaBonito(t.pieza_llega))) + '</b>' +
        '<small>' + (ya ? 'Llama al cliente para quedar.' : 'El cliente lo ve en su ficha. Llámale para quedar a partir de ese día.') +
        ' <button type="button" class="link" data-pieza="' + t.id + '">Cambiar</button></small></div></div>';
    }
    var senalPend = Number(t.senal) > 0 && !t.senal_pagada;
    return '<div class="pending">' + ic('wrench') + '<div><b>¿Tienes la pieza?</b><small>' + esc(t.pieza_txt) + '. ' +
      (senalPend ? 'El cliente aún no ha pagado la señal: <b>no la encargues todavía</b>, te avisamos aquí.' : 'Dinos si ya la tienes o qué día te llega, y el cliente lo verá en su ficha.') + '</small></div></div>' +
      '<button type="button" class="btn btn-ghost btn-block" data-pieza="' + t.id + '">' + ic('cal') + 'Ya la tengo / Qué día me llega</button>';
  }

  // El precio de la pieza: cuándo lo revisamos en las tiendas y lo que te costó a ti las otras veces
  function infoPieza(t) {
    var x = E.pp && E.pp[t.id];
    if (!x || !P.llevaPieza(t.pieza_txt)) return '';
    var dia = function (f) { return new Date(String(f).slice(0, 10) + 'T12:00:00').toLocaleDateString('es-ES', {day: 'numeric', month: 'short'}); };
    var l = [];
    if (x.revisado) l.push('Precio en tiendas revisado el ' + dia(x.revisado) + ': ' + (Number(x.tienda_max) > Number(x.tienda_min) ? 'de ' + eur(x.tienda_min) + ' a ' + eur(x.tienda_max) : eur(x.tienda_min)));
    if (x.tu_ultimo != null) l.push('La última vez te costó ' + eur(x.tu_ultimo) + ' (' + dia(x.tu_fecha) + ')' + (x.tus_compras > 1 ? '; de media, ' + eur(x.tu_media) + ' en ' + x.tus_compras + ' compras' : ''));
    return l.length ? '<p class="small">' + l.join('. ') + '.</p>' : '';
  }

  // Lo que le pagamos por la pieza y, si le cuesta más, el permiso
  function bloquePrecio(t) {
    if (t.estado !== 'asignado' || !P.llevaPieza(t.pieza_txt)) return '';
    var tope = Number(t.pieza_aprobada || t.pieza_coste || 0);
    if (t.permiso_estado === 'pendiente') return '<div class="pending">' + ic('clock') + '<div><b>Esperando nuestro permiso: ' + eur(t.permiso_importe) + '</b><small><b>No compres la pieza todavía.</b> Te contestamos aquí enseguida.</small></div></div>';
    var h = '';
    if (t.permiso_estado === 'aprobado') h += '<div class="okbox">' + ic('check') + '<div><b>Aprobado: te pagamos la pieza hasta ' + eur(tope) + '</b><small>Con el tique. Si te cuesta menos, te pagamos lo que diga el tique.</small></div></div>';
    if (t.permiso_estado === 'rechazado') h += '<div class="pending">' + ic('alert') + '<div><b>No aprobado</b><small>' + esc(t.permiso_nota || '') + ' La pieza sigue calculada a ' + eur(tope) + '.</small></div></div>';
    return h + '<p class="small">La pieza está calculada a ' + eur(tope) + '. <button type="button" class="link" data-permiso="' + t.id + '">¿Te cuesta más? Pide permiso antes de comprarla</button></p>' + infoPieza(t);
  }

  function abrirPermiso(id) {
    var t = trabajo(id);
    if (!t) return;
    var tope = Number(t.pieza_aprobada || t.pieza_coste || 0);
    var s = P.abrirHoja(P.cabeceraHoja('La pieza cuesta más', P.aparato(t.aparato).n + ' · ' + (t.pieza_txt || '')) +
      '<p>La pieza está calculada a <b>' + eur(tope) + '</b> (con IVA). Si en tu proveedor cuesta más, dinos cuánto y mándanos la captura del precio. <b>No la compres hasta que te contestemos.</b> El cliente paga lo mismo: la diferencia, si la aprobamos, la pagamos nosotros.</p>' +
      '<div class="field"><label for="m-imp">¿Cuánto cuesta? (€, con IVA)</label><input id="m-imp" type="number" inputmode="decimal" min="0" step="0.01" placeholder="Ej.: 80"></div>' +
      '<div class="field"><label for="m-donde">¿Dónde? (tienda o web)</label><input id="m-donde" maxlength="200" placeholder="Ej.: Recambios Gràcia / web del fabricante"></div>' +
      '<div id="m-file"></div>' +
      '<button type="button" class="btn btn-navy btn-block" id="m-ok" disabled>' + ic('share') + 'Pedir permiso</button>', 'La pieza cuesta más');
    var imp = s.querySelector('#m-imp'), donde = s.querySelector('#m-donde'), ok = s.querySelector('#m-ok'), leer;
    function revisar() { ok.disabled = !(Number(imp.value) > tope) || donde.value.trim().length < 3 || !(leer && leer()); }
    leer = P.campoArchivo(s.querySelector('#m-file'), {texto: 'Captura o foto del precio', accept: 'image/*', alCambiar: revisar});
    imp.addEventListener('input', revisar); donde.addEventListener('input', revisar);
    ok.addEventListener('click', function () {
      P.conBoton(ok, async function () {
        var ruta = await P.subir('pruebas', E.user.id, leer(), 'precio-' + id);
        var r = await sb.rpc('pieza_permiso', {p_trabajo: id, p_importe: Number(imp.value), p_donde: donde.value.trim(), p_prueba: ruta});
        if (r.error) throw r.error;
      }).then(function () { P.cerrarHoja(); P.aviso('Enviado. Te contestamos aquí: no la compres todavía.'); cargar(); }).catch(function () {});
    });
  }

  function abrirPieza(id) {
    var t = trabajo(id);
    if (!t) return;
    var hoy = P.hoyMadrid(), max = new Date(Date.now() + 60 * 864e5).toLocaleDateString('en-CA', {timeZone: 'Europe/Madrid'});
    var senalPend = Number(t.senal) > 0 && !t.senal_pagada;
    var s = P.abrirHoja(P.cabeceraHoja('La pieza', P.aparato(t.aparato).n + ' · ' + (t.pieza_txt || '')) +
      '<button type="button" class="btn btn-green btn-block" id="p-ya">' + ic('check') + 'Ya la tengo</button>' +
      (senalPend ? '<div class="pending">' + ic('alert') + '<div><b>No la encargues todavía</b><small>El cliente aún no ha pagado la señal de ' + eur(t.senal) + '. Te avisamos aquí en cuanto la pague.</small></div></div>'
        : '<div class="field"><label for="p-dia">Si la encargas, ¿qué día te llega?</label><input id="p-dia" type="date" min="' + hoy + '" max="' + max + '" value="' + esc(t.pieza_llega && t.pieza_llega > hoy ? t.pieza_llega : '') + '"></div>' +
          '<button type="button" class="btn btn-navy btn-block" id="p-ok" disabled>' + ic('cal') + 'Guardar el día</button>') +
      '<p class="small">El cliente lo verá en su ficha. Encarga la pieza exacta: si en las notas del trabajo está la referencia, usa esa.</p>', 'La pieza');
    function guardar(btn, dia) {
      P.conBoton(btn, async function () {
        var r = await sb.rpc('pieza_tecnico', {p_trabajo: id, p_llega: dia});
        if (r.error) throw r.error;
      }).then(function () { P.cerrarHoja(); P.aviso(dia <= hoy ? 'Apuntado: ya tienes la pieza.' : 'Apuntado: te llega el ' + P.diaBonito(dia) + '.'); cargar(); }).catch(function () {});
    }
    s.querySelector('#p-ya').addEventListener('click', function () { guardar(this, hoy); });
    var inp = s.querySelector('#p-dia'), ok = s.querySelector('#p-ok');
    if (inp) {
      var revisar = function () { ok.disabled = !inp.value || inp.value < hoy || inp.value > max; };
      inp.addEventListener('input', revisar); inp.addEventListener('change', revisar); revisar();
      ok.addEventListener('click', function () { guardar(ok, inp.value); });
    }
  }

  function vistaCobros() {
    var pend = 0, pagMes = 0, total = 0, ahora = new Date();
    E.pagos.forEach(function (p) {
      var x = Number(p.importe);
      total += x;
      if (p.estado === 'pendiente') pend += x;
      else if (p.pagado && new Date(p.pagado).getMonth() === ahora.getMonth() && new Date(p.pagado).getFullYear() === ahora.getFullYear()) pagMes += x;
    });
    var h = '<div class="sum"><small>Pendiente de cobrar</small><div class="big">' + eur(pend).replace(' €', '') + '<span>€ + IVA</span></div>' +
      '<div class="sum-row"><div><b>' + eur(pagMes) + '</b><small>Cobrado este mes</small></div><div><b>' + eur(total) + '</b><small>Total con Plan Repara</small></div></div></div>' +
      '<div class="sec-title"><h2>Movimientos</h2><span>' + E.pagos.length + '</span></div>';
    if (!E.pagos.length) return h + '<div class="empty">' + ic('euro') + '<b>Todavía no hay cobros</b><span>Cuando termines tu primer trabajo, lo verás aquí.</span></div>';
    h += '<div class="card">' + E.pagos.map(function (p) {
      var t = trabajo(p.trabajo_id), a = P.aparato(t && t.aparato);
      return '<div class="pay"><span class="ic">' + ic(t ? a.i : 'euro') + '</span><div><b>' + esc(p.concepto) + (t ? ' · ' + esc(a.n) : '') + '</b><small>' + P.fecha(p.creado) + '</small></div>' +
        '<div class="amt"><b>' + eur(p.importe) + '</b><span class="pill ' + (p.estado === 'pagado' ? 'ok">Pagado ' + P.fecha(p.pagado) : 'wait">Pendiente') + '</span></div></div>';
    }).join('<hr style="border:0;border-top:1px solid var(--line);margin:0">') + '</div>';
    return h + '<p class="note">Importes sin IVA: súmale el IVA en tu factura. Te pagamos por transferencia al IBAN de tu perfil.</p>';
  }

  function vistaPerfil() {
    return '<div class="card"><div class="prof"><span class="avatar" aria-hidden="true">' + esc(P.iniciales(E.perfil.nombre)) + '</span><div><h3>' + esc(E.perfil.nombre) + '</h3><small>' + esc(E.user.email) + '</small>' +
      '<span class="tagp" style="display:inline-block;margin-top:4px">Técnico verificado</span></div></div></div>' +
      '<div class="card"><h3 style="font-size:16px">Mis datos</h3>' + formPerfil(false) + '</div>' +
      '<div class="card"><h3 style="font-size:16px">Condiciones</h3><ul class="cond">' + CONDICIONES.slice(0, 5).map(function (c) { return '<li>' + ic('check') + '<span>' + c + '</span></li>'; }).join('') + '</ul>' +
      '<button type="button" class="link" data-cond style="justify-self:start">Ver todas las condiciones</button></div>' +
      '<button type="button" class="btn btn-ghost btn-block" data-instalar>' + ic('share') + 'Instalar la app en el móvil</button>' +
      '<a class="btn btn-ghost btn-block" href="https://wa.me/' + P.WHATSAPP + '">' + ic('wa') + 'Hablar con Plan Repara</a>' +
      '<button type="button" class="btn btn-ghost btn-block" data-salir>' + ic('logout') + 'Cerrar sesión</button>' +
      '<button type="button" class="btn btn-red btn-block" data-borrar>' + ic('trash') + 'Borrar mi cuenta</button>';
  }

  // ---------- Acciones ----------
  function clicContenido(e) {
    var b;
    if (e.target.closest('.chip')) { var ch = e.target.closest('.chip'); ch.setAttribute('aria-pressed', ch.getAttribute('aria-pressed') === 'true' ? 'false' : 'true'); return; }
    if ((b = e.target.closest('[data-ver]'))) return verTrabajo(Number(b.getAttribute('data-ver')));
    if ((b = e.target.closest('[data-otra]'))) return abrirCambio(Number(b.getAttribute('data-otra')), 'visita');
    if ((b = e.target.closest('[data-terminar]'))) return abrirTerminar(Number(b.getAttribute('data-terminar')));
    if ((b = e.target.closest('[data-pieza]'))) return abrirPieza(Number(b.getAttribute('data-pieza')));
    if ((b = e.target.closest('[data-permiso]'))) return abrirPermiso(Number(b.getAttribute('data-permiso')));
    if (e.target.closest('[data-borrar]')) return borrarCuenta();
  }
  document.addEventListener('click', function (e) {
    if (e.target.closest('[data-instalar]')) instalar();
    if (e.target.closest('#pr-sheet [data-cond]')) verCondiciones();
  });

  async function verTrabajo(id) {
    var t = trabajo(id);
    if (!t) return;
    var a = P.aparato(t.aparato), c = miCambio(id), d = P.desglose(Number(t.precio), t.pieza_coste, E.aj);
    var revisando = c && (c.estado === 'pendiente' || c.estado === 'enviado_cliente');
    var s = P.abrirHoja(P.cabeceraHoja(a.n + (t.marca_modelo ? ' · ' + t.marca_modelo : ''), t.zona + (t.barrio ? ' · ' + t.barrio : '') + (t.franja ? ' · ' + t.franja : '')) +
      '<div id="v-video">' + (t.video_path ? '<div class="novid">Cargando el vídeo…</div>' : '<div class="novid">Este trabajo no tiene vídeo</div>') + '</div>' +
      (t.descripcion_cliente ? '<div class="blk"><h4>Lo que cuenta el cliente</h4><p class="quote">' + esc(t.descripcion_cliente) + '</p></div>' : '') +
      '<div class="blk"><h4>Diagnóstico de Plan Repara</h4><div class="diag">' + ic('wrench') + '<span>' + esc(t.diagnostico || '') + elegida(t) + '</span></div></div>' +
      '<div class="meta">' + (t.pieza_txt ? '<span>' + ic('wrench') + esc(t.pieza_txt) + (Number(t.pieza_coste) ? ' (~' + eur(t.pieza_coste) + ')' : '') + '</span>' : '') +
      (t.tiempo ? '<span>' + ic('clock') + esc(t.tiempo) + '</span>' : '') + (t.edad ? '<span>' + ic('cal') + esc(t.edad) + ' años</span>' : '') + '</div>' +
      (t.estado === 'asignado' ? '' : infoPieza(t)) +
      '<div class="blk"><h4>Lo que cobras</h4><table class="calc"><tbody>' +
      '<tr><td>Paga el cliente (IVA incl.)</td><td>' + eur(t.precio) + '</td></tr>' +
      '<tr class="neg"><td>Sin IVA</td><td>' + eur(d.sinIva) + '</td></tr>' +
      '<tr class="neg"><td>Servicio de Plan Repara</td><td>− ' + eur(d.servicio) + '</td></tr>' +
      '<tr class="neg"><td>Comisión (' + Math.round(E.aj.comision * 100) + ' %)</td><td>− ' + eur(d.comision) + '</td></tr>' +
      '<tr class="tot"><td>Tú cobras (+ IVA)</td><td>' + eur(d.cobras) + '</td></tr></tbody></table>' +
      (d.pieza ? '<p class="small">Si la pieza te cuesta unos ' + eur(d.pieza) + ', te quedan unos ' + eur(d.neto) + ' limpios. Si te cuesta más, nos pides permiso antes de comprarla y, si lo aprobamos, te pagamos la diferencia.</p>' : '') + '</div>' +
      (P.llevaPieza(t.pieza_txt) ? '<div class="lock">' + ic('wrench') + '<span>' + (t.pieza_dias > 0 ? 'Si no tienes la pieza, ' + esc(P.textoPlazo(t.pieza_dias, true)) + '. ' : '') +
        'Al aceptar, dinos si ya la tienes o qué día te llega: el cliente lo verá en su ficha.' + (Number(t.senal) > 0 ? ' El cliente paga una señal de ' + eur(t.senal) + ' antes de que la encargues.' : '') + '</span></div>' : '') +
      '<div class="lock">' + ic('lock') + '<span>El nombre, la dirección y el teléfono del cliente los ves al aceptar.</span></div>' +
      bloqueCambio(c, true) +
      '<button type="button" class="btn btn-green btn-block" id="b-aceptar"' + (revisando ? ' disabled' : '') + '>' + ic('check') + 'Aceptar el trabajo</button>' +
      (revisando || t.reservado_para === E.user.id ? '' : '<button type="button" class="btn btn-ghost btn-block" id="b-duda">' + ic('swap') + 'Creo que la avería es otra</button>') +
      '<button type="button" class="link" id="b-no" style="justify-self:center">No me interesa</button>', 'Detalle del trabajo');
    s.querySelector('#b-aceptar').addEventListener('click', function () {
      P.conBoton(this, async function () {
        var r = await sb.rpc('aceptar_trabajo', {p_trabajo: id});
        if (r.error) throw r.error;
      }).then(function () {
        P.cerrarHoja(); E.tab = 'mine'; P.aviso('¡Trabajo aceptado! Ya tienes la dirección y el teléfono del cliente.'); cargar();
      }).catch(function () { cargar(); });
    });
    var bd = s.querySelector('#b-duda');
    if (bd) bd.addEventListener('click', function () { abrirCambio(id, 'antes'); });
    s.querySelector('#b-no').addEventListener('click', function () {
      P.conBoton(this, async function () {
        var r = await sb.rpc('descartar_trabajo', {p_trabajo: id});
        if (r.error) throw r.error;
      }).then(function () { P.cerrarHoja(); P.aviso('Vale, no te lo volveremos a enseñar.'); cargar(); }).catch(function () {});
    });
    if (t.video_path) {
      var url = await P.enlaceTemporal('videos', t.video_path);
      var cont = s.querySelector('#v-video');
      if (cont) cont.innerHTML = url ? (P.esVideo(t.video_path) ? '<video class="vid" src="' + esc(url) + '" controls playsinline preload="metadata"></video>' : '<img class="vid" src="' + esc(url) + '" alt="Foto del aparato" style="width:100%;border-radius:16px">') : '<div class="novid">No se ha podido cargar el vídeo</div>';
    }
  }

  // "Creo que la avería es otra" (antes de aceptar) y "La avería es otra" (en la visita)
  function abrirCambio(id, momento) {
    var t = trabajo(id);
    if (!t) return;
    var opciones = E.tarifa.filter(function (x) { return x.aparato === t.aparato && x.diagnostico !== t.diagnostico; });
    var sel = null, leerArchivo = null;
    var s = P.abrirHoja(P.cabeceraHoja(momento === 'antes' ? 'Creo que la avería es otra' : 'La avería es otra', P.aparato(t.aparato).n + ' · ahora: ' + (t.diagnostico || '')) +
      '<p class="small">Elige la avería que crees que es. <b>El precio lo pone Plan Repara</b> y se lo envía al cliente; tú no tienes que negociar nada.</p>' +
      '<div class="opts" role="radiogroup" aria-label="Avería">' + opciones.map(function (x) {
        return '<button type="button" class="opt" role="radio" aria-checked="false" data-op="' + x.id + '"><b>' + esc(x.nombre) + '</b><small>Precio al cliente ' + eur(x.precio) + ' · tú cobrarías ' + eur(P.cobroTecnico(Number(x.precio), E.aj)) + ' + IVA</small></button>';
      }).join('') + '<button type="button" class="opt" role="radio" aria-checked="false" data-op="otra"><b>Otra avería que no está en la lista</b><small>Explícala abajo y Plan Repara pone el precio.</small></button></div>' +
      '<div class="field"><label for="c-nota">' + (momento === 'antes' ? '¿Por qué lo crees? (lo que ves u oyes en el vídeo)' : '¿Qué has encontrado?') + '</label><textarea id="c-nota" maxlength="500"></textarea></div>' +
      (momento === 'visita' ? '<div class="field"><span class="lab">Foto o vídeo de la avería (obligatorio)</span><div id="c-file"></div></div>' : '') +
      '<div class="lock">' + ic('alert') + '<span>' + (momento === 'antes' ? 'Si tienes razón, el cliente recibe el precio nuevo y el trabajo queda reservado para ti 30 minutos.' : 'Si el cliente no acepta el precio nuevo, cobras ' + eur(E.aj.visita_no_aceptada) + ' por la visita.') + '</span></div>' +
      '<button type="button" class="btn btn-green btn-block" id="c-enviar" disabled>' + ic('share') + 'Enviar a Plan Repara</button>', 'La avería es otra');
    if (momento === 'visita') leerArchivo = P.campoArchivo(s.querySelector('#c-file'), {texto: 'Hacer foto o vídeo', capture: true, alCambiar: validar});
    var nota = s.querySelector('#c-nota'), enviar = s.querySelector('#c-enviar');
    function validar() {
      var okSel = sel !== null && (sel !== 'otra' || nota.value.trim().length >= 5);
      var okArchivo = momento !== 'visita' || (leerArchivo && leerArchivo());
      enviar.disabled = !(okSel && okArchivo);
    }
    s.querySelector('.opts').addEventListener('click', function (e) {
      var o = e.target.closest('[data-op]');
      if (!o) return;
      s.querySelectorAll('[data-op]').forEach(function (x) { x.setAttribute('aria-checked', String(x === o)); });
      sel = o.getAttribute('data-op');
      validar();
    });
    nota.addEventListener('input', validar);
    enviar.addEventListener('click', function () {
      P.conBoton(enviar, async function () {
        var prueba = null;
        if (momento === 'visita') prueba = await P.subir('pruebas', E.user.id, leerArchivo(), 'cambio-' + id);
        var r = await sb.rpc('proponer_cambio', {p_trabajo: id, p_tarifa: sel === 'otra' ? null : Number(sel), p_nota: nota.value.trim() || null, p_prueba: prueba});
        if (r.error) throw r.error;
      }).then(function () { P.cerrarHoja(); P.aviso('Enviado. Plan Repara lo revisa y te avisamos aquí.'); cargar(); }).catch(function () {});
    });
  }

  function abrirTerminar(id) {
    var t = trabajo(id);
    if (!t) return;
    var lleva = P.llevaPieza(t.pieza_txt);
    var s = P.abrirHoja(P.cabeceraHoja('Terminar el trabajo', P.aparato(t.aparato).n + ' · ' + ((E.privado[id] || {}).nombre || '')) +
      '<p>Haz una foto o un vídeo corto del aparato <b>funcionando</b>. Le pediremos al cliente que confirme que todo va bien y te pagamos en 48 h.</p>' +
      '<div id="t-file"></div>' +
      (lleva ? '<div class="blk"><h4>La pieza que has cambiado</h4><p class="small">Haz una foto donde se vean <b>la pieza nueva ya puesta y la vieja</b>, y apunta la marca y la referencia de la nueva. Es la prueba del cambio y queda en la garantía del cliente.</p></div>' +
        '<div id="t-pfile"></div><div class="field"><label for="t-ref">Marca y referencia de la pieza nueva</label><input id="t-ref" maxlength="160" placeholder="Ej.: Bosch 00144978"></div>' +
        '<div class="blk"><h4>El tique de la pieza</h4><p class="small">Foto del tique o la factura, y lo que te costó.' + (t.permiso_estado === 'aprobado' ? ' Te pagamos la diferencia aprobada hasta lo que diga el tique.' : '') + '</p></div>' +
        '<div id="t-tfile"></div><div class="field"><label for="t-tique">¿Cuánto te costó? (€, lo que pone el tique)</label><input id="t-tique" type="number" inputmode="decimal" min="0" step="0.01"></div>' : '') +
      '<div class="money"><div><small>Paga el cliente</small><b>' + eur(t.precio) + '</b></div><div class="you"><small>Tú cobras (+ IVA)</small><b>' + eur(P.cobroTecnico(Number(t.precio), E.aj)) + '</b></div></div>' +
      '<button type="button" class="btn btn-green btn-block" id="t-ok" disabled>' + ic('check') + 'Trabajo terminado</button>', 'Terminar el trabajo');
    var btn = s.querySelector('#t-ok'), ref = s.querySelector('#t-ref'), tique = s.querySelector('#t-tique'), leer, leerPz, leerTq;
    function revisar() { btn.disabled = !(leer && leer()) || (lleva && (!(leerPz && leerPz()) || ref.value.trim().length < 3 || !(leerTq && leerTq()) || !(Number(tique.value) > 0))); }
    leer = P.campoArchivo(s.querySelector('#t-file'), {texto: 'Hacer la foto final', capture: true, alCambiar: revisar});
    if (lleva) {
      leerPz = P.campoArchivo(s.querySelector('#t-pfile'), {texto: 'Foto de la pieza nueva y la vieja', capture: true, alCambiar: revisar});
      leerTq = P.campoArchivo(s.querySelector('#t-tfile'), {texto: 'Foto del tique o la factura', accept: 'image/*', alCambiar: revisar});
      ref.addEventListener('input', revisar); tique.addEventListener('input', revisar);
    }
    btn.addEventListener('click', function () {
      P.conBoton(btn, async function () {
        var ruta = await P.subir('pruebas', E.user.id, leer(), 'final-' + id);
        var args = {p_trabajo: id, p_foto: ruta};
        if (lleva) {
          args.p_foto_pieza = await P.subir('pruebas', E.user.id, leerPz(), 'pieza-' + id); args.p_pieza_puesta = ref.value.trim();
          args.p_foto_tique = await P.subir('pruebas', E.user.id, leerTq(), 'tique-' + id); args.p_tique = Number(tique.value);
        }
        var r = await sb.rpc('terminar_trabajo', args);
        if (r.error) throw r.error;
      }).then(function () { P.cerrarHoja(); P.aviso('¡Hecho! Te pagamos en cuanto el cliente confirme.'); cargar(); }).catch(function () {});
    });
  }

  function borrarCuenta() {
    var s = P.abrirHoja(P.cabeceraHoja('Borrar mi cuenta', 'No se puede deshacer') +
      '<p>Se borrarán tu cuenta y tus datos de perfil. Los cobros y trabajos ya hechos se guardan sin tu nombre, porque la ley nos obliga a conservar las facturas.</p>' +
      (misTrabajos().some(function (t) { return t.estado === 'asignado'; }) ? '<div class="pending">' + ic('alert') + '<div><b>Tienes trabajos por hacer</b><small>Avísanos antes por WhatsApp para pasárselos a otro técnico.</small></div></div>' : '') +
      '<div class="field"><label for="d-conf">Para confirmarlo, escribe BORRAR</label><input id="d-conf" autocomplete="off"></div>' +
      '<button type="button" class="btn btn-red btn-block" id="d-ok" disabled>' + ic('trash') + 'Borrar mi cuenta para siempre</button>', 'Borrar mi cuenta');
    var inp = s.querySelector('#d-conf'), ok = s.querySelector('#d-ok');
    inp.addEventListener('input', function () { ok.disabled = inp.value.trim().toUpperCase() !== 'BORRAR'; });
    ok.addEventListener('click', function () {
      P.conBoton(ok, async function () {
        var r = await sb.rpc('borrar_mi_cuenta');
        if (r.error) throw r.error;
      }).then(function () { P.cerrarHoja(); P.aviso('Tu cuenta se ha borrado.'); sb.auth.signOut(); }).catch(function () {});
    });
  }

  // ---------- Instalar en el móvil ----------
  var promptInstalar = null;
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); promptInstalar = e; });
  function instalar() {
    var ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
    var s = P.abrirHoja(P.cabeceraHoja('Instalar la app en el móvil', 'Así la abres con un toque, como cualquier app') +
      '<div class="seg" role="tablist"><button type="button" role="tab" data-so="ios" aria-selected="' + ios + '">iPhone</button><button type="button" role="tab" data-so="and" aria-selected="' + !ios + '">Android</button></div>' +
      '<div id="i-pasos"></div>', 'Instalar la app');
    function pasos(so) {
      var c = s.querySelector('#i-pasos');
      if (so === 'ios') {
        c.innerHTML = '<div style="display:grid;gap:14px"><div class="istep"><span class="n">1</span><span><span class="t">Abre esta página en <b>Safari</b></span><small>Con Chrome no se puede en iPhone.</small></span></div>' +
          '<div class="istep"><span class="n">2</span><span><span class="t">Pulsa el botón <b>Compartir</b></span><small>El cuadrado con una flecha hacia arriba, abajo en el centro.</small></span></div>' +
          '<div class="istep"><span class="n">3</span><span><span class="t">Elige <b>Añadir a pantalla de inicio</b></span><small>Si no lo ves, desliza la lista hacia abajo.</small></span></div>' +
          '<div class="istep"><span class="n">4</span><span><span class="t">Pulsa <b>Añadir</b></span><small>Ya tienes el icono de Plan Repara en tu pantalla.</small></span></div></div>';
      } else {
        c.innerHTML = (promptInstalar ? '<button type="button" class="btn btn-green btn-block" id="i-ya">' + ic('plus') + 'Instalar ahora</button>' : '') +
          '<div style="display:grid;gap:14px;margin-top:12px"><div class="istep"><span class="n">1</span><span><span class="t">Abre esta página en <b>Chrome</b></span></span></div>' +
          '<div class="istep"><span class="n">2</span><span><span class="t">Pulsa el menú <b>⋮</b></span><small>Arriba a la derecha.</small></span></div>' +
          '<div class="istep"><span class="n">3</span><span><span class="t">Elige <b>Instalar aplicación</b> o <b>Añadir a pantalla de inicio</b></span></span></div></div>';
        var ya = c.querySelector('#i-ya');
        if (ya) ya.addEventListener('click', function () { promptInstalar.prompt(); promptInstalar.userChoice.then(function () { promptInstalar = null; P.cerrarHoja(); }); });
      }
      s.querySelectorAll('[data-so]').forEach(function (b) { b.setAttribute('aria-selected', String(b.getAttribute('data-so') === so)); });
    }
    s.querySelector('.seg').addEventListener('click', function (e) { var b = e.target.closest('[data-so]'); if (b) pasos(b.getAttribute('data-so')); });
    pasos(ios ? 'ios' : 'and');
  }

  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () {}); });
  }
})();
