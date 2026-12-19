/* Plan Repara · Panel de administración (solo admin, con código del móvil) */
(function () {
  'use strict';
  var P = window.PR, sb = P.sb, esc = P.esc, ic = P.ic, eur = P.eur;
  var raiz = document.getElementById('raiz');
  var FICHA = location.origin + '/ficha/#';

  var E = {user: null, perfil: null, aj: null, sec: 'resumen', filtro: 'activos',
    tecnicos: [], trabajos: [], privado: {}, cambios: [], pagos: [], tarifa: [], entradas: [], waOk: true, filtroWa: 'pendientes', revisiones: [], piezas: [], proveedores: [], pzOk: true, filtroPz: 'lavadora',
    cargado: false, entrando: false};

  var ESTADOS = {
    borrador: ['Esperando al cliente', 'amber'], publicado: ['Buscando técnico', ''], asignado: ['Con técnico', 'navy'],
    terminado: ['Terminado', ''], cobrado: ['Cobrado', 'grey'], cancelado: ['Cancelado', 'grey']
  };

  // ---------- Sesión y acceso ----------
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
    var alta = new URLSearchParams(location.search).has('alta');
    P.acceso(raiz, {
      tag: 'Panel', titulo: 'Panel de Plan Repara', texto: 'Acceso solo para el equipo de Plan Repara.',
      registro: alta, textoRegistro: 'Crear mi cuenta', telefono: false, modo: modo,
      pie: 'Acceso protegido con contraseña y código en el móvil.',
      alGuardarClave: function () { sb.auth.getUser().then(function (u) { if (u.data.user) entrar(u.data.user); }); }
    });
  }

  function pantalla(icono, titulo, texto, extra) {
    return '<div class="auth-wrap"><div class="auth"><div class="auth-head"><span class="brand"><svg aria-hidden="true"><use href="#logo"/></svg><span>Plan <span class="r">Repara</span></span></span><span class="tag">Panel</span></div>' +
      '<div class="auth-card"><span class="ic">' + ic(icono) + '</span><h2>' + titulo + '</h2>' + (texto ? '<p>' + texto + '</p>' : '') + (extra || '') + '</div></div></div>';
  }
  raiz.addEventListener('click', function (e) { if (e.target.closest('[data-salir]')) { document.documentElement.style.overflow = ''; sb.auth.signOut(); } });

  async function entrar(user) {
    if (E.entrando) return;
    E.entrando = true; E.user = user;
    raiz.innerHTML = '<div class="loading"><span class="spin" aria-label="Cargando"></span></div>';
    try {
      var r = await sb.from('perfiles').select('*').eq('id', user.id).maybeSingle();
      if (r.error) throw r.error;
      E.perfil = r.data;
      if (!E.perfil || E.perfil.rol !== 'admin') {
        raiz.innerHTML = pantalla('lock', 'Esta cuenta no tiene acceso al panel',
          'Has entrado como <b>' + esc(user.email) + '</b>. Si eres del equipo de Plan Repara, pide que te den acceso.',
          '<button type="button" class="btn btn-ghost btn-block" data-salir>' + ic('logout') + 'Cerrar sesión</button>');
        return;
      }
      await segundoPaso();
    } catch (err) {
      raiz.innerHTML = pantalla('alert', 'No hemos podido entrar', esc(P.traducir(err)), '<button type="button" class="btn btn-ghost btn-block" data-salir>Cerrar sesión</button>');
    } finally { E.entrando = false; }
  }

  async function segundoPaso() {
    var nivel = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
    if (nivel.error) throw nivel.error;
    if (nivel.data.currentLevel === 'aal2') return montarPanel();
    var fs = await sb.auth.mfa.listFactors();
    if (fs.error) throw fs.error;
    var verificados = (fs.data.totp || []).filter(function (f) { return f.status === 'verified'; });
    if (verificados.length) return pedirCodigo(verificados[0].id);
    // Primera vez: se configura el código en el móvil.
    var sinTerminar = (fs.data.all || []).filter(function (f) { return f.status !== 'verified'; });
    for (var i = 0; i < sinTerminar.length; i++) await sb.auth.mfa.unenroll({factorId: sinTerminar[i].id});
    var alta = await sb.auth.mfa.enroll({factorType: 'totp', friendlyName: 'Plan Repara ' + new Date().toISOString().slice(0, 10)});
    if (alta.error) throw alta.error;
    raiz.innerHTML = pantalla('shield', 'Protege tu panel con el móvil',
      'Además de la contraseña, pediremos un código de 6 cifras que cambia cada 30 segundos. Solo lo tiene tu móvil.',
      '<ol style="margin:0;padding-left:20px;display:grid;gap:8px;font-size:14px"><li>Instala una app de códigos: <b>Google Authenticator</b> o <b>Microsoft Authenticator</b> (en iPhone también vale la app <b>Contraseñas</b>).</li>' +
      '<li>En esa app, pulsa <b>+</b> y escanea este código QR:</li></ol>' +
      '<div class="qr"><img alt="Código QR para la app de códigos" src="' + esc(alta.data.totp.qr_code) + '"></div>' +
      '<details><summary class="small" style="cursor:pointer">¿No puedes escanearlo? Escribe esta clave a mano</summary><p style="font:600 14px/1.5 monospace;word-break:break-all;margin-top:6px">' + esc(alta.data.totp.secret) + '</p></details>' +
      '<form id="f-cod" class="codigo" style="display:grid;gap:12px"><div class="field"><label for="cod">3. Escribe el código de 6 cifras que te muestra la app</label><input id="cod" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" required></div>' +
      '<button class="btn btn-green btn-block" type="submit">' + ic('check') + 'Activar y entrar</button></form>' +
      '<button type="button" class="link" data-salir>Cerrar sesión</button>');
    enlazarCodigo(alta.data.id);
  }

  function pedirCodigo(factorId) {
    raiz.innerHTML = pantalla('shield', 'Código del móvil', 'Abre tu app de códigos y escribe el de <b>Plan Repara</b>.',
      '<form id="f-cod" class="codigo" style="display:grid;gap:12px"><div class="field"><label for="cod" class="sr">Código de 6 cifras</label><input id="cod" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" required autofocus></div>' +
      '<button class="btn btn-green btn-block" type="submit">' + ic('lock') + 'Entrar</button></form>' +
      '<button type="button" class="link" data-salir>Cerrar sesión</button>');
    enlazarCodigo(factorId);
  }

  function enlazarCodigo(factorId) {
    var f = raiz.querySelector('#f-cod'), inp = raiz.querySelector('#cod');
    setTimeout(function () { inp.focus(); }, 50);
    inp.addEventListener('input', function () { inp.value = inp.value.replace(/\D/g, '').slice(0, 6); });
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      P.conBoton(f.querySelector('button'), async function () {
        var r = await sb.auth.mfa.challengeAndVerify({factorId: factorId, code: inp.value});
        if (r.error) throw r.error;
      }).then(montarPanel).catch(function () { inp.select(); });
    });
  }

  // ---------- Panel ----------
  var SECCIONES = [['resumen', 'home', 'Resumen'], ['whatsapp', 'wa', 'WhatsApp'], ['trabajos', 'list', 'Trabajos'], ['tecnicos', 'users', 'Técnicos'],
    ['cambios', 'swap', 'Cambios de avería'], ['pagos', 'euro', 'Pagos'], ['tarifa', 'doc', 'Tarifa'], ['piezas', 'wrench', 'Piezas']];

  function montarPanel() {
    // En el móvil: barra arriba con «Menú» y el menú lateral sale desde la izquierda (en el ordenador se ve fijo)
    raiz.innerHTML = '<div class="pn"><header class="topbar"><button type="button" class="tb-menu" data-menu aria-expanded="false" aria-controls="menu-lateral">' + ic('menu') +
      '<span>Menú</span><span class="tb-n" id="n-total"></span></button><b class="tb-titulo" id="tb-titulo"></b>' +
      '<button type="button" class="tb-acc" data-recargar aria-label="Actualizar">' + ic('refresh') + '</button></header>' +
      '<div class="velo" data-cerrar-menu></div>' +
      '<aside class="side" id="menu-lateral" aria-label="Menú"><div class="side-top"><span class="brand"><svg aria-hidden="true"><use href="#logo"/></svg><span>Plan <span class="r">Repara</span></span></span>' +
      '<button type="button" class="close side-x" data-cerrar-menu aria-label="Cerrar el menú">' + ic('x') + '</button></div>' +
      '<nav class="nav" aria-label="Secciones">' + SECCIONES.map(function (s) {
        return '<button type="button" data-sec="' + s[0] + '">' + ic(s[1]) + '<span>' + s[2] + '</span><span class="n" id="n-' + s[0] + '"></span></button>';
      }).join('') + '</nav><div class="side-foot"><span>' + esc(E.user.email) + '</span><button type="button" data-recargar>' + ic('refresh') + 'Actualizar</button>' +
      '<button type="button" data-salir>' + ic('logout') + 'Cerrar sesión</button></div></aside><main class="main" id="main"></main></div>';
    raiz.querySelector('.nav').addEventListener('click', function (e) {
      var b = e.target.closest('[data-sec]');
      if (b) { E.sec = b.getAttribute('data-sec'); menuMovil(false); pintar(); window.scrollTo(0, 0); }
    });
    raiz.querySelector('[data-menu]').addEventListener('click', function () { menuMovil(true); });
    raiz.querySelectorAll('[data-cerrar-menu]').forEach(function (b) { b.addEventListener('click', function () { menuMovil(false); }); });
    raiz.querySelectorAll('[data-recargar]').forEach(function (b) { b.addEventListener('click', function () { menuMovil(false); cargar(true); }); });
    raiz.querySelector('#main').addEventListener('click', clicMain);
    raiz.querySelector('#main').addEventListener('change', cambioMain);
    raiz.querySelector('#main').addEventListener('input', buscarPieza);
    pintar();
    cargar();
  }

  // Abre o cierra el menú lateral del móvil (en el ordenador no hace nada: el menú siempre está a la vista)
  function menuMovil(abrir) {
    var pn = raiz.querySelector('.pn');
    if (!pn || pn.classList.contains('menu-abierto') === abrir) return;
    pn.classList.toggle('menu-abierto', abrir);
    var boton = raiz.querySelector('[data-menu]');
    boton.setAttribute('aria-expanded', abrir ? 'true' : 'false');
    document.documentElement.style.overflow = abrir ? 'hidden' : '';
    if (abrir) setTimeout(function () { (raiz.querySelector('.nav [aria-current="page"]') || raiz.querySelector('.side-x')).focus(); }, 60);
    else boton.focus();
  }
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') menuMovil(false); });
  var anchoMovil = window.matchMedia('(max-width:860px)');
  function alCambiarAncho() { if (!anchoMovil.matches) menuMovil(false); }
  if (anchoMovil.addEventListener) anchoMovil.addEventListener('change', alCambiarAncho); else anchoMovil.addListener(alCambiarAncho);

  var cargando = null;
  function cargar(manual) {
    if (cargando) return cargando;
    cargando = (async function () {
      try {
        var r = await Promise.all([
          sb.rpc('admin_lista_tecnicos'),
          sb.from('trabajos').select('*').order('creado', {ascending: false}).limit(500),
          sb.from('trabajos_privado').select('*'),
          sb.from('cambios').select('*').order('id', {ascending: false}).limit(300),
          sb.from('pagos').select('*').order('creado', {ascending: false}).limit(1000),
          sb.from('tarifa').select('*').order('aparato').order('precio'),
          sb.from('ajustes').select('*').maybeSingle(),
          sb.from('entradas_whatsapp').select('*').order('ultimo_mensaje', {ascending: false}).limit(300),
          sb.from('revisiones_ia').select('id, creado, origen, coste_usd, acierto, error, entrada_id').gte('creado', inicioDeMes()).order('id', {ascending: false}),
          sb.from('piezas').select('*').order('nombre'),
          sb.from('proveedores').select('*').order('nombre'),
          sb.from('cobros').select('*').order('id', {ascending: false}).limit(500),
          sb.from('piezas_precios').select('*').order('fecha', {ascending: false}).order('id', {ascending: false}).limit(3000),
          sb.rpc('whatsapp_conexion_estado')
        ]);
        // Si tu número de WhatsApp está conectado (cambio 014; opcional)
        E.waConexion = r[13].error ? null : r[13].data;
        r.slice(0, 7).forEach(function (x) { if (x.error) throw x.error; });
        // La bandeja de WhatsApp es opcional: si aún no está instalada, el resto del panel funciona igual
        E.waOk = !r[7].error; E.entradas = r[7].error ? [] : r[7].data;
        E.revisiones = r[8].error ? [] : r[8].data;
        // El catálogo de piezas también es opcional (cambio 007)
        E.pzOk = !r[9].error; E.piezas = r[9].error ? [] : r[9].data; E.proveedores = r[10].error ? [] : r[10].data;
        E.cobrosOk = !r[11].error; E.cobros = r[11].error ? [] : r[11].data;
        // El historial de precios también es opcional (cambio 013)
        E.ppOk = !r[12].error; E.precios = r[12].error ? [] : r[12].data;
        E.tecnicos = r[0].data; E.trabajos = r[1].data; E.cambios = r[3].data; E.pagos = r[4].data; E.tarifa = r[5].data;
        E.privado = {}; r[2].data.forEach(function (x) { E.privado[x.trabajo_id] = x; });
        E.aj = r[6].data; ['iva', 'servicio', 'comision', 'visita_no_aceptada'].forEach(function (k) { E.aj[k] = Number(E.aj[k]); });
        E.cargado = true;
        pintar();
        if (manual) P.aviso('Actualizado.');
      } catch (err) {
        if (/segundo paso|Solo Plan Repara/i.test(err.message || '')) { segundoPaso(); return; }
        P.aviso(P.traducir(err), true);
      } finally { cargando = null; }
    })();
    return cargando;
  }
  document.addEventListener('visibilitychange', function () { if (!document.hidden && E.cargado) cargar(); });
  setInterval(function () { if (!document.hidden && E.cargado && !document.querySelector('.sheet.on')) cargar(); }, 90000);

  function tec(id) { return E.tecnicos.find(function (t) { return t.id === id; }); }
  function trabajo(id) { return E.trabajos.find(function (t) { return t.id === id; }); }
  function tarifa(id) { return E.tarifa.find(function (t) { return t.id === id; }); }
  function entrada(id) { return E.entradas.find(function (x) { return x.id === id; }); }
  function waPendiente(x) { return x.estado === 'nueva' || x.estado === 'propuesta'; }
  function cuenta() {
    return {
      whatsapp: E.entradas.filter(function (x) { return x.sin_leer && waPendiente(x); }).length,
      tecnicos: E.tecnicos.filter(function (t) { return t.estado === 'pendiente'; }).length,
      cambios: E.cambios.filter(function (c) { return c.estado === 'pendiente'; }).length,
      pagos: E.pagos.filter(function (p) { return p.estado === 'pendiente'; }).length
    };
  }

  function pintar() {
    var m = raiz.querySelector('#main');
    if (!m) return;
    raiz.querySelectorAll('[data-sec]').forEach(function (b) { b.setAttribute('aria-current', b.getAttribute('data-sec') === E.sec ? 'page' : 'false'); });
    var sec = SECCIONES.find(function (s) { return s[0] === E.sec; });
    raiz.querySelector('#tb-titulo').textContent = sec ? sec[2] : '';
    if (!E.cargado) { m.innerHTML = '<div class="empty">Cargando…</div>'; return; }
    var n = cuenta();
    ['whatsapp', 'tecnicos', 'cambios', 'pagos'].forEach(function (k) { raiz.querySelector('#n-' + k).textContent = n[k] || ''; });
    var total = n.whatsapp + n.tecnicos + n.cambios + n.pagos;
    raiz.querySelector('#n-total').textContent = total ? (total > 99 ? '99+' : total) : '';
    raiz.querySelector('[data-menu]').setAttribute('aria-label', 'Abrir el menú' + (total ? ' (' + total + ' pendientes)' : ''));
    m.innerHTML = {resumen: vResumen, whatsapp: vWhatsapp, trabajos: vTrabajos, tecnicos: vTecnicos, cambios: vCambios, pagos: vPagos, tarifa: vTarifa, piezas: vPiezas}[E.sec]();
  }

  function tagEstado(e) { var x = ESTADOS[e] || [e, 'grey']; return '<span class="tagp ' + x[1] + '">' + x[0] + '</span>'; }

  // ---------- Resumen ----------
  function vResumen() {
    var n = cuenta(), T = E.trabajos;
    var esperando = T.filter(function (t) { return t.estado === 'borrador'; }).length;
    var buscando = T.filter(function (t) { return t.estado === 'publicado'; }).length;
    var curso = T.filter(function (t) { return t.estado === 'asignado'; }).length;
    var senales = T.filter(senalPendiente).length;
    var permisos = T.filter(function (t) { return t.permiso_estado === 'pendiente'; }).length;
    var porCobrar = T.filter(restoPendiente).reduce(function (s, t) { return s + porPagarCliente(t); }, 0);
    var repetidos = E.cobros.filter(function (c) { return c.estado === 'repetido'; }).length;
    var sinConf = T.filter(function (t) { return t.estado === 'terminado' && !t.cliente_confirma; }).length;
    var debes = E.pagos.filter(function (p) { return p.estado === 'pendiente'; }).reduce(function (s, p) { return s + Number(p.importe); }, 0);
    var mes = new Date(); mes.setDate(1); mes.setHours(0, 0, 0, 0);
    var hechosMes = T.filter(function (t) { return t.terminado && new Date(t.terminado) >= mes; });
    var facturado = hechosMes.reduce(function (s, t) { return s + Number(t.precio || 0); }, 0);
    function k(sec, num, txt, alerta) { return '<button type="button" class="kpi' + (alerta && num ? ' alerta' : '') + '" data-ir="' + sec + '"><b>' + num + '</b><span>' + txt + '</span></button>'; }
    return '<div class="head"><div><h1>Hola, ' + esc((E.perfil.nombre || '').split(' ')[0] || 'admin') + '</h1><p>Esto es lo que necesita tu atención hoy.</p></div>' +
      '<button type="button" class="btn btn-green" data-nuevo>' + ic('plus') + 'Nuevo trabajo</button></div>' +
      '<div class="kpis">' + k('whatsapp', E.entradas.filter(waPendiente).length, 'Clientes de WhatsApp por atender', true) + k('tecnicos', n.tecnicos, 'Técnicos por aprobar', true) + k('cambios', n.cambios, 'Cambios de avería por revisar', true) +
      k('trabajos', esperando, 'Presupuestos esperando al cliente') + k('trabajos', buscando, 'Trabajos buscando técnico', true) + (senales ? k('trabajos', senales, 'Señales por cobrar', true) : '') +
      (permisos ? k('trabajos', permisos, 'Piezas más caras por aprobar', true) : '') + (repetidos ? k('trabajos', repetidos, 'Pagos repetidos: devuélvelos en Stripe', true) : '') +
      k('trabajos', curso, 'Reparaciones en curso') + k('trabajos', sinConf, 'Terminados sin confirmar') +
      '<button type="button" class="kpi" data-ir="pagos"><b>' + eur(debes) + '</b><span>Por pagar a técnicos (+ IVA)</span></button>' +
      '<button type="button" class="kpi" data-ir="trabajos"><b>' + eur(porCobrar) + '</b><span>Por cobrar a clientes (reparados)</span></button>' +
      '<div class="kpi"><b>' + eur(facturado) + '</b><span>Reparaciones terminadas este mes (' + hechosMes.length + ')</span></div></div>' +
      '<div class="card"><h3 style="font-size:16px">Cómo funciona</h3><ol style="margin:0;padding-left:20px;display:grid;gap:6px;font-size:14px">' +
      '<li>Un cliente te escribe por WhatsApp: el asistente le pregunta aparato, avería, modelo, vídeo y barrio, y te deja en <b>WhatsApp</b> la propuesta de diagnóstico. Ábrelo, revisa y pulsa <b>Crear trabajo</b> (o usa <b>Nuevo trabajo</b> si te llega por otro lado).</li>' +
      '<li>Envíale el enlace de su ficha por WhatsApp (botón verde). Cuando <b>acepta el precio</b>, el trabajo sale solo a los técnicos de su zona.</li>' +
      '<li>Si hay que encargar la pieza, el cliente ve cuánto suele tardar antes de aceptar. Si es cara, pídele la <b>señal</b> y márcala como pagada: hasta entonces el técnico no la encarga. Cuando el técnico dice qué día la tiene, avisa al cliente desde el trabajo.</li>' +
      '<li>Si un técnico dice que la avería es otra, te llega a <b>Cambios de avería</b>: pones el precio y se lo mandas al cliente.</li>' +
      '<li>El cliente paga a Plan Repara desde su ficha: <b>Bizum o tarjeta</b> (se marca solo) o <b>transferencia</b> a tu cuenta (la marcas tú al verla en el banco). Nunca en mano al técnico.</li>' +
      '<li>Si una pieza le cuesta más al técnico, te pide permiso <b>antes de comprarla</b>, con la captura del precio. Tú apruebas o no. El cliente siempre paga lo mismo.</li>' +
      '<li>Cuando el técnico termina y el cliente confirma, el pago aparece en <b>Pagos</b>.</li></ol></div>' + avisosPrecios() + avisosPiezas();
  }

  // ---------- WhatsApp: clientes que escriben ----------
  var SEGURIDAD = {alta: ['La IA lo ve claro', ''], media: ['Revísalo', 'amber'], baja: ['Dudoso: mira el vídeo', 'red']};
  // Propuestas del asistente (sin IA): salen de lo que ha elegido el cliente en las listas
  var SEGURIDAD_REGLAS = {alta: ['Precio de la tabla', ''], media: ['Revisa el vídeo', 'amber'], baja: ['Mira el vídeo y pon el precio', 'red']};
  var PASOS_BOT = {aparato: 'qué aparato es', sintoma: 'qué le pasa', sintoma_txt: 'que cuente qué le pasa', marca: 'la marca del móvil',
    modelo: 'el modelo del móvil', variante: 'el modelo del móvil', modelo_txt: 'el modelo del móvil', video: 'el vídeo', barrio: 'el barrio',
    ia_pregunta: 'lo que le ha preguntado ChatGPT', ia_revisando: 'mientras ChatGPT revisa el vídeo'};
  function iaPreguntando(x) { return !x.humano && (x.bot_paso === 'ia_pregunta' || x.bot_paso === 'ia_revisando'); }
  // Lo que se sabe mientras el asistente pregunta: «Lavavajillas · Queda agua en el fondo»
  function resumenBot(x) {
    var bd = x.bot_datos || {}, t = [];
    if (bd.aparato) t.push(bd.aparato === 'otro' ? 'Otro aparato' : P.aparato(bd.aparato).n);
    if (bd.sintoma_es) t.push(bd.sintoma_es);
    if (bd.modelo_n) t.push(bd.modelo_n);
    return t.length ? '<span class="small">' + esc(t.join(' · ')) + '</span>' : '<span class="small">—</span>';
  }
  function inicioDeMes() { var d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1).toISOString(); }
  function dolares(n) { return Number(n || 0).toLocaleString('es-ES', {minimumFractionDigits: 2, maximumFractionDigits: 2}) + ' $'; }
  // Cuánto ha costado ChatGPT este mes y cuántas veces ha acertado
  function resumenIA() {
    var rv = E.revisiones;
    if (!rv.length) return '';
    var ok = rv.filter(function (x) { return !x.error; }), medidas = ok.filter(function (x) { return x.acierto !== null; });
    var coste = rv.reduce(function (a, x) { return a + Number(x.coste_usd || 0); }, 0);
    return '<p class="small" style="margin:0 0 12px"><b>ChatGPT este mes:</b> ' + ok.length + (ok.length === 1 ? ' vídeo revisado' : ' vídeos revisados') +
      ' · ' + dolares(coste) + ' aprox.' + (medidas.length ? ' · acertó ' + medidas.filter(function (x) { return x.acierto; }).length + ' de ' + medidas.length : '') +
      (rv.length > ok.length ? ' · ' + (rv.length - ok.length) + (rv.length - ok.length === 1 ? ' no se pudo revisar' : ' no se pudieron revisar') : '') + '</p>';
  }
  function botActivo(x) { return !x.humano && x.bot_paso && PASOS_BOT[x.bot_paso]; }
  function sinAcentos(t) { return String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
  // La zona a partir del barrio o la dirección que ha escrito
  var BARRIOS = [['Ciutat Vella', ['ciutat vella', 'raval', 'gotic', 'born', 'barceloneta', 'sant pere']], ['Eixample', ['eixample', 'sagrada familia', 'dreta', 'esquerra', 'sant antoni', 'fort pienc']],
    ['Sants-Montjuïc', ['sants', 'montjuic', 'poble sec', 'hostafrancs', 'marina', 'bordeta']], ['Les Corts', ['corts', 'pedralbes']],
    ['Sarrià-Sant Gervasi', ['sarria', 'sant gervasi', 'putxet', 'bonanova', 'tres torres', 'vallvidrera', 'galvany']], ['Gràcia', ['gracia', 'vallcarca', 'coll', 'salut', 'camp d en grassot']],
    ['Horta-Guinardó', ['horta', 'guinardo', 'carmel', 'vall d hebron', 'baix guinardo']], ['Nou Barris', ['nou barris', 'trinitat vella', 'prosperitat', 'verdun', 'roquetes', 'turo de la peira', 'porta']],
    ['Sant Andreu', ['sant andreu', 'sagrera', 'navas', 'congres', 'bon pastor', 'trinitat nova']], ['Sant Martí', ['sant marti', 'poblenou', 'clot', 'diagonal mar', 'besos', 'maresme', 'vila olimpica', 'provencals']],
    ["L'Hospitalet", ['hospitalet', 'bellvitge', 'florida', 'collblanc', 'torrassa', 'santa eulalia']], ['Badalona', ['badalona']]];
  function zonaDe(txt) {
    var t = ' ' + sinAcentos(txt).replace(/[^a-z0-9]+/g, ' ') + ' ';
    for (var i = 0; i < BARRIOS.length; i++) {
      if (P.ZONAS.indexOf(BARRIOS[i][0]) < 0) continue;
      if (BARRIOS[i][1].some(function (b) { return t.indexOf(' ' + b + ' ') >= 0; })) return BARRIOS[i][0];
    }
    return '';
  }
  function telBonito(t) { var d = String(t || ''); return d.length === 11 && d.indexOf('34') === 0 ? '+34 ' + d.slice(2, 5) + ' ' + d.slice(5, 8) + ' ' + d.slice(8) : '+' + d; }
  function tagEntrada(x) {
    if (x.estado === 'convertida') return '<span class="tagp grey">Trabajo #' + x.trabajo_id + '</span>';
    if (x.estado === 'descartada') return '<span class="tagp grey">Descartada</span>';
    if (iaPreguntando(x)) return '<span class="tagp grey">' + (x.bot_paso === 'ia_pregunta' ? 'ChatGPT le pregunta' : 'ChatGPT lo revisa') + '</span>';
    if (x.propuesta) return '<span class="tagp">Propuesta lista</span>';
    if (botActivo(x)) return '<span class="tagp grey">El asistente pregunta</span>';
    if (x.humano) return '<span class="tagp amber">Atiendes tú</span>';
    return '<span class="tagp amber">Nueva</span>';
  }
  function vWhatsapp() {
    var f = E.filtroWa;
    var lista = E.entradas.filter(function (x) {
      if (f === 'pendientes') return waPendiente(x);
      if (f === 'todas') return true;
      return x.estado === f;
    });
    var chips = [['pendientes', 'Por atender'], ['convertida', 'Con trabajo'], ['descartada', 'Descartadas'], ['todas', 'Todas']];
    var cx = E.waConexion;
    var conexion = !cx ? '' : cx.conectado
      ? '<p class="small"><b style="color:var(--green-ink)">✓</b> Conectado a tu WhatsApp ' + esc(cx.telefono || '') + (cx.coexistencia ? ' · sigues usándolo en el móvil' : ' · contestas desde aquí') + ' · <a href="whatsapp.html">Ver</a></p>'
      : '<div class="card" style="border:1.5px solid #F3C77B;background:#FFFBF2"><b>' + (cx.estado === 'desconectado' ? 'Tu WhatsApp se ha desconectado' : 'Tu número de WhatsApp aún no está conectado') + '</b>' +
        '<span class="small">Mientras no lo conectes, el asistente no puede contestar a los clientes.</span><a class="btn btn-green btn-sm" style="justify-self:start" href="whatsapp.html">' + ic('wa') + 'Conectar WhatsApp</a></div>';
    var h = '<div class="head"><div><h1>WhatsApp</h1><p>Los clientes que te escriben, con sus vídeos y la propuesta de diagnóstico</p></div></div>' + conexion +
      '<div class="filtros">' + chips.map(function (c) { return '<button type="button" class="chip" data-filtro-wa="' + c[0] + '" aria-pressed="' + (f === c[0]) + '">' + c[1] + '</button>'; }).join('') + '</div>' + resumenIA();
    if (!E.waOk) return h + '<div class="empty">' + ic('wa') + '<b>La bandeja de WhatsApp aún no está instalada</b><span>Falta aplicar el cambio 004 en la base de datos.</span></div>';
    if (!lista.length) return h + '<div class="empty">' + ic('wa') + '<b>' + (f === 'pendientes' ? 'No hay nadie esperando' : 'No hay conversaciones aquí') + '</b><span>Cuando un cliente escriba al WhatsApp de Plan Repara, aparecerá aquí con su vídeo.</span></div>';
    return h + '<table class="tbl"><thead><tr><th>Cliente</th><th>Estado</th><th class="opt-col">Propuesta</th><th class="num">Último mensaje</th></tr></thead><tbody>' +
      lista.map(function (x) {
        var pr = x.propuesta || {}, ap = pr.aparato ? P.aparato(pr.aparato).n : '';
        return '<tr data-entrada="' + x.id + '"><td><b>' + (x.sin_leer && waPendiente(x) ? '<span class="punto" aria-label="Sin leer"></span>' : '') + esc(x.nombre || telBonito(x.telefono)) + '</b><small>' + esc(telBonito(x.telefono)) + '</small></td>' +
          '<td>' + tagEntrada(x) + '</td><td class="opt-col">' + (x.propuesta ? esc(ap + (pr.diagnostico ? ' · ' + pr.diagnostico : '')).slice(0, 90) : resumenBot(x)) + '</td>' +
          '<td class="num">' + P.fecha(x.ultimo_mensaje, true) + '</td></tr>';
      }).join('') + '</tbody></table>';
  }

  var MSG = {entrada: null, mensajes: []};
  async function verEntrada(id) {
    var x = entrada(id);
    if (!x) return;
    var pr = x.propuesta, tr = pr && pr.tarifa_id ? tarifa(Number(pr.tarifa_id)) : null;
    var reglas = pr && pr.origen === 'reglas', conIA = pr && pr.origen === 'ia', SEG = reglas ? SEGURIDAD_REGLAS : SEGURIDAD;
    var ultimaRev = E.revisiones.filter(function (v) { return v.entrada_id === x.id; })[0];
    var bd = x.bot_datos || {}, filasBot = [];
    if (bd.aparato) filasBot.push(['Aparato', bd.aparato === 'otro' ? 'Otro aparato' : P.aparato(bd.aparato).n]);
    if (bd.sintoma_es || pr && pr.sintoma) filasBot.push(['Qué le pasa', bd.sintoma_es || pr.sintoma]);
    if (bd.descripcion) filasBot.push(['Lo que cuenta', bd.descripcion]);
    if (bd.modelo_n || bd.modelo_txt) filasBot.push(['Modelo', bd.modelo_n || bd.modelo_txt]);
    if (bd.edad != null) filasBot.push(['Años', bd.edad === 0 ? 'Menos de 1' : String(bd.edad)]);
    if (bd.barrio) filasBot.push(['Barrio', bd.barrio]);
    if (bd.aparato) filasBot.push(['Vídeo', bd.video ? 'Sí' : bd.foto ? 'Solo foto' : 'Todavía no']);
    var pausar = ' <button type="button" class="linkbtn" data-wa-acc="pausar">Pausar y atender yo</button>';
    var estadoBot = x.estado === 'convertida' || x.estado === 'descartada' ? '' :
      iaPreguntando(x) && x.bot_paso === 'ia_pregunta' ? '<p class="small"><b>ChatGPT tenía dudas y le ha preguntado por WhatsApp' + (bd.ia_rondas > 1 ? ' (' + bd.ia_rondas + 'ª pregunta)' : '') + ':</b> «' + esc(bd.ia_pregunta || '') + '»<br>' +
        'Cuando conteste, ChatGPT lo vuelve a mirar y actualiza la propuesta.' + pausar + '</p>' :
      iaPreguntando(x) ? '<p class="small"><b>ChatGPT está revisando el vídeo.</b> Si tiene dudas, le hará una pregunta al cliente; si no, le dirá que le mandas el precio.' + pausar + '</p>' :
      x.humano ? '<p class="small"><b>Asistente pausado:</b> atiendes tú. <button type="button" class="linkbtn" data-wa-acc="reactivar">Reactivar el asistente</button></p>' :
      botActivo(x) ? '<p class="small"><b>El asistente está preguntando ' + PASOS_BOT[x.bot_paso] + '.</b> <button type="button" class="linkbtn" data-wa-acc="pausar">Pausar y atender yo</button></p>' :
      x.bot_paso === 'final' ? '<p class="small">El asistente ya ha hecho todas las preguntas. Le ha dicho que una persona le manda el precio.</p>' : '';
    var acc = [];
    if (x.estado === 'convertida' && x.trabajo_id) acc.push('<button type="button" class="btn btn-green btn-sm" data-ver-trabajo="' + x.trabajo_id + '">Ver el trabajo #' + x.trabajo_id + '</button>');
    else if (x.estado === 'descartada') acc.push('<button type="button" class="btn btn-ghost btn-sm" data-wa-acc="recuperar">Volver a «por atender»</button>');
    else {
      if (pr) acc.push('<button type="button" class="btn btn-green btn-sm" data-wa-acc="usar">' + ic('check') + 'Usar la propuesta y crear el trabajo</button>');
      acc.push('<button type="button" class="btn btn-ghost btn-sm" data-wa-acc="ia" id="w-ia" hidden>' + ic('wrench') + (conIA ? 'Volver a revisar con ChatGPT' : 'Revisar el vídeo con ChatGPT') + '</button>');
      acc.push('<button type="button" class="btn ' + (pr ? 'btn-ghost' : 'btn-green') + ' btn-sm" data-wa-acc="crear">' + ic('plus') + (pr ? 'Crear el trabajo sin la propuesta' : 'Crear el trabajo') + '</button>');
      acc.push('<button type="button" class="btn btn-ghost btn-sm" data-wa-acc="descartar">Descartar</button>');
    }
    var s = P.abrirHoja(P.cabeceraHoja(x.nombre || telBonito(x.telefono), 'WhatsApp · ' + telBonito(x.telefono) + ' · desde el ' + P.fecha(x.creado, true)) +
      '<div>' + tagEntrada(x) + '</div>' +
      (filasBot.length || estadoBot ? '<div class="blk"><h4>Lo que ha contestado</h4>' + (filasBot.length ? '<dl class="kv">' + filasBot.map(function (f) { return '<dt>' + esc(f[0]) + '</dt><dd>' + esc(f[1]) + '</dd>'; }).join('') + '</dl>' : '') + estadoBot + '</div>' : '') +
      (pr ? '<div class="blk"><h4>' + (conIA ? 'Propuesta de ChatGPT' : 'Propuesta de diagnóstico') + (reglas ? ' <span class="small">(según lo que ha elegido)</span>' : '') + '</h4>' +
        '<div class="diag">' + ic('wrench') + '<span><b>' + esc((pr.aparato ? P.aparato(pr.aparato).n : 'Aparato') + (pr.marca_modelo ? ' · ' + pr.marca_modelo : '')) + '</b><br>' + esc(pr.diagnostico || (tr ? tr.diagnostico : '—')) + '</span></div>' +
        '<p class="small">' + [
          pr.seguridad && SEG[pr.seguridad] ? '<span class="tagp ' + SEG[pr.seguridad][1] + '">' + SEG[pr.seguridad][0] + '</span>' : '',
          pr.opciones && pr.opciones.length ? pr.opciones.map(function (o) { return esc(o.opcion) + ': <b>' + eur(o.precio) + '</b>'; }).join(' · ') :
          tr ? 'Tarifa: <b>' + esc(tr.nombre) + '</b> · ' + eur(tr.precio) + (tr.alt_precio ? ' / ' + eur(tr.alt_precio) : '') : (pr.tarifa_id ? 'La avería propuesta ya no está en la tarifa' : 'Sin avería de la tarifa')
        ].filter(Boolean).join(' ') + '</p>' +
        (pr.averia_manual ? '<p class="small"><b>Según el manual de averías:</b> ' + esc(pr.averia_manual) + '</p>' : '') +
        (pr.pieza ? '<p class="small"><b>Pieza que tiene que cambiar el técnico:</b> ' + esc(pr.pieza) + '</p>' : '') +
        (pr.pieza_referencia ? '<p class="small"><b>Para pedir la pieza exacta:</b> ' + esc(pr.pieza_referencia) + '</p>' : '') +
        (P.llevaPieza(pr.pieza) ? '<p class="small"><b>Si hay que encargarla:</b> ' + esc(P.textoPlazo(plazoPieza(pr.aparato || bd.aparato, pr.pieza, pr.averia_manual), true)) + '</p>' : '') +
        (pr.sonido ? '<p class="small"><b>Lo que se oye:</b> ' + esc(pr.sonido) + '</p>' : '') +
        (pr.explicacion ? '<p class="small">' + esc(pr.explicacion) + '</p>' : '') +
        // Si ChatGPT ya se lo ha preguntado, no hace falta que se lo preguntes tú (y arriba ya se ve si espera respuesta)
        (pr.preguntar ? (bd.ia_pregunta && bd.ia_pregunta === String(pr.preguntar).replace(/\s+/g, ' ').trim()
          ? (x.bot_paso === 'ia_pregunta' && !x.humano ? '' : '<p class="small"><b>ChatGPT ya se lo preguntó por WhatsApp:</b> ' + esc(pr.preguntar) + '</p>')
          : '<p class="small"><b>Pregúntale:</b> ' + esc(pr.preguntar) + '</p>') : '') + '</div>'
        : (waPendiente(x) && !botActivo(x) ? '<div class="blk"><p class="small">Todavía no hay propuesta de diagnóstico. Mira el vídeo y crea el trabajo como siempre.</p></div>' : '')) +
      (ultimaRev && ultimaRev.error ? '<div class="blk"><p class="small"><b>ChatGPT no pudo revisar el vídeo:</b> ' + esc(ultimaRev.error) + '</p></div>' : '') +
      '<div class="blk"><h4>Conversación</h4><div class="chat" id="w-chat"><p class="small">Cargando mensajes…</p></div>' +
      (waDirecto() ? '<form class="responder" id="w-resp"><div class="field"><label for="w-texto">Contestarle por WhatsApp</label>' +
        '<textarea id="w-texto" maxlength="4000" required placeholder="Escribe tu mensaje…"></textarea></div>' +
        '<button type="submit" class="btn btn-green btn-sm">' + ic('wa') + 'Enviar</button>' +
        '<p class="small">Sale desde el número de Plan Repara. Cuando contestas tú, el asistente deja de preguntarle.</p></form>'
        : '<a class="btn btn-ghost btn-sm" target="_blank" rel="noopener" href="https://wa.me/' + esc(x.telefono) + '">' + ic('wa') + 'Contestar en WhatsApp</a>') + '</div>' +
      (acc.length ? '<div class="acciones">' + acc.join('') + '</div>' : ''), 'Conversación de WhatsApp');
    s.setAttribute('data-id', id);
    s.addEventListener('click', accionEntrada);
    var fr = s.querySelector('#w-resp');
    if (fr) fr.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var ta = fr.querySelector('#w-texto'), texto = ta.value.trim();
      if (!texto) return;
      P.conBoton(fr.querySelector('button[type=submit]'), function () { return mandarWa({telefono: x.telefono, texto: texto, entrada_id: id}); }).then(function () {
        ta.value = '';
        x.humano = true;
        var chat = s.querySelector('#w-chat');
        if (chat && MSG.entrada === id) {
          if (!chat.querySelector('.msg')) chat.innerHTML = '';
          chat.insertAdjacentHTML('beforeend', '<div class="msg sale"><span>' + esc(texto) + '</span><small>Plan Repara · ahora</small></div>');
        }
        P.aviso('Enviado por WhatsApp.');
      }, function () { /* el aviso ya lo pone conBoton */ });
    });
    MSG = {entrada: id, mensajes: []};
    if (x.sin_leer) sb.from('entradas_whatsapp').update({sin_leer: false}).eq('id', id).then(function (r) { if (!r.error) { x.sin_leer = false; pintar(); } });
    var r = await sb.from('mensajes_whatsapp').select('*').eq('entrada_id', id).order('creado').order('id');
    var chat = s.querySelector('#w-chat');
    if (!chat || MSG.entrada !== id) return;
    if (r.error) { chat.innerHTML = '<p class="small">No se han podido cargar los mensajes.</p>'; return; }
    MSG.mensajes = r.data;
    var bIA = s.querySelector('#w-ia');
    if (bIA && r.data.some(function (m) { return m.sentido === 'entra' && m.media_path && /^video/.test(m.media_tipo || ''); })) bIA.hidden = false;
    var urls = await Promise.all(r.data.map(function (m) { return m.media_path ? P.enlaceTemporal('videos', m.media_path) : null; }));
    if (MSG.entrada !== id) return;
    chat.innerHTML = r.data.length ? r.data.map(function (m, i) {
      var u = urls[i], t = m.media_tipo || '', media = '';
      if (u && /^video/.test(t)) media = '<video src="' + esc(u) + '" controls playsinline preload="metadata"></video>';
      else if (u && /^image/.test(t)) media = '<a href="' + esc(u) + '" target="_blank" rel="noopener"><img src="' + esc(u) + '" alt="Foto que ha mandado el cliente"></a>';
      else if (u && /^audio/.test(t)) media = '<audio src="' + esc(u) + '" controls preload="none"></audio>';
      else if (u) media = '<a href="' + esc(u) + '" target="_blank" rel="noopener">Abrir el archivo</a>';
      else if (['video', 'image', 'audio', 'document'].indexOf(m.tipo) >= 0) media = '<span class="small">(' + ({video: 'vídeo', image: 'foto', audio: 'audio', document: 'archivo'})[m.tipo] + ' que no se ha podido guardar)</span>';
      return '<div class="msg ' + m.sentido + '">' + media + (m.texto ? '<span>' + esc(m.texto) + '</span>' : '') + '<small>' + (m.sentido === 'sale' ? 'Plan Repara · ' : '') + P.fecha(m.creado, true) + '</small></div>';
    }).join('') : '<p class="small">Sin mensajes.</p>';
  }

  // Lo que ha mandado el cliente, listo para el formulario del trabajo
  function datosDeEntrada(x, conPropuesta) {
    var ent = MSG.entrada === x.id ? MSG.mensajes.filter(function (m) { return m.sentido === 'entra'; }) : [];
    var textos = ent.filter(function (m) { return m.texto && m.tipo !== 'location' && m.tipo !== 'interactive'; }).map(function (m) { return m.texto; });
    var bd = x.bot_datos || {}, barrio = bd.barrio && bd.barrio !== 'Ubicación en el mapa' ? bd.barrio : '';
    // El barrio y el modelo ya van en su sitio: no se repiten en «lo que cuenta el cliente»
    textos = textos.filter(function (t) { return t !== bd.barrio && t !== bd.modelo_txt; });
    var ubic = ent.filter(function (m) { return m.tipo === 'location' && m.texto; }).pop();
    var vid = ent.filter(function (m) { return m.media_path && /^video/.test(m.media_tipo || ''); }).pop() ||
      ent.filter(function (m) { return m.media_path && /^image/.test(m.media_tipo || ''); }).pop();
    var pr = conPropuesta ? (x.propuesta || {}) : {};
    var direccion = ubic ? ubic.texto.replace(/^Ubicación:\s*/, '').replace(/\s*\(-?[\d.]+, -?[\d.]+\).*$/, '').trim() : '';
    if (bd.sintoma_es || pr.sintoma) textos.unshift((bd.sintoma_es || pr.sintoma) + '.');
    if (bd.descripcion && textos.indexOf(bd.descripcion) < 0) textos.push(bd.descripcion);
    return {
      entrada_id: x.id, nombre: x.nombre || '', telefono: telBonito(x.telefono), direccion: direccion,
      descripcion: textos.join('\n').slice(0, 1000), video_path: vid ? vid.media_path : null,
      aparato: pr.aparato || bd.aparato && bd.aparato !== 'otro' && bd.aparato || '', marca_modelo: pr.marca_modelo || bd.modelo_n || '',
      tarifa_id: pr.tarifa_id || null, diagnostico: pr.diagnostico || '', opciones: pr.opciones || null,
      pieza: pr.pieza || '', pieza_ref: pr.pieza_referencia || '', averia_manual: pr.averia_manual || '',
      ia_revision: x.propuesta && x.propuesta.revision_id || null, ia_tarifa: x.propuesta && x.propuesta.tarifa_id || null,
      edad: bd.edad == null ? null : bd.edad, barrio: barrio && barrio !== direccion ? barrio.slice(0, 80) : '', zona: zonaDe(barrio + ' ' + direccion)
    };
  }

  async function accionEntrada(e) {
    var s = e.currentTarget, id = Number(s.getAttribute('data-id')), x = entrada(id);
    var vt = e.target.closest('[data-ver-trabajo]');
    if (vt) { verTrabajo(Number(vt.getAttribute('data-ver-trabajo'))); return; }
    var b = e.target.closest('[data-wa-acc]');
    if (!b || !x) return;
    var acc = b.getAttribute('data-wa-acc');
    if (acc === 'usar' || acc === 'crear') { formTrabajo(null, datosDeEntrada(x, acc === 'usar')); return; }
    if (acc === 'ia') {
      P.conBoton(b, async function () {
        P.aviso('ChatGPT está mirando el vídeo. Tarda hasta un minuto…');
        var res = await sb.functions.invoke('whatsapp/revisar', {body: {entrada_id: id}});
        if (res.error) {
          var msg = 'La revisión con ChatGPT todavía no está conectada (falta publicar la función de WhatsApp en Supabase).';
          try { var j = await res.error.context.json(); if (j && j.error) msg = j.error; } catch (er) { /* sin detalle */ }
          throw new Error(msg);
        }
      }).then(function () { P.aviso('ChatGPT ha revisado el vídeo.'); return cargar(); }).then(function () { verEntrada(id); }).catch(function () {});
      return;
    }
    if (acc === 'pausar' || acc === 'reactivar') {
      P.conBoton(b, async function () {
        var r = await sb.from('entradas_whatsapp').update({humano: acc === 'pausar'}).eq('id', id);
        if (r.error) throw r.error;
      }).then(function () { P.aviso(acc === 'pausar' ? 'Asistente pausado: ahora contestas tú.' : 'El asistente vuelve a contestar.'); return cargar(); }).then(function () { verEntrada(id); }).catch(function () {});
      return;
    }
    if (acc === 'descartar' && !window.confirm('¿Descartar esta conversación? Si vuelve a escribir, se abrirá otra.')) return;
    P.conBoton(b, async function () {
      var r = await sb.from('entradas_whatsapp').update({estado: acc === 'recuperar' ? (x.propuesta ? 'propuesta' : 'nueva') : 'descartada', sin_leer: false}).eq('id', id);
      if (r.error) throw r.error;
    }).then(function () { P.aviso(acc === 'recuperar' ? 'Vuelve a estar por atender.' : 'Descartada.'); return cargar(); }).then(function () { verEntrada(id); }).catch(function () {});
  }

  // ---------- Trabajos ----------
  function vTrabajos() {
    var f = E.filtro;
    var lista = E.trabajos.filter(function (t) {
      if (f === 'activos') return ['borrador', 'publicado', 'asignado'].indexOf(t.estado) >= 0 || (t.estado === 'terminado' && !t.cliente_confirma);
      if (f === 'todos') return true;
      return t.estado === f;
    });
    var chips = [['activos', 'Activos'], ['borrador', 'Esperando al cliente'], ['publicado', 'Buscando técnico'], ['asignado', 'Con técnico'], ['terminado', 'Terminados'], ['cancelado', 'Cancelados'], ['todos', 'Todos']];
    var h = '<div class="head"><div><h1>Trabajos</h1><p>' + lista.length + ' en esta vista</p></div><button type="button" class="btn btn-green" data-nuevo>' + ic('plus') + 'Nuevo trabajo</button></div>' +
      '<div class="filtros">' + chips.map(function (c) { return '<button type="button" class="chip" data-filtro="' + c[0] + '" aria-pressed="' + (f === c[0]) + '">' + c[1] + '</button>'; }).join('') + '</div>';
    if (!lista.length) return h + '<div class="empty">' + ic('list') + '<b>No hay trabajos aquí</b><span>Crea uno con «Nuevo trabajo» cuando te escriba un cliente.</span></div>';
    return h + '<table class="tbl tbl-movil"><thead><tr><th>#</th><th>Aparato y cliente</th><th class="opt-col">Zona</th><th>Estado</th><th class="opt-col">Técnico</th><th class="num">Precio</th></tr></thead><tbody>' +
      lista.map(function (t) {
        var pv = E.privado[t.id] || {}, te = tec(t.tecnico_id), a = P.aparato(t.aparato);
        var cambio = E.cambios.some(function (c) { return c.trabajo_id === t.id && c.estado === 'pendiente'; });
        return '<tr data-trabajo="' + t.id + '"><td>' + t.id + '</td><td><b>' + esc(a.n) + (t.marca_modelo ? ' · ' + esc(t.marca_modelo) : '') + '</b><small>' + esc(pv.nombre || 'Sin datos del cliente') + ' · ' + P.fecha(t.creado) + '</small></td>' +
          '<td class="opt-col">' + esc(t.zona) + '</td><td>' + tagEstado(t.estado) + (cambio ? ' <span class="tagp red">Cambio</span>' : '') + (senalPendiente(t) ? ' <span class="tagp amber">Señal pendiente</span>' : '') +
          (t.estado === 'asignado' && P.llevaPieza(t.pieza_txt) && t.pieza_llega > P.hoyMadrid() ? ' <span class="tagp grey">Pieza ' + P.fecha(t.pieza_llega + 'T12:00:00') + '</span>' : '') + (t.estado === 'terminado' && t.cliente_confirma ? ' <span class="tagp">Confirmado</span>' : '') + '</td>' +
          '<td class="opt-col">' + esc(te ? te.nombre : '—') + '</td><td class="num"><b>' + eur(t.precio) + '</b>' + (eligiendo(t) ? '<small>o ' + eur(t.alt_precio) + '</small>' : '') + '</td></tr>';
      }).join('') + '</tbody></table>';
  }

  // ¿Tiene dos opciones y el cliente aún no ha elegido?
  function eligiendo(t) { return !!(t.alt_precio && !t.presupuesto_aceptado); }

  // ---------- Pieza: cuánto tarda, qué día la tiene el técnico y señal ----------
  var SENAL_DESDE = 50;   // a partir de este coste de pieza, el panel propone pedir señal
  var OPC_DIAS = [['', 'No hace falta encargarla'], ['0', 'Se compra el mismo día'], ['2', '1 o 2 días'], ['4', '3 o 4 días'], ['7', 'Hasta una semana'], ['14', 'Más de una semana']];
  function opcionDias(n) { return n == null || n === '' ? '' : n <= 0 ? '0' : n <= 2 ? '2' : n <= 4 ? '4' : n <= 7 ? '7' : '14'; }
  function limpio(t) { return sinAcentos(t).replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim(); }
  // Cuánto suele tardar: lo del catálogo de piezas (si la encuentra) o, si no, según el tipo de pieza
  function plazoPieza(aparato, pieza, averia) {
    if (!P.llevaPieza(pieza)) return null;
    var k = limpio(pieza), ka = limpio(averia || '');
    var cands = E.piezas.filter(function (p) { return p.aparato === aparato && p.plazo_dias != null; });
    var m = cands.filter(function (p) { var n = limpio(p.nombre); return n.length > 3 && (k.indexOf(n) >= 0 || n.indexOf(k) >= 0); });
    if (!m.length && ka.length > 3) m = cands.filter(function (p) {
      return (p.para || []).some(function (x) { var c = limpio(x); return c.length > 3 && (c === ka || ka.indexOf(c + ' ') === 0 || c.indexOf(ka + ' ') === 0); });
    });
    if (m.length) return Math.max.apply(null, m.map(function (p) { return p.plazo_dias; }));
    if (/placa|modulo|electronic|programador/.test(k)) return 7;
    if (/original/.test(k)) return 5;
    return 2;
  }
  function sugerirSenal(coste) { var c = Number(coste || 0); return c >= SENAL_DESDE ? Math.ceil(c / 5) * 5 : 0; }
  // «ya la tiene» o «el jueves 21 de diciembre»
  function diaPieza(d) { return !d ? '' : d <= P.hoyMadrid() ? 'ya la tiene' : 'el ' + P.diaBonito(d); }
  function senalPendiente(t) { return Number(t.senal) > 0 && !t.senal_pagada && ['publicado', 'asignado'].indexOf(t.estado) >= 0; }
  // Lo que se le dice al cliente de la pieza con el precio
  function textoPiezaCliente(t) {
    var s = '';
    if (t.pieza_dias > 0) s += ' La pieza hay que encargarla: ' + P.textoPlazo(t.pieza_dias, true) + ', y el técnico te confirmará el día.';
    if (Number(t.senal) > 0) s += ' Para encargarla te pediremos una señal de ' + eur(t.senal) + ', que se descuenta del precio.';
    return s;
  }
  // ¿El número está entero en Plan Repara (sin la app del móvil)? Entonces a los clientes se les escribe desde aquí.
  function waDirecto() { var cx = E.waConexion; return !!(cx && cx.conectado && !cx.coexistencia); }
  function entradaDeTrabajo(t) { var x = t && E.entradas.filter(function (e) { return e.trabajo_id === t.id; })[0]; return x ? x.id : null; }
  function botonWa(pv, texto, etiqueta, t, clase) {
    if (!pv.telefono) return '';
    clase = 'btn btn-green ' + (clase || 'btn-sm');
    if (waDirecto()) {
      var ent = entradaDeTrabajo(t);
      return '<button type="button" class="' + clase + '" data-wa-enviar="' + esc(texto) + '" data-wa-tel="' + esc(P.waNumero(pv.telefono)) + '"' + (ent ? ' data-wa-entrada="' + ent + '"' : '') + '>' + ic('wa') + esc(etiqueta) + '</button>';
    }
    return '<a class="' + clase + '" target="_blank" rel="noopener" href="https://wa.me/' + P.waNumero(pv.telefono) + '?text=' + encodeURIComponent(texto) + '">' + ic('wa') + esc(etiqueta) + '</a>';
  }
  // El teléfono del cliente: con el número entero en Plan Repara se le llama (escribirle, desde el panel)
  function enlaceCliente(tel) {
    return waDirecto() ? '<a href="tel:+' + P.waNumero(tel) + '">' + esc(tel) + '</a>'
      : '<a href="https://wa.me/' + P.waNumero(tel) + '" target="_blank" rel="noopener">' + esc(tel) + '</a>';
  }
  // Manda un WhatsApp desde el número de Plan Repara (función "whatsapp", solo el admin)
  async function mandarWa(cuerpo) {
    var res = await sb.functions.invoke('whatsapp/enviar', {body: cuerpo});
    if (res.error) {
      var msg = P.traducir(res.error);
      try { var j = await res.error.context.json(); if (j && j.error) msg = j.error; } catch (er) { /* sin detalle */ }
      throw new Error(msg);
    }
    return res.data;
  }
  // Los botones «Enviar por WhatsApp»: hay que pulsar dos veces, para no mandarlo sin querer
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-wa-enviar]');
    if (!b || b.disabled) return;
    if (!b.hasAttribute('data-armado')) {
      b.setAttribute('data-armado', b.innerHTML);
      b.innerHTML = ic('wa') + 'Pulsa otra vez para enviarlo';
      setTimeout(function () { if (b.isConnected && b.hasAttribute('data-armado')) { b.innerHTML = b.getAttribute('data-armado'); b.removeAttribute('data-armado'); } }, 5000);
      return;
    }
    b.innerHTML = b.getAttribute('data-armado');
    b.removeAttribute('data-armado');
    var cuerpo = {telefono: b.getAttribute('data-wa-tel'), texto: b.getAttribute('data-wa-enviar')};
    if (b.getAttribute('data-wa-entrada')) cuerpo.entrada_id = Number(b.getAttribute('data-wa-entrada'));
    P.conBoton(b, function () { return mandarWa(cuerpo); }).then(function () {
      P.aviso('Enviado por WhatsApp.');
      b.innerHTML = ic('check') + 'Enviado';
    }, function () { /* el aviso ya lo pone conBoton */ });
  });
  // Lo que le queda por pagar al cliente (el precio menos la señal, si la pagó)
  function porPagarCliente(t) { return Math.round((Number(t.precio || 0) - (t.senal_pagada ? Number(t.senal || 0) : 0)) * 100) / 100; }
  function restoPendiente(t) { return t.estado === 'terminado' && !t.pagado; }
  var COMO = {bizum: 'Bizum', tarjeta: 'tarjeta', transferencia: 'transferencia', online: 'pago online', otro: 'otro'};
  function como(m) { return m ? ' (' + esc(COMO[m] || m) + ')' : ''; }

  // Lo que dicen las tiendas y los tiques de otros técnicos para esa pieza
  function referenciasPieza(t) {
    var k = limpio(t.pieza_txt || ''), out = [];
    var pz = E.piezas.filter(function (p) { var n = limpio(p.nombre); return p.aparato === t.aparato && n.length > 3 && (k.indexOf(n) >= 0 || n.indexOf(k) >= 0); });
    pz.forEach(function (p) {
      if (p.precio_min != null || p.precio_max != null) out.push('Catálogo «' + esc(p.nombre) + '»: ' + (p.precio_min != null ? eur(p.precio_min) : '?') + ' – ' + (p.precio_max != null ? eur(p.precio_max) : '?'));
    });
    var tiques = E.trabajos.filter(function (x) { return x.id !== t.id && x.aparato === t.aparato && x.pieza_tique != null && limpio(x.pieza_txt || '') === k; }).map(function (x) { return Number(x.pieza_tique); });
    if (tiques.length) out.push('Tiques de otros técnicos (' + tiques.length + '): ' + eur(Math.min.apply(null, tiques)) + ' – ' + eur(Math.max.apply(null, tiques)) + ', media ' + eur(tiques.reduce(function (a, b) { return a + b; }, 0) / tiques.length));
    return out.length ? '<p class="small">' + out.join('<br>') + '</p>' : '<p class="small">No tenemos otros precios de esta pieza: compara con su captura.</p>';
  }

  // Permiso: el técnico dice que la pieza le cuesta más que lo calculado
  function bloquePermiso(t) {
    if (!t.permiso_estado) return '';
    var base = Number(t.pieza_coste || 0), dif = Number(t.permiso_importe || 0) - base;
    var filas = [['Calculada', eur(base)], ['Pide', '<b>' + eur(t.permiso_importe) + '</b> (+' + eur(dif) + ')'], ['Dónde', esc(t.permiso_donde || '—')], ['Pedido', P.fecha(t.permiso_pedido, true)]];
    if (t.permiso_estado !== 'pendiente') filas.push(['Respuesta', (t.permiso_estado === 'aprobado' ? '<b style="color:var(--green-ink)">Aprobado</b>' : '<b style="color:var(--red)">No aprobado</b>') + (t.permiso_nota ? ' · ' + esc(t.permiso_nota) : '')]);
    var h = '<div class="blk"><h4>' + (t.permiso_estado === 'pendiente' ? 'El técnico pide más por la pieza' : 'Permiso de la pieza') + '</h4><dl class="kv">' +
      filas.map(function (f) { return '<dt>' + f[0] + '</dt><dd>' + f[1] + '</dd>'; }).join('') + '</dl>';
    if (t.permiso_prueba) h += '<div class="acciones"><button type="button" class="btn btn-ghost btn-sm" data-foto="' + esc(t.permiso_prueba) + '">' + ic('camera') + 'Ver la captura del precio</button></div>';
    if (t.permiso_estado === 'pendiente') {
      h += referenciasPieza(t) +
        '<p class="small">El cliente paga lo mismo. Si apruebas, le pagamos la diferencia al técnico, como mucho hasta lo que diga el tique. Si no te cuadra, no lo apruebes y dile por qué.</p>' +
        '<div class="field"><label for="perm-nota">Nota para el técnico (obligatoria si no lo apruebas)</label><input id="perm-nota" maxlength="300" placeholder="Ej.: en Recambios Gràcia está a 55 €"></div>' +
        '<div class="acciones"><button type="button" class="btn btn-green btn-sm" data-acc="perm-si">' + ic('check') + 'Aprobar ' + eur(t.permiso_importe) + '</button>' +
        '<button type="button" class="btn btn-ghost btn-sm" data-acc="perm-no">No aprobar</button></div>';
    }
    return h + '</div>';
  }

  // Cobro al cliente: señal y resto
  function bloqueCobro(t) {
    if (['terminado', 'cobrado'].indexOf(t.estado) < 0 && !(Number(t.senal) > 0 && t.senal_pagada)) return '';
    var filas = [], acc = [], cs = E.cobros.filter(function (c) { return c.trabajo_id === t.id; });
    if (Number(t.senal) > 0) filas.push(['Señal', eur(t.senal) + (t.senal_pagada ? ' · pagada el ' + P.fecha(t.senal_pagada) + como(t.senal_como) : ' · pendiente')]);
    if (['terminado', 'cobrado'].indexOf(t.estado) >= 0) {
      filas.push([t.senal_pagada ? 'Resto' : 'Precio', eur(porPagarCliente(t)) + (t.pagado ? ' · pagado el ' + P.fecha(t.pagado) + como(t.pagado_como) : ' · <b style="color:var(--red)">pendiente</b>')]);
      if (restoPendiente(t)) acc.push('<button type="button" class="btn btn-ghost btn-sm" data-acc="cobro-resto">' + ic('check') + 'Ha pagado ' + eur(porPagarCliente(t)) + ' (transferencia u otro)</button>');
    }
    var rep = cs.filter(function (c) { return c.estado === 'repetido'; });
    var h = '<div class="blk"><h4>Cobro al cliente</h4><dl class="kv">' + filas.map(function (f) { return '<dt>' + f[0] + '</dt><dd>' + f[1] + '</dd>'; }).join('') + '</dl>';
    if (rep.length) h += '<div class="pending">' + ic('alert') + '<div><b>Ha pagado dos veces (' + rep.map(function (c) { return eur(c.importe); }).join(', ') + ')</b><small>Devuélvele el pago repetido desde Stripe → Pagos.</small></div></div>';
    return h + (acc.length ? '<div class="acciones">' + acc.join('') + '</div>' : '') + '</div>';
  }

  // Piezas que en los tiques salen bastante más caras o más baratas que en la tarifa
  function avisosPiezas() {
    var grupos = {};
    E.trabajos.forEach(function (t) {
      if (t.pieza_tique == null || !P.llevaPieza(t.pieza_txt)) return;
      var k = t.aparato + '|' + limpio(t.pieza_txt);
      (grupos[k] = grupos[k] || {aparato: t.aparato, pieza: t.pieza_txt, tiques: []}).tiques.push(Number(t.pieza_tique));
    });
    var avisos = [];
    Object.keys(grupos).forEach(function (k) {
      var g = grupos[k];
      if (g.tiques.length < 2) return;
      var media = g.tiques.reduce(function (a, b) { return a + b; }, 0) / g.tiques.length;
      E.tarifa.forEach(function (x) {
        [['pieza_txt', 'pieza_coste'], ['alt_pieza_txt', 'alt_pieza_coste']].forEach(function (c) {
          if (x.aparato !== g.aparato || limpio(x[c[0]] || '') !== limpio(g.pieza) || x[c[1]] == null) return;
          var dif = media - Number(x[c[1]]);
          if (Math.abs(dif) > Math.max(5, Number(x[c[1]]) * 0.15)) avisos.push({x: x, campo: c[1], media: Math.round(media * 100) / 100, n: g.tiques.length, pieza: g.pieza, dif: dif});
        });
      });
    });
    if (!avisos.length) return '';
    return '<div class="card"><h3 style="font-size:16px">Precios de piezas a revisar</h3><p class="small">Según los tiques de los técnicos, estas piezas cuestan distinto de lo que tienes en la tarifa. Si la pieza sale más cara, quizá debas subir el precio al cliente.</p>' +
      avisos.map(function (a) {
        return '<div style="display:flex;justify-content:space-between;gap:10px;align-items:center;font-size:13.5px;padding:8px 0;border-top:1px solid var(--line)"><span><b>' + esc(P.aparato(a.x.aparato).n) + ' · ' + esc(a.pieza) + '</b><br>' +
          '<span class="small">Tarifa: ' + eur(a.x[a.campo]) + ' · Tiques (' + a.n + '): media ' + eur(a.media) + ' (' + (a.dif > 0 ? '+' : '') + eur(a.dif) + ')</span></span>' +
          '<button type="button" class="btn btn-ghost btn-sm" data-coste-taf="' + a.x.id + '" data-campo="' + a.campo + '" data-valor="' + a.media + '">Poner ' + eur(a.media) + '</button></div>';
      }).join('') + '</div>';
  }

  function bloquePieza(t, pv) {
    var lleva = P.llevaPieza(t.pieza_txt), senal = Number(t.senal) > 0;
    if (!lleva && !senal && !t.pieza_puesta) return '';
    var filas = [['Plazo de la pieza', esc(P.textoPlazo(t.pieza_dias))]], acc = [];
    if (senal) {
      filas.push(['Señal', eur(t.senal) + (t.senal_pagada ? ' · pagada el ' + P.fecha(t.senal_pagada) : ' · <b style="color:var(--red)">pendiente</b>')]);
      if (senalPendiente(t)) acc.push(botonWa(pv, textoWhatsApp(t, pv, 'senal'), 'Pedirle la señal', t),
        '<button type="button" class="btn btn-ghost btn-sm" data-acc="senal">' + ic('check') + 'Ha pagado la señal (transferencia u otro)</button>');
    }
    if (lleva && t.tecnico_id && ['asignado', 'terminado', 'cobrado'].indexOf(t.estado) >= 0) {
      if (t.estado === 'asignado' || t.pieza_llega) filas.push(['El técnico la tiene', esc(t.pieza_llega ? diaPieza(t.pieza_llega) : 'Aún no lo ha dicho')]);
      if (t.pieza_llega && t.estado === 'asignado') acc.push(botonWa(pv, textoWhatsApp(t, pv, 'pieza'), 'Avisar al cliente del día', t));
    }
    if (t.pieza_puesta) filas.push(['Pieza puesta', esc(t.pieza_puesta)]);
    if (t.pieza_tique != null) filas.push(['Tique de la pieza', eur(t.pieza_tique) + ' (calculada ' + eur(t.pieza_coste) + (t.pieza_aprobada != null ? ', aprobada hasta ' + eur(t.pieza_aprobada) : '') + ')']);
    if (t.foto_pieza_path) acc.push('<button type="button" class="btn btn-ghost btn-sm" data-foto="' + esc(t.foto_pieza_path) + '">' + ic('camera') + 'Ver la foto de la pieza</button>');
    if (t.foto_tique_path) acc.push('<button type="button" class="btn btn-ghost btn-sm" data-foto="' + esc(t.foto_tique_path) + '">' + ic('camera') + 'Ver el tique</button>');
    return '<div class="blk"><h4>Pieza</h4><dl class="kv">' + filas.map(function (f) { return '<dt>' + esc(f[0]) + '</dt><dd>' + f[1] + '</dd>'; }).join('') + '</dl>' +
      (acc.length ? '<div class="acciones">' + acc.join('') + '</div>' : '') + '</div>';
  }

  function textoWhatsApp(t, pv, tipo) {
    var nombre = (pv.nombre || '').split(' ')[0];
    var enlace = FICHA + t.token_ficha;
    if (tipo === 'cambio') return 'Hola ' + nombre + ', el técnico ha encontrado una avería distinta en tu ' + P.aparato(t.aparato).n.toLowerCase() + '. Aquí tienes el nuevo precio cerrado para que decidas: ' + enlace;
    if (tipo === 'pieza') return 'Hola ' + nombre + ', ' + (t.pieza_llega <= P.hoyMadrid() ? 'el técnico ya tiene la pieza de tu ' + P.aparato(t.aparato).n.toLowerCase() : 'la pieza de tu ' + P.aparato(t.aparato).n.toLowerCase() + ' llega ' + diaPieza(t.pieza_llega)) +
      '. El técnico te llamará para quedar. Puedes seguirlo aquí: ' + enlace;
    if (tipo === 'senal') return 'Hola ' + nombre + ', para encargar la pieza de tu ' + P.aparato(t.aparato).n.toLowerCase() + ' necesitamos la señal de ' + eur(t.senal) + ', que se descuenta del precio final.' + (E.aj.pago_online || E.aj.iban ? ' Puedes pagarla aquí con Bizum, tarjeta o transferencia: ' + enlace : ' ');
    if (eligiendo(t)) return 'Hola ' + nombre + ', soy de Plan Repara. Ya tenemos el diagnóstico de tu ' + P.aparato(t.aparato).n.toLowerCase() + '. Tienes dos opciones con precio cerrado y 12 meses de garantía: ' + t.opcion.toLowerCase() + ' (' + eur(t.precio) + ')' + (/^h?o/i.test(t.alt_opcion) ? ' u ' : ' o ') + t.alt_opcion.toLowerCase() + ' (' + eur(t.alt_precio) + ').' + textoPiezaCliente(t) + ' Puedes elegir aquí: ' + enlace;
    return 'Hola ' + nombre + ', soy de Plan Repara. Ya tenemos el diagnóstico de tu ' + P.aparato(t.aparato).n.toLowerCase() + ' con el precio cerrado y 12 meses de garantía.' + textoPiezaCliente(t) + ' Puedes verlo y aceptarlo aquí: ' + enlace;
  }
  function botonesFicha(t, pv, tipo) {
    var enlace = FICHA + t.token_ficha;
    return '<div class="linkbox"><code>' + esc(enlace) + '</code><button type="button" class="btn btn-ghost btn-sm" data-copiar="' + esc(enlace) + '">' + ic('copy') + 'Copiar</button></div>' +
      botonWa(pv, textoWhatsApp(t, pv, tipo), 'Enviárselo por WhatsApp', t, 'btn-block');
  }

  async function verTrabajo(id) {
    var t = trabajo(id);
    if (!t) return;
    var pv = E.privado[id] || {}, te = tec(t.tecnico_id), a = P.aparato(t.aparato);
    var cambios = E.cambios.filter(function (c) { return c.trabajo_id === id; });
    var acc = [];
    if (t.estado === 'borrador' && eligiendo(t)) acc.push('<button type="button" class="btn btn-green btn-sm" data-acc="publicar">' + ic('share') + 'Eligió la opción 1: publicar</button>', '<button type="button" class="btn btn-green btn-sm" data-acc="publicar-alt">' + ic('share') + 'Eligió la opción 2: publicar</button>', '<button type="button" class="btn btn-ghost btn-sm" data-acc="editar">Editar</button>');
    else if (t.estado === 'borrador') acc.push('<button type="button" class="btn btn-green btn-sm" data-acc="publicar">' + ic('share') + 'El cliente ya aceptó: publicar</button>', '<button type="button" class="btn btn-ghost btn-sm" data-acc="editar">Editar</button>');
    if (t.estado === 'publicado') acc.push('<button type="button" class="btn btn-ghost btn-sm" data-acc="despublicar">Volver a «esperando al cliente»</button>');
    if (t.estado === 'asignado') acc.push('<button type="button" class="btn btn-ghost btn-sm" data-acc="reasignar">Quitar al técnico y volver a publicar</button>');
    if (t.estado === 'terminado' && !t.cliente_confirma && !t.pagado) acc.push('<button type="button" class="btn btn-ghost btn-sm" data-acc="confirmar">El cliente confirmó que funciona (aún sin pagar)</button>');
    if (['borrador', 'publicado', 'asignado'].indexOf(t.estado) >= 0) acc.push('<button type="button" class="btn btn-red btn-sm" data-acc="cancelar">Cancelar el trabajo</button>');
    var s = P.abrirHoja(P.cabeceraHoja('#' + t.id + ' · ' + a.n + (t.marca_modelo ? ' · ' + t.marca_modelo : ''), 'Creado el ' + P.fecha(t.creado, true)) +
      '<div>' + tagEstado(t.estado) + (t.presupuesto_aceptado ? ' <span class="tagp">Precio aceptado ' + P.fecha(t.presupuesto_aceptado) + '</span>' : '') + '</div>' +
      '<div class="blk"><h4>Cliente</h4><dl class="kv"><dt>Nombre</dt><dd>' + esc(pv.nombre || '—') + '</dd><dt>Teléfono</dt><dd>' + (pv.telefono ? enlaceCliente(pv.telefono) : '—') + '</dd>' +
      '<dt>Dirección</dt><dd>' + (pv.direccion ? '<a href="' + P.mapa(pv.direccion) + '" target="_blank" rel="noopener">' + esc(pv.direccion) + '</a>' : '—') + '</dd>' + (pv.notas ? '<dt>Notas</dt><dd>' + esc(pv.notas) + '</dd>' : '') +
      '<dt>Zona</dt><dd>' + esc(t.zona) + (t.barrio ? ' · ' + esc(t.barrio) : '') + '</dd><dt>Cuándo</dt><dd>' + esc(t.franja || '—') + '</dd></dl></div>' +
      '<div id="t-video"></div>' +
      (t.descripcion_cliente ? '<div class="blk"><h4>Lo que cuenta el cliente</h4><p class="quote">' + esc(t.descripcion_cliente) + '</p></div>' : '') +
      '<div class="blk"><h4>Diagnóstico y precio</h4><div class="diag">' + ic('wrench') + '<span>' + esc(t.diagnostico || '—') + '</span></div>' +
      (eligiendo(t)
        ? [[t.opcion, t.precio, t.pieza_txt, t.pieza_coste], [t.alt_opcion, t.alt_precio, t.alt_pieza_txt, t.alt_pieza_coste]].map(function (o, i) {
            return '<div class="money"><div><small>Opción ' + (i + 1) + ' · ' + esc(o[0]) + '</small><b>' + eur(o[1]) + '</b></div><div class="you"><small>Cobra el técnico (+ IVA)</small><b>' + eur(P.cobroTecnico(Number(o[1]), E.aj)) + '</b></div></div>' +
              '<p class="small">' + esc(o[2] || '') + (Number(o[3]) ? ' (~' + eur(o[3]) + ')' : '') + '</p>';
          }).join('') + '<p class="small"><b>El cliente elige en su ficha.</b>' + (t.tiempo ? ' · ' + esc(t.tiempo) : '') + '</p></div>'
        : '<div class="money"><div><small>Precio cerrado (IVA incl.)</small><b>' + eur(t.precio) + '</b></div><div class="you"><small>Cobra el técnico (+ IVA)</small><b>' + eur(P.cobroTecnico(Number(t.precio), E.aj)) + '</b></div></div>' +
          '<p class="small">' + [
            t.opcion ? '<b>Eligió: ' + esc(t.opcion) + '</b>' + (t.alt_precio ? ' (no la de ' + eur(t.alt_precio) + ')' : '') : '',
            t.pieza_txt ? esc(t.pieza_txt) + (Number(t.pieza_coste) ? ' (~' + eur(t.pieza_coste) + ')' : '') : '',
            t.tiempo ? esc(t.tiempo) : ''
          ].filter(Boolean).join(' · ') + '</p></div>') +
      bloquePieza(t, pv) + bloquePermiso(t) + bloqueCobro(t) +
      '<div class="blk"><h4>Técnico</h4><p>' + (te ? '<b>' + esc(te.nombre) + '</b> · <a href="https://wa.me/' + P.waNumero(te.telefono) + '" target="_blank" rel="noopener">' + esc(te.telefono || '') + '</a>' : 'Sin técnico todavía') + '</p>' +
      (t.foto_final_path ? '<button type="button" class="btn btn-ghost btn-sm" data-foto="' + esc(t.foto_final_path) + '">' + ic('camera') + 'Ver la foto final</button>' : '') + '</div>' +
      (cambios.length ? '<div class="blk"><h4>Cambios de avería</h4>' + cambios.map(function (c) {
        var tr = tarifa(c.tarifa_id);
        return '<p class="small"><b>' + P.fecha(c.creado, true) + '</b> · ' + (c.momento === 'antes' ? 'antes de aceptar' : 'en la visita') + ' · ' + esc(tr ? tr.nombre : (c.nota || 'otra')) + ' · ' + esc(c.estado.replace('_', ' ')) + (c.precio_nuevo ? ' · ' + eur(c.precio_nuevo) : '') + '</p>';
      }).join('') + '</div>' : '') +
      '<div class="blk"><h4>Ficha del cliente</h4>' + botonesFicha(t, pv, 'ficha') + '</div>' +
      (acc.length ? '<div class="acciones">' + acc.join('') + '</div>' : ''), 'Trabajo #' + t.id);
    s.addEventListener('click', accionTrabajo);
    s.setAttribute('data-id', id);
    if (t.video_path) {
      var url = await P.enlaceTemporal('videos', t.video_path);
      var cont = s.querySelector('#t-video');
      if (cont && url) cont.innerHTML = P.esVideo(t.video_path) ? '<video class="vid" src="' + esc(url) + '" controls playsinline preload="metadata"></video>' : '<img src="' + esc(url) + '" alt="Foto del aparato" style="width:100%;border-radius:16px">';
    }
  }

  async function accionTrabajo(e) {
    var s = e.currentTarget;
    var c = e.target.closest('[data-copiar]');
    if (c) { copiar(c.getAttribute('data-copiar')); return; }
    var f = e.target.closest('[data-foto]');
    if (f) { var u = await P.enlaceTemporal('pruebas', f.getAttribute('data-foto')); if (u) window.open(u, '_blank', 'noopener'); return; }
    var b = e.target.closest('[data-acc]');
    if (!b) return;
    var id = Number(s.getAttribute('data-id')), t = trabajo(id), acc = b.getAttribute('data-acc');
    if (acc === 'editar') { formTrabajo(t); return; }
    var ahora = new Date().toISOString(), cambios = null, pregunta = null;
    if (acc === 'publicar') cambios = {estado: 'publicado', publicado: ahora, presupuesto_aceptado: t.presupuesto_aceptado || ahora};
    // Eligió la opción 2: pasa a ser el precio del trabajo y la opción 1 queda guardada aparte
    if (acc === 'publicar-alt') cambios = {estado: 'publicado', publicado: ahora, presupuesto_aceptado: ahora,
      precio: t.alt_precio, opcion: t.alt_opcion, pieza_txt: t.alt_pieza_txt, pieza_coste: t.alt_pieza_coste,
      alt_precio: t.precio, alt_opcion: t.opcion, alt_pieza_txt: t.pieza_txt, alt_pieza_coste: t.pieza_coste};
    if (acc === 'despublicar') cambios = {estado: 'borrador'};
    if (acc === 'reasignar') { cambios = {estado: 'publicado', tecnico_id: null, asignado: null, publicado: ahora, pieza_llega: null}; pregunta = 'El técnico dejará de ver este trabajo y volverá a salir a los técnicos de la zona. ¿Seguimos?'; }
    if (acc === 'confirmar') cambios = {cliente_confirma: ahora};
    if (acc === 'senal' || acc === 'cobro-resto') {
      var tipo = acc === 'senal' ? 'senal' : 'resto';
      var imp = tipo === 'senal' ? Number(t.senal) : porPagarCliente(t);
      formaDePago(tipo === 'senal' ? 'Ha pagado la señal' : 'Ha pagado la reparación', imp, function (metodo) {
        return (async function () {
          var r = await sb.rpc('admin_cobro_manual', {p_trabajo: id, p_tipo: tipo, p_metodo: metodo});
          if (r.error) throw r.error;
        })().then(function () { P.aviso(tipo === 'senal' ? 'Señal apuntada. El técnico ya puede encargar la pieza.' : 'Cobro apuntado. Trabajo cobrado.'); return cargar(); }).then(function () { verTrabajo(id); });
      });
      return;
    }
    if (acc === 'perm-si' || acc === 'perm-no') {
      var nota = (s.querySelector('#perm-nota') || {}).value || '';
      if (acc === 'perm-no' && nota.trim().length < 3) { P.aviso('Escribe en la nota por qué no lo apruebas.', true); return; }
      P.conBoton(b, async function () {
        var r = await sb.rpc('admin_permiso_pieza', {p_trabajo: id, p_aprueba: acc === 'perm-si', p_nota: nota.trim() || null});
        if (r.error) throw r.error;
      }).then(function () { P.aviso(acc === 'perm-si' ? 'Aprobado. El técnico ya lo ve.' : 'No aprobado. El técnico ve tu nota.'); return cargar(); }).then(function () { verTrabajo(id); }).catch(function () {});
      return;
    }
    if (acc === 'cancelar') { cambios = {estado: 'cancelado'}; pregunta = '¿Cancelar este trabajo? El cliente verá la ficha como cerrada.'; }
    if (!cambios || (pregunta && !window.confirm(pregunta))) return;
    P.conBoton(b, async function () {
      var r = await sb.from('trabajos').update(cambios).eq('id', id);
      if (r.error) throw r.error;
    }).then(function () { P.aviso('Hecho.'); return cargar(); }).then(function () { verTrabajo(id); }).catch(function () {});
  }

  // ¿Cómo ha pagado? (lo que pagan con Bizum o tarjeta en la ficha se marca solo)
  function formaDePago(titulo, importe, hacer) {
    var s = P.abrirHoja(P.cabeceraHoja(titulo, eur(importe)) +
      '<p>Márcalo solo cuando lo veas en tu banco. Lo que el cliente paga con Bizum o tarjeta desde su ficha se marca solo.</p>' +
      '<div class="field"><label for="fp-como">¿Cómo ha pagado?</label><select id="fp-como"><option value="transferencia">Transferencia a la cuenta de Plan Repara</option><option value="bizum">Bizum a Plan Repara</option><option value="tarjeta">Tarjeta (datáfono de Plan Repara)</option><option value="otro">Otro</option></select></div>' +
      '<button type="button" class="btn btn-green btn-block" id="fp-ok">' + ic('check') + 'Sí, lo he recibido</button><button type="button" class="btn btn-ghost btn-block" data-cerrar>Cancelar</button>', titulo);
    var ok = s.querySelector('#fp-ok');
    ok.addEventListener('click', function () {
      P.conBoton(ok, function () { return hacer(s.querySelector('#fp-como').value); }).catch(function () {});
    });
  }

  function ibanValido(iban) {
    if (!/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(iban)) return false;
    var r = (iban.slice(4) + iban.slice(0, 4)).replace(/[A-Z]/g, function (c) { return String(c.charCodeAt(0) - 55); }), resto = 0;
    for (var i = 0; i < r.length; i++) resto = (resto * 10 + Number(r[i])) % 97;
    return resto === 1;
  }

  function copiar(txt) {
    (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(function () { P.aviso('Enlace copiado.'); })
      .catch(function () { window.prompt('Copia el enlace:', txt); });
  }

  // Nuevo trabajo / editar
  // pre: datos de una conversación de WhatsApp (nombre, teléfono, vídeo, propuesta...)
  function formTrabajo(t, pre) {
    var ed = !!t, pv = t ? (E.privado[t.id] || {}) : {};
    pre = ed ? null : pre;
    if (pre) {
      pv = {nombre: pre.nombre, telefono: pre.telefono, direccion: pre.direccion};
      t = {aparato: pre.aparato, marca_modelo: pre.marca_modelo, descripcion_cliente: pre.descripcion, diagnostico: pre.diagnostico,
        edad: pre.edad, barrio: pre.barrio, zona: pre.zona};
    }
    t = t || {};
    var leerVideo = null;
    var s = P.abrirHoja(P.cabeceraHoja(ed ? 'Editar el trabajo #' + t.id : 'Nuevo trabajo', ed ? '' : (pre ? 'Relleno con lo que ha mandado por WhatsApp: revisa y completa' : 'Con los datos que te ha mandado el cliente por WhatsApp')) +
      '<form id="f-trabajo" style="display:grid;gap:14px">' +
      '<div class="blk"><h4>Cliente</h4></div>' +
      '<div class="grid2"><div class="field"><label for="n-nombre">Nombre</label><input id="n-nombre" required maxlength="120" value="' + esc(pv.nombre || '') + '"></div>' +
      '<div class="field"><label for="n-tel">Teléfono</label><input id="n-tel" type="tel" required maxlength="20" value="' + esc(pv.telefono || '') + '"></div></div>' +
      '<div class="field"><label for="n-dir">Dirección completa</label><input id="n-dir" required maxlength="200" placeholder="Calle, número, piso, puerta y código postal" value="' + esc(pv.direccion || '') + '"></div>' +
      '<div class="grid2"><div class="field"><label for="n-zona">Zona</label><select id="n-zona" required><option value="">Elige…</option>' + P.ZONAS.map(function (z) { return '<option' + (t.zona === z ? ' selected' : '') + '>' + esc(z) + '</option>'; }).join('') + '</select></div>' +
      '<div class="field"><label for="n-barrio">Barrio <span class="small">(opcional)</span></label><input id="n-barrio" maxlength="80" value="' + esc(t.barrio || '') + '"></div></div>' +
      '<div class="field"><label for="n-franja">Cuándo le va bien</label><input id="n-franja" maxlength="80" list="franjas" placeholder="Ej.: Mañana, de 10 a 12 h" value="' + esc(t.franja || '') + '">' +
      '<datalist id="franjas"><option>Hoy por la tarde</option><option>Mañana, de 9 a 11 h</option><option>Mañana, de 10 a 12 h</option><option>Mañana por la tarde</option><option>Esta semana, por las mañanas</option><option>Esta semana, por las tardes</option></datalist></div>' +
      '<div class="field"><label for="n-notas">Notas para el técnico <span class="small">(opcional)</span></label><input id="n-notas" maxlength="300" placeholder="Portal, timbre, horario, animales…" value="' + esc(pv.notas || '') + '"></div>' +
      '<div class="blk"><h4>Aparato y avería</h4></div>' +
      '<div class="grid2"><div class="field"><label for="n-ap">Aparato</label><select id="n-ap" required><option value="">Elige…</option>' + Object.keys(P.APARATOS).map(function (k) { return '<option value="' + k + '"' + (t.aparato === k ? ' selected' : '') + '>' + P.APARATOS[k].n + '</option>'; }).join('') + '</select></div>' +
      '<div class="field"><label for="n-mm">Marca y modelo</label><input id="n-mm" maxlength="80" value="' + esc(t.marca_modelo || '') + '"></div></div>' +
      '<div class="grid2"><div class="field"><label for="n-edad">Años del aparato</label><input id="n-edad" type="number" min="0" max="40" value="' + esc(t.edad == null ? '' : t.edad) + '"></div>' +
      '<div class="field"><span class="lab">Vídeo o foto</span><div id="n-video"></div>' + (t.video_path ? '<span class="hint">Ya tiene un vídeo. Si subes otro, se sustituye.</span>' : pre && pre.video_path ? '<span class="hint">Se usará el que mandó por WhatsApp. Si subes otro, se sustituye.</span>' : '') + '</div></div>' +
      '<div class="field"><label for="n-desc">Lo que cuenta el cliente</label><textarea id="n-desc" maxlength="1000">' + esc(t.descripcion_cliente || '') + '</textarea></div>' +
      '<div class="field"><label for="n-tarifa">Avería de la tarifa</label><select id="n-tarifa"><option value="">Elige el aparato primero…</option></select><span class="hint">Rellena el diagnóstico y el precio. Puedes cambiarlos después.</span></div>' +
      '<div class="field"><label for="n-diag">Diagnóstico (lo verán el cliente y el técnico)</label><textarea id="n-diag" required maxlength="600">' + esc(t.diagnostico || '') + '</textarea></div>' +
      '<label class="check"><input type="checkbox" id="n-dos"' + (t.alt_precio ? ' checked' : '') + '><span><b>Dar a elegir entre dos opciones</b>, por ejemplo pantalla compatible de calidad u original de la marca. El cliente elige en su ficha.</span></label>' +
      '<div class="field" id="n-op-w"><label for="n-op">Nombre de la opción 1</label><input id="n-op" maxlength="80" placeholder="Ej.: Pantalla compatible de calidad" value="' + esc(t.opcion || '') + '"></div>' +
      '<div class="grid2"><div class="field"><label for="n-precio" id="n-precio-l">Precio cerrado al cliente (IVA incl.)</label><input id="n-precio" type="number" step="0.01" min="1" required value="' + esc(t.precio || '') + '"><span class="hint" id="n-cobra"></span></div>' +
      '<div class="field"><label for="n-tiempo">Tiempo estimado</label><input id="n-tiempo" maxlength="40" value="' + esc(t.tiempo || '') + '"></div></div>' +
      '<div class="grid2"><div class="field"><label for="n-pieza" id="n-pieza-l">Pieza</label><input id="n-pieza" maxlength="120" value="' + esc(t.pieza_txt || '') + '"></div>' +
      '<div class="field"><label for="n-pcoste">Coste de la pieza (con IVA)</label><input id="n-pcoste" type="number" step="0.01" min="0" value="' + esc(t.pieza_coste || 0) + '"></div></div>' +
      '<div class="field" id="n-pid-w"><label for="n-pid">Pieza del catálogo</label><select id="n-pid"></select><span class="hint">Para comprobar su precio real de hoy y guardar lo que le cuesta al técnico.</span></div><div id="n-real"></div>' +
      '<div id="n-alt" style="display:grid;gap:14px"><div class="blk"><h4>Opción 2</h4></div>' +
      '<div class="field"><label for="n-aop">Nombre de la opción 2</label><input id="n-aop" maxlength="80" placeholder="Ej.: Pantalla original de la marca" value="' + esc(t.alt_opcion || '') + '"></div>' +
      '<div class="grid2"><div class="field"><label for="n-aprecio">Precio de la opción 2 (IVA incl.)</label><input id="n-aprecio" type="number" step="0.01" min="1" value="' + esc(t.alt_precio || '') + '"><span class="hint" id="n-acobra"></span></div>' +
      '<div class="field"><label for="n-apieza">Pieza de la opción 2</label><input id="n-apieza" maxlength="120" value="' + esc(t.alt_pieza_txt || '') + '"></div></div>' +
      '<div class="grid2"><div class="field"><label for="n-apcoste">Coste de la pieza 2 (aprox.)</label><input id="n-apcoste" type="number" step="0.01" min="0" value="' + esc(t.alt_pieza_coste || 0) + '"></div><div></div></div></div>' +
      '<div class="blk"><h4>Si hay que encargar la pieza</h4></div>' +
      '<div class="grid2"><div class="field"><label for="n-pdias">¿Cuánto suele tardar?</label><select id="n-pdias">' + OPC_DIAS.map(function (o) { return '<option value="' + o[0] + '"' + (opcionDias(t.pieza_dias) === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select>' +
      '<span class="hint">El cliente lo ve antes de aceptar el precio. El técnico le confirma el día.</span></div>' +
      '<div class="field"><label for="n-senal">Señal para encargarla (€)</label><input id="n-senal" type="number" step="0.01" min="0" value="' + esc(t.senal || 0) + '">' +
      '<span class="hint">Se descuenta del precio. 0 = sin señal. Hasta que la marques como pagada, el técnico no encarga la pieza.</span></div></div>' +
      '<div class="acciones"><button type="submit" class="btn btn-green" data-modo="borrador">' + ic('share') + (ed ? 'Guardar' : 'Guardar y enviar el precio al cliente') + '</button>' +
      (ed ? '' : '<button type="submit" class="btn btn-ghost" data-modo="publicar">Ya lo aceptó: publicar a técnicos</button>') + '</div></form>', ed ? 'Editar trabajo' : 'Nuevo trabajo');
    leerVideo = P.campoArchivo(s.querySelector('#n-video'), {texto: 'Subir vídeo o foto'});
    var ap = s.querySelector('#n-ap'), sel = s.querySelector('#n-tarifa'), precio = s.querySelector('#n-precio');
    var dosOp = s.querySelector('#n-dos'), aprecio = s.querySelector('#n-aprecio');
    function rellenarTarifa() {
      var lista = E.tarifa.filter(function (x) { return x.aparato === ap.value && x.activa; });
      sel.innerHTML = '<option value="">' + (ap.value ? (lista.length ? 'Elige la avería…' : 'No hay averías de este aparato en la tarifa') : 'Elige el aparato primero…') + '</option>' +
        lista.map(function (x) { return '<option value="' + x.id + '">' + esc(x.nombre) + ' — ' + eur(x.precio) + (x.alt_precio ? ' / ' + eur(x.alt_precio) : '') + '</option>'; }).join('');
    }
    function cobra() {
      var v = Number(precio.value), va = Number(aprecio.value);
      s.querySelector('#n-cobra').textContent = v ? 'El técnico cobra ' + eur(P.cobroTecnico(v, E.aj)) + ' + IVA' : '';
      s.querySelector('#n-acobra').textContent = va ? 'El técnico cobra ' + eur(P.cobroTecnico(va, E.aj)) + ' + IVA' : '';
    }
    // Una opción o dos: enseña los campos de la opción 2 y los hace obligatorios
    function verDos() {
      var on = dosOp.checked;
      s.querySelector('#n-op-w').style.display = on ? '' : 'none';
      s.querySelector('#n-alt').style.display = on ? 'grid' : 'none';
      ['n-op', 'n-aop', 'n-aprecio'].forEach(function (id) { s.querySelector('#' + id).required = on; });
      s.querySelector('#n-precio-l').textContent = on ? 'Precio de la opción 1 (IVA incl.)' : 'Precio cerrado al cliente (IVA incl.)';
      s.querySelector('#n-pieza-l').textContent = on ? 'Pieza de la opción 1' : 'Pieza';
    }
    // La pieza del catálogo y su precio real: al preparar el presupuesto, ChatGPT lo comprueba en las tiendas
    var pid = t.pieza_id || null, apid = t.alt_pieza_id || null, real = null, realId = null, buscando = false;
    var selPz = s.querySelector('#n-pid'), cajaReal = s.querySelector('#n-real'), autoBuscar = !ed || t.estado === 'borrador';
    function verPid() { s.querySelector('#n-pid-w').style.display = E.ppOk && P.llevaPieza(s.querySelector('#n-pieza').value) ? '' : 'none'; }
    function rellenarPiezas() {
      var lista = E.piezas.filter(function (p) { return p.aparato === ap.value; });
      if (pid && !lista.some(function (p) { return p.id === pid; })) pid = null;
      selPz.innerHTML = '<option value="">' + (lista.length ? 'Ninguna (no está en el catálogo)' : 'No hay piezas de este aparato en el catálogo') + '</option>' +
        lista.map(function (p) { return '<option value="' + p.id + '"' + (p.id === pid ? ' selected' : '') + '>' + esc(p.nombre) + (p.calidad ? ' (' + p.calidad + ')' : '') + '</option>'; }).join('');
      verPid();
    }
    function pintarReal() {
      verPid();
      if (!E.ppOk || !pid || !P.llevaPieza(s.querySelector('#n-pieza').value)) { cajaReal.innerHTML = ''; return; }
      var h = real && realId === pid ? real : null, hay = !!(h && h.ofertas && h.ofertas.length), ref = precioActual(pid), mt = mediaTiques(pid);
      var html = '<div class="real"><b>Precio real de la pieza</b>';
      if (buscando) html += '<p class="small">ChatGPT está mirando el precio de hoy en las tiendas…</p>';
      if (hay) {
        html += '<p>Hoy en tiendas: <b>' + rangoEur(h.min, h.max) + '</b> <span class="small">(' + h.ofertas.length + ' tiendas' + (h.creado ? ', buscado ' + P.fecha(h.creado, true) : ', buscado ahora') + ')</span></p><ul>' + listaOfertas(h.ofertas, 4) + '</ul>';
      } else {
        if (h && h.aviso) html += '<p class="small">' + esc(h.aviso) + (h.resumen ? ' ChatGPT dice: «' + esc(h.resumen) + '»' : '') + '</p>';
        if (h && h.error) html += '<p class="small" style="color:var(--red)">' + esc(h.error) + '</p>';
        html += '<p>Último precio guardado: ' + etiquetaPrecio(ref) + '</p>';
      }
      if (mt) html += '<p class="small">Lo que han pagado los técnicos: media ' + eur(mt.media) + ' (' + mt.n + (mt.n === 1 ? ' tique' : ' tiques') + ')</p>';
      var min = hay ? h.min : ref ? Number(ref.importe) : 0, max = hay ? h.max : ref ? Number(ref.hasta || ref.importe) : 0;
      html += comparaCoste(Number(s.querySelector('#n-pcoste').value || 0), min, max);
      html += '<div class="acciones"><button type="button" class="btn btn-ghost btn-sm" data-buscar-real>' + ic('refresh') + (hay ? 'Buscar otra vez' : 'Comprobar con ChatGPT') + '</button></div></div>';
      cajaReal.innerHTML = html;
    }
    function buscarReal(otraVez) {
      if (!E.ppOk || !pid || buscando || !P.llevaPieza(s.querySelector('#n-pieza').value)) return;
      var id = pid;
      buscando = true; pintarReal();
      comprobarPrecio(id, s.querySelector('#n-mm').value.trim(), otraVez)
        .then(function (r) { real = r; realId = id; if (r && r.guardado) recargarPrecios(); })
        .catch(function (er) { real = {error: er.message}; realId = id; })
        .then(function () { buscando = false; pintarReal(); });
    }
    function piezaElegida(nueva) {
      pid = nueva; rellenarPiezas(); pintarReal();
      if (autoBuscar && pid && !(real && realId === pid)) buscarReal(false);
    }
    selPz.addEventListener('change', function () { piezaElegida(Number(selPz.value) || null); });
    cajaReal.addEventListener('click', function (e) {
      var b = e.target.closest('[data-poner-coste]');
      if (b) { var c = s.querySelector('#n-pcoste'); c.value = b.getAttribute('data-poner-coste'); c.dispatchEvent(new Event('input')); return; }
      if (e.target.closest('[data-buscar-real]')) buscarReal(true);
    });
    s.querySelector('#n-pcoste').addEventListener('input', pintarReal);
    s.querySelector('#n-pieza').addEventListener('input', pintarReal);
    ap.addEventListener('change', function () { rellenarPiezas(); pintarReal(); });
    ap.addEventListener('change', rellenarTarifa);
    sel.addEventListener('change', function () {
      var x = tarifa(Number(sel.value));
      if (!x) return;
      s.querySelector('#n-diag').value = x.diagnostico; precio.value = x.precio; s.querySelector('#n-tiempo').value = x.tiempo || '';
      s.querySelector('#n-pieza').value = x.pieza_txt || ''; s.querySelector('#n-pcoste').value = x.pieza_coste || 0;
      dosOp.checked = !!x.alt_precio;
      s.querySelector('#n-op').value = x.opcion || '';
      s.querySelector('#n-aop').value = x.alt_opcion || ''; aprecio.value = x.alt_precio || '';
      s.querySelector('#n-apieza').value = x.alt_pieza_txt || ''; s.querySelector('#n-apcoste').value = x.alt_pieza_coste || 0;
      verDos(); cobra();
      apid = x.alt_pieza_id || null;
      piezaElegida(x.pieza_id || null);
    });
    precio.addEventListener('input', cobra);
    aprecio.addEventListener('input', cobra);
    dosOp.addEventListener('change', verDos);
    rellenarTarifa(); verDos(); cobra(); rellenarPiezas(); pintarReal();
    if (autoBuscar && pid) buscarReal(false);
    // Propuesta de diagnóstico: elige la avería de la tarifa como si la hubieras elegido tú
    if (pre && pre.tarifa_id && tarifa(Number(pre.tarifa_id))) {
      sel.value = String(pre.tarifa_id);
      sel.dispatchEvent(new Event('change'));
      if (pre.diagnostico) s.querySelector('#n-diag').value = pre.diagnostico;
    }
    // Móviles: el precio sale de la tabla de modelos (una opción o dos)
    if (pre && pre.opciones && pre.opciones.length) {
      var o1 = pre.opciones[0], o2 = pre.opciones[1];
      if (pre.diagnostico) s.querySelector('#n-diag').value = pre.diagnostico;
      dosOp.checked = !!o2;
      s.querySelector('#n-op').value = o2 ? o1.opcion : '';
      precio.value = o1.precio; s.querySelector('#n-pieza').value = o1.pieza || '';
      s.querySelector('#n-aop').value = o2 ? o2.opcion : ''; aprecio.value = o2 ? o2.precio : '';
      s.querySelector('#n-apieza').value = o2 ? o2.pieza || '' : '';
      verDos(); cobra();
    }
    // La pieza que ha dicho ChatGPT: en el campo Pieza (si no viene de la tabla de móviles) y, con cómo pedirla, en las notas del técnico
    if (pre && pre.pieza && !/^sin pieza/i.test(pre.pieza)) {
      if (!(pre.opciones && pre.opciones.length)) s.querySelector('#n-pieza').value = pre.pieza.slice(0, 120);
      var notas = s.querySelector('#n-notas');
      if (!notas.value) notas.value = ('Pieza: ' + pre.pieza + (pre.pieza_ref ? '. Para pedirla: ' + pre.pieza_ref : '')).slice(0, 300);
    }
    // Plazo y señal: se proponen solos según la pieza, hasta que los cambias a mano
    var pdias = s.querySelector('#n-pdias'), senalI = s.querySelector('#n-senal'), tocadoDias = ed, tocadoSenal = ed;
    function sugerirPieza() {
      var piezas = [s.querySelector('#n-pieza').value], costes = [Number(s.querySelector('#n-pcoste').value || 0)];
      if (dosOp.checked) { piezas.push(s.querySelector('#n-apieza').value); costes.push(Number(s.querySelector('#n-apcoste').value || 0)); }
      var dias = piezas.map(function (x) { return plazoPieza(ap.value, x, pre && pre.averia_manual); }).filter(function (n) { return n != null; });
      if (!tocadoDias) pdias.value = opcionDias(dias.length ? Math.max.apply(null, dias) : null);
      if (!tocadoSenal) senalI.value = pdias.value && pdias.value !== '0' ? sugerirSenal(Math.min.apply(null, costes)) : 0;
    }
    pdias.addEventListener('change', function () { tocadoDias = true; sugerirPieza(); });
    senalI.addEventListener('input', function () { tocadoSenal = true; });
    ['n-pieza', 'n-pcoste', 'n-apieza', 'n-apcoste'].forEach(function (id) { s.querySelector('#' + id).addEventListener('input', sugerirPieza); });
    [ap, sel, dosOp].forEach(function (x) { x.addEventListener('change', sugerirPieza); });
    sugerirPieza();
    var modo = 'borrador';
    s.querySelectorAll('[data-modo]').forEach(function (b) { b.addEventListener('click', function () { modo = b.getAttribute('data-modo'); }); });
    s.querySelector('#f-trabajo').addEventListener('submit', function (e) {
      e.preventDefault();
      var btn = s.querySelector('[data-modo="' + modo + '"]');
      function v(id) { return s.querySelector('#' + id).value.trim(); }
      P.conBoton(btn, async function () {
        var video = leerVideo();
        var datos = {
          aparato: v('n-ap'), marca_modelo: v('n-mm') || null, edad: v('n-edad') === '' ? null : Number(v('n-edad')),
          descripcion_cliente: v('n-desc') || null, diagnostico: v('n-diag'), precio: Number(v('n-precio')),
          tiempo: v('n-tiempo') || null, pieza_txt: v('n-pieza') || null, pieza_coste: Number(v('n-pcoste') || 0),
          zona: v('n-zona'), barrio: v('n-barrio') || null, franja: v('n-franja') || null,
          pieza_dias: pdias.value === '' ? null : Number(pdias.value), senal: Number(v('n-senal') || 0)
        };
        // La pieza exacta del catálogo: para su historial de precios y lo que le cuesta al técnico (cambio 013)
        if (E.ppOk) { datos.pieza_id = P.llevaPieza(datos.pieza_txt) ? pid : null; datos.alt_pieza_id = dosOp.checked && P.llevaPieza(v('n-apieza')) ? apid : null; }
        if (datos.senal > Math.min(datos.precio, dosOp.checked ? Number(v('n-aprecio')) : Infinity)) throw new Error('La señal no puede ser mayor que el precio.');
        // Lo que vale la pieza es lo que le pagamos al técnico por ella: sin eso, no hay tope
        if (P.llevaPieza(datos.pieza_txt) && !(datos.pieza_coste > 0)) throw new Error('Pon el coste de la pieza (con IVA). Es lo que le pagamos al técnico por ella.');
        if (dosOp.checked && P.llevaPieza(v('n-apieza')) && !(Number(v('n-apcoste')) > 0)) throw new Error('Pon el coste de la pieza de la opción 2 (con IVA).');
        if (dosOp.checked) {
          if (modo === 'publicar') throw new Error('Si el cliente ya ha elegido, desmarca «Dar a elegir» y deja solo la opción que eligió.');
          if (Number(v('n-aprecio')) === Number(v('n-precio'))) throw new Error('Las dos opciones tienen el mismo precio. Revisa la opción 2.');
          Object.assign(datos, {opcion: v('n-op'), alt_opcion: v('n-aop'), alt_precio: Number(v('n-aprecio')),
            alt_pieza_txt: v('n-apieza') || null, alt_pieza_coste: Number(v('n-apcoste') || 0)});
        } else {
          Object.assign(datos, {opcion: null, alt_opcion: null, alt_precio: null, alt_pieza_txt: null, alt_pieza_coste: 0});
        }
        if (video) datos.video_path = await P.subir('videos', 'admin', video, 'trabajo');
        else if (pre && pre.video_path) datos.video_path = pre.video_path;
        var privado = {nombre: v('n-nombre'), telefono: v('n-tel'), direccion: v('n-dir'), notas: v('n-notas') || null};
        var id;
        if (ed) {
          id = t.id;
          var r1 = await sb.from('trabajos').update(datos).eq('id', id);
          if (r1.error) throw r1.error;
          var r2 = await sb.from('trabajos_privado').upsert(Object.assign({trabajo_id: id}, privado));
          if (r2.error) throw r2.error;
        } else {
          if (modo === 'publicar') { var ahora = new Date().toISOString(); datos.estado = 'publicado'; datos.publicado = ahora; datos.presupuesto_aceptado = ahora; }
          var r3 = await sb.from('trabajos').insert(datos).select('id').single();
          if (r3.error) throw r3.error;
          id = r3.data.id;
          var r4 = await sb.from('trabajos_privado').insert(Object.assign({trabajo_id: id}, privado));
          if (r4.error) { await sb.from('trabajos').delete().eq('id', id); throw r4.error; }
          // La conversación de WhatsApp queda unida a este trabajo
          if (pre && pre.entrada_id) await sb.from('entradas_whatsapp').update({estado: 'convertida', trabajo_id: id, sin_leer: false, humano: true}).eq('id', pre.entrada_id);
          // ¿Acertó ChatGPT? Sí, si has dejado la misma avería de la tarifa que propuso
          if (pre && pre.ia_revision && pre.ia_tarifa) await sb.from('revisiones_ia').update({acierto: Number(sel.value) === Number(pre.ia_tarifa)}).eq('id', pre.ia_revision);
        }
        return id;
      }).then(function (id) {
        return cargar().then(function () {
          if (ed) { P.aviso('Trabajo guardado.'); verTrabajo(id); return; }
          var nt = trabajo(id);
          var s2 = P.abrirHoja(P.cabeceraHoja('Trabajo #' + id + ' creado', modo === 'publicar' ? 'Ya lo ven los técnicos de ' + nt.zona : 'Ahora envíale el precio al cliente') +
            '<div class="okbox">' + ic('check') + '<div><b>' + (modo === 'publicar' ? 'Publicado a los técnicos' : 'Guardado') + '</b><small>' +
            (modo === 'publicar' ? 'Te avisamos aquí cuando un técnico lo acepte.' : 'Cuando el cliente acepte el precio en su ficha, el trabajo saldrá solo a los técnicos de su zona.') + '</small></div></div>' +
            '<div class="blk"><h4>Ficha del cliente</h4>' + botonesFicha(nt, E.privado[id] || {}, 'ficha') + '</div>' +
            '<button type="button" class="btn btn-ghost btn-block" data-cerrar>Cerrar</button>', 'Trabajo creado');
          s2.addEventListener('click', function (ev) { var c = ev.target.closest('[data-copiar]'); if (c) copiar(c.getAttribute('data-copiar')); });
        });
      }).catch(function () {});
    });
  }

  // ---------- Técnicos ----------
  function vTecnicos() {
    var h = '<div class="head"><div><h1>Técnicos</h1><p>' + E.tecnicos.length + ' registrados · se apuntan en <a href="/tecnicos/" target="_blank" rel="noopener">planrepara.com/tecnicos</a></p></div></div>';
    if (!E.tecnicos.length) return h + '<div class="empty">' + ic('users') + '<b>Todavía no se ha registrado ningún técnico</b><span>Pásales el enlace planrepara.com/tecnicos para que se apunten.</span></div>';
    var hoy = new Date().toISOString().slice(0, 10);
    return h + '<div class="cards">' + E.tecnicos.map(function (t) {
      var tag = {pendiente: '<span class="tagp amber">Por aprobar</span>', aprobado: '<span class="tagp">Aprobado</span>', suspendido: '<span class="tagp grey">En pausa</span>'}[t.estado];
      var completo = t.zonas.length && t.aparatos.length && t.nif && t.iban && t.condiciones_aceptadas;
      var seguro = !t.seguro_rc_hasta ? '<span style="color:var(--red)">Sin seguro indicado</span>' : (t.seguro_rc_hasta < hoy ? '<span style="color:var(--red)">Caducado (' + esc(t.seguro_rc_hasta) + ')</span>' : 'Hasta ' + esc(t.seguro_rc_hasta));
      var acc = t.estado === 'pendiente' ? '<button type="button" class="btn btn-green btn-sm" data-tec="' + t.id + '" data-est="aprobado"' + (completo ? '' : ' disabled title="Aún no ha completado el perfil"') + '>' + ic('check') + 'Aprobar</button>'
        : t.estado === 'aprobado' ? '<button type="button" class="btn btn-ghost btn-sm" data-tec="' + t.id + '" data-est="suspendido">Poner en pausa</button>'
          : '<button type="button" class="btn btn-green btn-sm" data-tec="' + t.id + '" data-est="aprobado">Reactivar</button>';
      return '<article class="card"><div class="job-head"><span class="ic">' + ic('user') + '</span><div><h3>' + esc(t.nombre || 'Sin nombre') + '</h3><small>Alta ' + P.fecha(t.creado) + (t.ultimo_acceso ? ' · último acceso ' + P.fecha(t.ultimo_acceso) : '') + '</small></div>' + tag + '</div>' +
        (completo ? '' : '<div class="pending">' + ic('alert') + '<div><b>Perfil sin completar</b><small>' + (t.email_confirmado ? 'Ha confirmado el email pero aún no ha rellenado sus datos.' : 'Aún no ha confirmado su email.') + '</small></div></div>') +
        '<dl class="kv"><dt>Email</dt><dd>' + esc(t.email) + (t.email_confirmado ? '' : ' <span class="tagp amber">sin confirmar</span>') + '</dd>' +
        '<dt>Teléfono</dt><dd>' + (t.telefono ? '<a href="https://wa.me/' + P.waNumero(t.telefono) + '" target="_blank" rel="noopener">' + esc(t.telefono) + '</a>' : '—') + '</dd>' +
        '<dt>Zonas</dt><dd>' + esc(t.zonas.join(', ') || '—') + '</dd><dt>Aparatos</dt><dd>' + esc(t.aparatos.map(function (a) { return P.aparato(a).n; }).join(', ') || '—') + '</dd>' +
        '<dt>Días</dt><dd>' + esc((t.dias || []).join(' ') || '—') + '</dd><dt>NIF / empresa</dt><dd>' + esc(t.nif || '—') + (t.empresa ? ' · ' + esc(t.empresa) : '') + '</dd>' +
        '<dt>IBAN</dt><dd>' + esc(t.iban || '—') + '</dd><dt>Seguro RC</dt><dd>' + seguro + '</dd><dt>Disponible</dt><dd>' + (t.disponible ? 'Sí' : 'No') + '</dd></dl>' +
        '<div class="acciones">' + acc + '</div></article>';
    }).join('') + '</div>';
  }

  // ---------- Cambios de avería ----------
  function vCambios() {
    var pend = E.cambios.filter(function (c) { return c.estado === 'pendiente'; });
    var esperando = E.cambios.filter(function (c) { return c.estado === 'enviado_cliente'; });
    var hechos = E.cambios.filter(function (c) { return ['aceptado', 'no_aceptado', 'descartado'].indexOf(c.estado) >= 0; }).slice(0, 15);
    var h = '<div class="head"><div><h1>Cambios de avería</h1><p>Cuando un técnico cree que la avería es otra. Tú pones el precio; el técnico nunca.</p></div></div>';
    h += '<h2 style="font-size:17px">Por revisar (' + pend.length + ')</h2>';
    h += pend.length ? '<div class="cards">' + pend.map(tarjetaCambio).join('') + '</div>' : '<div class="empty">' + ic('check') + '<span>No hay nada por revisar.</span></div>';
    if (esperando.length) h += '<h2 style="font-size:17px">Esperando respuesta del cliente (' + esperando.length + ')</h2><div class="cards">' + esperando.map(tarjetaCambio).join('') + '</div>';
    if (hechos.length) h += '<h2 style="font-size:17px">Últimos resueltos</h2><table class="tbl"><tbody>' + hechos.map(function (c) {
      var t = trabajo(c.trabajo_id) || {}, tr = tarifa(c.tarifa_id), te = tec(c.tecnico_id);
      var est = {aceptado: '<span class="tagp">Cliente aceptó</span>', no_aceptado: '<span class="tagp red">Cliente no aceptó</span>', descartado: '<span class="tagp grey">Descartado</span>'}[c.estado];
      return '<tr data-trabajo="' + (t.id || '') + '"><td>#' + (t.id || '—') + ' ' + esc(P.aparato(t.aparato).n) + '<small>' + esc(tr ? tr.nombre : (c.nota || '')) + '</small></td><td class="opt-col">' + esc(te ? te.nombre : '—') + '</td><td>' + est + '</td><td class="num">' + eur(c.precio_nuevo) + '</td></tr>';
    }).join('') + '</tbody></table>';
    return h;
  }
  function tarjetaCambio(c) {
    var t = trabajo(c.trabajo_id) || {}, tr = tarifa(c.tarifa_id), te = tec(c.tecnico_id), pv = E.privado[t.id] || {};
    var precio = c.precio_nuevo || (tr ? tr.precio : '');
    var h = '<article class="card" data-cambio="' + c.id + '"><div class="job-head"><span class="ic">' + ic(P.aparato(t.aparato).i) + '</span><div><h3>#' + t.id + ' · ' + esc(P.aparato(t.aparato).n) + (t.marca_modelo ? ' · ' + esc(t.marca_modelo) : '') + '</h3>' +
      '<small>' + esc(te ? te.nombre : 'Técnico') + ' · ' + (c.momento === 'antes' ? 'antes de aceptar' : 'en la visita') + ' · ' + P.fecha(c.creado, true) + '</small></div></div>' +
      '<dl class="kv"><dt>Ahora</dt><dd>' + esc(t.diagnostico || '') + ' · <b>' + eur(t.precio) + '</b></dd><dt>Propone</dt><dd><b>' + esc(tr ? tr.nombre : 'Otra avería') + '</b>' + (tr ? ' (tarifa ' + eur(tr.precio) + ')' : '') + '</dd>' +
      (c.nota ? '<dt>Explica</dt><dd class="quote">' + esc(c.nota) + '</dd>' : '') + '<dt>Cliente</dt><dd>' + esc(pv.nombre || '—') + '</dd></dl>' +
      '<div class="acciones">' + (c.prueba_path ? '<button type="button" class="btn btn-ghost btn-sm" data-prueba="' + esc(c.prueba_path) + '">' + ic('camera') + 'Ver la prueba</button>' : '') +
      (t.video_path ? '<button type="button" class="btn btn-ghost btn-sm" data-trabajo="' + t.id + '">' + ic('video') + 'Ver el trabajo y el vídeo</button>' : '') + '</div>';
    if (c.estado === 'pendiente') {
      h += '<div class="grid2"><div class="field"><label for="cp-' + c.id + '">Precio nuevo al cliente</label><input id="cp-' + c.id + '" type="number" step="0.01" min="1" value="' + esc(precio) + '" data-cp="' + c.id + '"></div>' +
        '<div class="field"><span class="lab">Cobraría el técnico</span><b id="cc-' + c.id + '" style="padding:12px 0">' + (precio ? eur(P.cobroTecnico(Number(precio), E.aj)) + ' + IVA' : '—') + '</b></div></div>' +
        '<div class="acciones"><button type="button" class="btn btn-green btn-sm" data-enviar-cambio="' + c.id + '">' + ic('share') + 'Enviar el precio al cliente</button>' +
        '<button type="button" class="btn btn-ghost btn-sm" data-descartar-cambio="' + c.id + '">Descartar: mantener el diagnóstico</button></div>';
    } else if (c.estado === 'enviado_cliente') {
      h += '<div class="pending">' + ic('clock') + '<div><b>Enviado: ' + eur(c.precio_nuevo) + '</b><small>El cliente lo ve en su ficha. Si no lo ha visto, reenvíaselo.</small></div></div>' + botonesFicha(t, pv, 'cambio');
    }
    return h + '</article>';
  }

  // ---------- Pagos ----------
  function vPagos() {
    var pend = E.pagos.filter(function (p) { return p.estado === 'pendiente'; });
    var porTec = {};
    pend.forEach(function (p) { (porTec[p.tecnico_id] = porTec[p.tecnico_id] || []).push(p); });
    var h = '<div class="head"><div><h1>Pagos a técnicos</h1><p>Importes + IVA. Págalos por transferencia y márcalos aquí.</p></div></div>';
    var ids = Object.keys(porTec);
    if (!ids.length) h += '<div class="empty">' + ic('check') + '<span>No debes nada a ningún técnico.</span></div>';
    else h += '<div class="cards">' + ids.map(function (tid) {
      var t = tec(tid) || {nombre: 'Técnico borrado'}, lista = porTec[tid];
      var total = lista.reduce(function (s, p) { return s + Number(p.importe); }, 0);
      return '<article class="card"><div class="job-head"><span class="ic">' + ic('euro') + '</span><div><h3>' + esc(t.nombre) + '</h3><small>IBAN ' + esc(t.iban || '—') + '</small></div><b style="font:800 18px var(--display)">' + eur(total) + '</b></div>' +
        lista.map(function (p) {
          var tr = trabajo(p.trabajo_id) || {};
          var listo = !tr.id || tr.cliente_confirma || p.concepto.indexOf('Visita') === 0;
          return '<div style="display:flex;justify-content:space-between;gap:10px;align-items:center;font-size:13.5px"><span>#' + (tr.id || '—') + ' ' + esc(p.concepto) + ' · ' + esc(P.aparato(tr.aparato).n) + '<br><span class="small">' + P.fecha(p.creado) + (listo ? '' : ' · el cliente aún no ha confirmado') + '</span></span>' +
            '<span style="display:flex;gap:8px;align-items:center"><b>' + eur(p.importe) + '</b><button type="button" class="btn btn-ghost btn-sm" data-pagar="' + p.id + '">Pagado</button></span></div>';
        }).join('') + '</article>';
    }).join('') + '</div>';
    h += ajustesCobro();
    var pagados = E.pagos.filter(function (p) { return p.estado === 'pagado'; }).slice(0, 30);
    if (pagados.length) h += '<h2 style="font-size:17px">Últimos pagos hechos</h2><table class="tbl"><tbody>' + pagados.map(function (p) {
      var t = tec(p.tecnico_id) || {}, tr = trabajo(p.trabajo_id) || {};
      return '<tr><td>' + esc(t.nombre || '—') + '<small>#' + (tr.id || '—') + ' ' + esc(p.concepto) + '</small></td><td>' + P.fecha(p.pagado) + '</td><td class="num">' + eur(p.importe) + '</td></tr>';
    }).join('') + '</tbody></table>';
    return h;
  }

  // Cómo te pagan los clientes: tu cuenta y el pago con Bizum/tarjeta
  function ajustesCobro() {
    if (!E.cobrosOk) return '';
    var a = E.aj;
    return '<div class="card" id="aj-cobro"><h3 style="font-size:16px">Cómo te pagan los clientes</h3>' +
      '<p class="small">Los clientes pagan siempre a Plan Repara desde su ficha, nunca al técnico. La cuenta se le enseña al cliente solo cuando tiene algo por pagar.</p>' +
      '<div class="field"><label for="aj-iban">Tu IBAN para transferencias</label><input id="aj-iban" maxlength="34" autocomplete="off" placeholder="ES00 0000 0000 0000 0000 0000" value="' + esc(a.iban || '') + '"></div>' +
      '<div class="field"><label for="aj-titular">A nombre de</label><input id="aj-titular" maxlength="120" value="' + esc(a.iban_titular || '') + '"></div>' +
      '<label class="check" style="display:flex;gap:8px;align-items:flex-start;font-size:14px"><input type="checkbox" id="aj-online"' + (a.pago_online ? ' checked' : '') + '><span><b>Cobro con Bizum y tarjeta (Stripe)</b><br><span class="small">Enciéndelo cuando Stripe esté listo: tu cuenta de Stripe con Bizum activado, sus dos claves puestas en Supabase y el aviso (webhook) creado.</span></span></label>' +
      '<button type="button" class="btn btn-green" data-guardar-cobro>Guardar</button></div>';
  }

  // ---------- Tarifa ----------
  function vTarifa() {
    var grupos = {};
    E.tarifa.forEach(function (x) { (grupos[x.aparato] = grupos[x.aparato] || []).push(x); });
    var h = '<div class="head"><div><h1>Tarifa</h1><p>Precios cerrados al cliente, IVA incluido. Servicio ' + eur(E.aj.servicio) + ' + comisión ' + Math.round(E.aj.comision * 100) + ' %.</p></div>' +
      '<button type="button" class="btn btn-green" data-nueva-averia>' + ic('plus') + 'Añadir avería</button></div>';
    return h + Object.keys(grupos).map(function (ap) {
      return '<div class="card"><h3 style="font-size:16px;display:flex;gap:8px;align-items:center"><span class="ic" style="width:34px;height:34px">' + ic(P.aparato(ap).i) + '</span>' + esc(P.aparato(ap).n) + '</h3>' +
        grupos[ap].map(function (x) {
          return '<div class="taf-row" data-taf="' + x.id + '"><div class="field"><label>Avería</label><input data-k="nombre" value="' + esc(x.nombre) + '"></div>' +
            '<div class="field"><label>Precio</label><input data-k="precio" type="number" step="0.01" min="1" value="' + esc(x.precio) + '"></div>' +
            '<div class="field"><label>Pieza (coste)</label><input data-k="pieza_coste" type="number" step="0.01" min="0" value="' + esc(x.pieza_coste) + '"></div>' +
            '<div class="field"><label>Técnico</label><span style="padding:10px 0 0;font-weight:700;color:var(--green-ink)" data-cobra>' + eur(P.cobroTecnico(Number(x.precio), E.aj)) + '</span>' +
              '<small class="small" data-neto>' + netoTecnico(x.precio, x.pieza_coste) + '</small></div>' +
            '<div class="acciones"><button type="button" class="btn btn-ghost btn-sm" data-guardar-taf="' + x.id + '">Guardar</button>' +
            '<button type="button" class="btn btn-sm ' + (x.activa ? 'btn-ghost' : 'btn-red') + '" data-activa-taf="' + x.id + '">' + (x.activa ? 'Activa' : 'Inactiva') + '</button></div>' +
            (E.ppOk && P.llevaPieza(x.pieza_txt || '') ? '<div class="taf-pz"><label>Pieza del catálogo <select data-k="pieza_id" data-num><option value="">Sin enlazar</option>' +
              E.piezas.filter(function (p) { return p.aparato === x.aparato; }).map(function (p) { return '<option value="' + p.id + '"' + (p.id === x.pieza_id ? ' selected' : '') + '>' + esc(p.nombre) + '</option>'; }).join('') +
              '</select></label>' + (x.pieza_id ? '<span>Precio real: ' + etiquetaPrecio(precioActual(x.pieza_id)) + '</span>' : '<span class="small">Enlázala para poder comprobar su precio.</span>') + '</div>' : '') +
            (x.alt_precio ? '<div class="taf-alt"><span>Opción 1: <b>' + esc(x.opcion) + '</b> · Opción 2: <b>' + esc(x.alt_opcion) + '</b></span>' +
              '<div class="field"><label>Precio opción 2</label><input data-k="alt_precio" type="number" step="0.01" min="1" value="' + esc(x.alt_precio) + '"></div>' +
              '<div class="field"><label>Pieza 2 (coste)</label><input data-k="alt_pieza_coste" type="number" step="0.01" min="0" value="' + esc(x.alt_pieza_coste) + '"></div>' +
              '<div class="field"><label>Técnico</label><span style="padding:10px 0;font-weight:700;color:var(--green-ink)" data-cobra-alt>' + eur(P.cobroTecnico(Number(x.alt_precio), E.aj)) + '</span></div></div>' : '') + '</div>';
        }).join('') + '</div>';
    }).join('');
  }

  // Lo que le queda al técnico después de comprar la pieza (la pieza la paga él)
  function netoTecnico(precio, pieza) {
    var n = P.cobroTecnico(Number(precio), E.aj) - Number(pieza || 0);
    return Number(pieza) ? 'le quedan ' + eur(n) + ' tras la pieza' : 'sin pieza';
  }

  // ---------- Piezas ----------
  var CAT_PZ = {generica: 'Piezas comunes', marca: 'Piezas de la marca', electronica: 'Electrónica', frio: 'Frío (compresor y gas)',
    'movil-pantalla': 'Pantallas', 'movil-bateria': 'Baterías', 'movil-otras': 'Otras piezas'};
  var MARCA_PROV = {BSH: 'solo Bosch, Balay, Siemens y Neff', Apple: 'originales de Apple', Samsung: 'solo Samsung'};
  function rangoEur(a, b) {
    if (a == null && b == null) return '—';
    if (b == null || Number(a) === Number(b)) return eur(a);
    return eur(a).replace(' €', '') + ' a ' + eur(b);
  }
  function enlaceSeguro(u) { return /^https?:\/\//i.test(u || '') ? u : ''; }
  function proveedoresDe(p) {
    return E.proveedores.filter(function (v) {
      if (!v.activo || (v.categorias || []).indexOf(p.categoria) < 0) return false;
      if (v.marca === 'Apple') return p.marca === 'Apple';
      if (v.marca === 'Samsung') return p.marca !== 'Apple';
      return true;
    });
  }
  function enlaceProveedor(v, p) {
    var url = enlaceSeguro(v.buscar ? v.buscar.replace('{q}', encodeURIComponent(p.buscar)) : v.web);
    return '<a class="chip" href="' + esc(url) + '" target="_blank" rel="noopener noreferrer" title="' +
      esc((v.buscar ? 'Buscar «' + p.buscar + '» en ' : 'Abrir la web de ') + v.nombre + (v.marca ? ' (' + MARCA_PROV[v.marca] + ')' : '')) + '">' +
      esc(v.nombre) + (v.marca === 'BSH' ? ' (BSH)' : '') + '</a>';
  }
  function filaPieza(p) {
    var prov = E.proveedores.find(function (v) { return v.id === p.proveedor_id; }), url = enlaceSeguro(p.url);
    var tuyo = p.precio_compra != null
      ? '<b>' + eur(p.precio_compra) + '</b>' + (prov ? '<small>en ' + (url ? '<a href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">' + esc(prov.nombre) + '</a>' : esc(prov.nombre)) + '</small>'
        : (url ? '<small><a href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">Enlace</a></small>' : ''))
      : '<span class="small">Sin apuntar</span>';
    return '<div class="pz-row" data-pz-fila data-texto="' + esc((p.nombre + ' ' + p.buscar + ' ' + (p.para || []).join(' ')).toLowerCase()) + '">' +
      '<div class="pz-nom"><b>' + esc(p.nombre) + '</b>' + (p.calidad ? ' <span class="tagp grey">' + (p.calidad === 'original' ? 'Original' : 'Compatible') + '</span>' : '') +
        ((p.para || []).length ? '<small>Para: ' + esc(p.para.join(' · ')) + '</small>' : '') + (p.notas ? '<small>' + esc(p.notas) + '</small>' : '') + '</div>' +
      '<div class="pz-dato" title="' + esc(p.fuente || '') + '"><small>En tiendas</small>' + (E.ppOk ? etiquetaPrecio(precioActual(p.id)) : rangoEur(p.precio_min, p.precio_max)) +
        (p.plazo_dias != null ? '<small>' + (p.plazo_dias === 0 ? 'En el día' : 'Tarda ' + p.plazo_dias + (p.plazo_dias === 1 ? ' día' : ' días')) + '</small>' : '') + '</div>' +
      '<div class="pz-dato"><small>Tu precio</small>' + tuyo + (E.ppOk && mediaTiques(p.id) ? '<small>Técnicos: media ' + eur(mediaTiques(p.id).media) + ' (' + mediaTiques(p.id).n + ' tiques)</small>' : '') + '</div>' +
      '<div class="pz-donde"><small>Dónde buscarla</small><div class="filtros">' + proveedoresDe(p).map(function (v) { return enlaceProveedor(v, p); }).join('') + '</div></div>' +
      '<div class="pz-btns"><button type="button" class="btn btn-ghost btn-sm" data-editar-pz="' + p.id + '">' + (p.precio_compra != null ? 'Cambiar' : 'Apuntar precio') + '</button>' +
        (E.ppOk ? '<button type="button" class="btn btn-ghost btn-sm" data-hist-pz="' + p.id + '">Historial</button>' : '') + '</div></div>';
  }
  function tarjetaProveedores() {
    return '<div class="card"><h3 style="font-size:16px">Proveedores</h3>' +
      '<p class="small">Donde se pueda, abre cuenta de profesional con tu NIF: suele salir más barato y, como empresa, normalmente puedes deducirte el IVA (confírmalo con tu gestor).</p>' +
      E.proveedores.map(function (v) {
        return '<div class="pz-prov"><div><a href="' + esc(enlaceSeguro(v.web)) + '" target="_blank" rel="noopener noreferrer"><b>' + esc(v.nombre) + '</b></a> <span class="tagp grey">' + esc(v.para_quien) + '</span></div>' +
          '<small>' + esc(v.vende) + (v.marca ? ' (' + MARCA_PROV[v.marca] + ')' : '') + '</small>' +
          (v.barcelona ? '<small><b>Dónde:</b> ' + esc(v.barcelona) + '</small>' : '') +
          (v.envio ? '<small><b>Envío:</b> ' + esc(v.envio) + '</small>' : '') +
          (v.notas ? '<small>' + esc(v.notas) + '</small>' : '') + '</div>';
      }).join('') + '</div>';
  }
  function vPiezas() {
    var h = '<div class="head"><div><h1>Piezas</h1><p>Lo que cuesta cada pieza y dónde comprarla. «En tiendas» es el último precio de referencia con IVA y cuándo se revisó (en ámbar si hace más de ' + DIAS_PRECIO + ' días). En «Historial» ves todos los precios y lo que le cuesta a cada técnico.</p></div></div>';
    if (!E.pzOk) return h + '<div class="empty">' + ic('wrench') + '<b>El catálogo de piezas aún no está instalado</b><span>Falta aplicar el cambio 007 en la base de datos.</span></div>';
    var aps = [];
    E.piezas.forEach(function (p) { if (aps.indexOf(p.aparato) < 0) aps.push(p.aparato); });
    aps.sort(function (a, b) { return Object.keys(P.APARATOS).indexOf(a) - Object.keys(P.APARATOS).indexOf(b); });
    if (aps.indexOf(E.filtroPz) < 0) E.filtroPz = aps[0];
    var lista = E.piezas.filter(function (p) { return p.aparato === E.filtroPz; }), grupos = {};
    lista.forEach(function (p) { (grupos[p.categoria] = grupos[p.categoria] || []).push(p); });
    var conPrecio = E.piezas.filter(function (p) { return p.precio_compra != null; }).length;
    return h + '<div class="filtros">' + aps.map(function (a) {
        return '<button type="button" class="chip" data-filtro-pz="' + a + '" aria-pressed="' + (a === E.filtroPz) + '">' + esc(P.aparato(a).n) + ' · ' +
          E.piezas.filter(function (p) { return p.aparato === a; }).length + '</button>';
      }).join('') + '</div>' +
      '<div class="pz-buscar"><input id="pz-buscar" type="search" placeholder="Buscar en ' + esc(P.aparato(E.filtroPz).n.toLowerCase()) + '…" aria-label="Buscar pieza">' +
      '<span class="small">' + E.piezas.length + ' piezas · ' + conPrecio + ' con tu precio apuntado</span></div>' +
      Object.keys(CAT_PZ).filter(function (c) { return grupos[c]; }).map(function (c) {
        return '<div class="card" data-pz-grupo><h3 style="font-size:16px">' + CAT_PZ[c] + '</h3>' + grupos[c].map(filaPieza).join('') + '</div>';
      }).join('') + tarjetaProveedores();
  }
  function buscarPieza(e) {
    if (e.target.id !== 'pz-buscar') return;
    var q = e.target.value.trim().toLowerCase();
    raiz.querySelectorAll('[data-pz-fila]').forEach(function (f) { f.hidden = q && f.getAttribute('data-texto').indexOf(q) < 0; });
    raiz.querySelectorAll('[data-pz-grupo]').forEach(function (g) { g.hidden = !g.querySelector('[data-pz-fila]:not([hidden])'); });
  }
  function editarPieza(id) {
    var p = E.piezas.find(function (x) { return x.id === id; });
    if (!p) return;
    var s = P.abrirHoja(P.cabeceraHoja(p.nombre, P.aparato(p.aparato).n + ' · en tiendas ' + rangoEur(p.precio_min, p.precio_max)) +
      '<form id="f-pz" style="display:grid;gap:12px">' +
      '<div class="grid2"><div class="field"><label for="pz-precio">Tu precio de compra (€)</label><input id="pz-precio" type="number" step="0.01" min="0" value="' + (p.precio_compra == null ? '' : esc(p.precio_compra)) + '"></div>' +
      '<div class="field"><label for="pz-prov">Dónde la compras</label><select id="pz-prov"><option value="">—</option>' +
        E.proveedores.map(function (v) { return '<option value="' + v.id + '"' + (v.id === p.proveedor_id ? ' selected' : '') + '>' + esc(v.nombre) + '</option>'; }).join('') + '</select></div></div>' +
      '<div class="field"><label for="pz-plazo">Días que suele tardar en llegar</label><input id="pz-plazo" type="number" min="0" max="60" step="1" value="' + (p.plazo_dias == null ? '' : esc(p.plazo_dias)) + '">' +
        '<span class="hint">0 = se compra el mismo día en Barcelona. Con esto el panel le dice al cliente cuánto suele tardar.</span></div>' +
      '<div class="field"><label for="pz-url">Enlace de la pieza (opcional)</label><input id="pz-url" type="url" maxlength="500" placeholder="https://…" value="' + esc(p.url || '') + '"></div>' +
      '<div class="field"><label for="pz-notas">Notas: referencia, plazo, calidad…</label><textarea id="pz-notas" maxlength="600">' + esc(p.notas || '') + '</textarea></div>' +
      (p.referencia ? '<p class="small"><b>Para dar con la pieza exacta:</b> ' + esc(p.referencia) + '</p>' : '') +
      (p.fuente ? '<p class="small"><b>Precio de referencia:</b> ' + esc(p.fuente) + '</p>' : '') +
      '<button class="btn btn-green btn-block" type="submit">' + ic('check') + 'Guardar</button></form>', 'Precio de la pieza');
    s.querySelector('#f-pz').addEventListener('submit', function (e) {
      e.preventDefault();
      function v(k) { return s.querySelector('#' + k).value.trim(); }
      var url = v('pz-url');
      if (url && !enlaceSeguro(url)) { P.aviso('El enlace tiene que empezar por https://', true); return; }
      P.conBoton(e.target.querySelector('button[type=submit]'), async function () {
        var r = await sb.from('piezas').update({precio_compra: v('pz-precio') === '' ? null : Number(v('pz-precio')),
          proveedor_id: v('pz-prov') ? Number(v('pz-prov')) : null, url: url || null, notas: v('pz-notas') || null,
          plazo_dias: v('pz-plazo') === '' ? null : Math.max(0, Math.min(60, Math.round(Number(v('pz-plazo'))))),
          revisado: new Date().toISOString().slice(0, 10)}).eq('id', id);
        if (r.error) throw r.error;
      }).then(function () { P.cerrarHoja(); P.aviso('Guardado.'); return cargar(); }).catch(function () {});
    });
  }

  // ---------- Historial de precios de las piezas ----------
  var DIAS_PRECIO = 30; // un precio de tienda de hace más días se avisa para revisarlo
  var ORIGEN_PZ = {tienda: 'Precio de tienda', ia: 'ChatGPT en tiendas', compra: 'Tu compra', tique: 'Tique del técnico'};
  function piezaCat(id) { return E.piezas.find(function (p) { return p.id === id; }); }
  function preciosDe(id) { return (E.precios || []).filter(function (h) { return h.pieza_id === id; }); }
  // El último precio de tienda que sabemos (el historial va del más nuevo al más viejo)
  function precioActual(id) {
    var h = preciosDe(id).find(function (x) { return x.origen === 'tienda' || x.origen === 'ia'; });
    if (h) return h;
    var p = piezaCat(id);
    return p && p.precio_min != null ? {importe: p.precio_min, hasta: p.precio_max, fecha: p.revisado, origen: 'tienda'} : null;
  }
  function hoyISO() { return new Date().toLocaleDateString('sv-SE', {timeZone: 'Europe/Madrid'}); }
  function diasDesde(f) { return f ? Math.max(0, Math.round((new Date(hoyISO() + 'T12:00:00') - new Date(String(f).slice(0, 10) + 'T12:00:00')) / 864e5)) : null; }
  function haceDias(f) { var d = diasDesde(f); return d == null ? 'sin fecha' : d === 0 ? 'hoy' : d === 1 ? 'ayer' : 'hace ' + d + ' días'; }
  function diaCorto(f) { return f ? new Date(String(f).slice(0, 10) + 'T12:00:00').toLocaleDateString('es-ES', {day: 'numeric', month: 'short', year: 'numeric'}) : ''; }
  function etiquetaPrecio(h) {
    if (!h) return '<span class="tagp red">Sin precio</span>';
    var d = diasDesde(h.fecha);
    return '<b>' + rangoEur(h.importe, h.hasta) + '</b> <span class="tagp ' + (d == null || d > DIAS_PRECIO ? 'amber' : 'grey') + '" title="' + esc(diaCorto(h.fecha)) + '">' + haceDias(h.fecha) + '</span>';
  }
  // Lo que le cuesta la pieza a cada técnico, según sus tiques
  function tiquesPorTecnico(id) {
    var g = {};
    preciosDe(id).forEach(function (h) {
      if (h.origen !== 'tique' || !h.tecnico_id) return;
      var x = g[h.tecnico_id] = g[h.tecnico_id] || {tecnico_id: h.tecnico_id, n: 0, suma: 0, ultimo: h};
      x.n++; x.suma += Number(h.importe);
    });
    return Object.keys(g).map(function (k) { var x = g[k]; x.media = Math.round(x.suma / x.n * 100) / 100; return x; });
  }
  function mediaTiques(id) {
    var l = preciosDe(id).filter(function (h) { return h.origen === 'tique'; });
    return l.length ? {n: l.length, media: Math.round(l.reduce(function (a, h) { return a + Number(h.importe); }, 0) / l.length * 100) / 100} : null;
  }
  function nombreTec(id) { var t = tec(id); return t ? t.nombre : 'Técnico que ya no está'; }
  function listaOfertas(ofertas, max) {
    return (ofertas || []).slice(0, max || 8).map(function (o) {
      var url = enlaceSeguro(o.url);
      return '<li>' + (url ? '<a href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">' + esc(o.tienda) + '</a>' : esc(o.tienda)) + ': <b>' + eur(o.precio) + '</b>' +
        (o.envio != null ? ' + ' + eur(o.envio) + ' de envío' : '') + (o.calidad === 'original' ? ' · original' : o.calidad === 'compatible' ? ' · compatible' : '') +
        (o.disponible === 'no' ? ' · <span style="color:var(--red)">agotada</span>' : '') + (o.nota ? '<br><span class="small">' + esc(o.nota) + '</span>' : '') + '</li>';
    }).join('');
  }
  // ChatGPT mira el precio de hoy en las tiendas (función "precios"; la misma pieza para el mismo aparato no se repite en el día)
  async function comprobarPrecio(id, modelo, otraVez) {
    var res = await sb.functions.invoke('precios/comprobar', {body: {pieza_id: id, modelo: modelo || '', otra_vez: !!otraVez}});
    if (res.error) {
      var msg = 'El comprobador de precios todavía no está conectado (falta publicar la función «precios» en Supabase).';
      try { var j = await res.error.context.json(); if (j && j.error) msg = j.error; } catch (er) { /* sin detalle */ }
      throw new Error(msg);
    }
    return res.data;
  }
  function recargarPrecios() {
    return sb.from('piezas_precios').select('*').order('fecha', {ascending: false}).order('id', {ascending: false}).limit(3000)
      .then(function (r) { if (!r.error) E.precios = r.data; });
  }
  // Compara el coste que vas a pagar por la pieza con lo que cuesta de verdad
  function comparaCoste(coste, min, max) {
    if (!(min > 0) || !(coste > 0)) return '';
    if (coste + 0.5 < min) {
      return '<div class="pending">' + ic('alert') + '<div><b>Tu coste (' + eur(coste) + ') es más bajo que la tienda más barata (' + eur(min) + ')</b>' +
        '<small>El técnico no la encontrará a ese precio y te pedirá permiso para pagar más. Pon el precio real y, si hace falta, sube el precio al cliente.</small>' +
        '<button type="button" class="btn btn-ghost btn-sm" data-poner-coste="' + min + '">Poner ' + eur(min) + '</button></div></div>';
    }
    if (coste > max * 1.15 + 1) {
      return '<div class="pending">' + ic('alert') + '<div><b>Tu coste (' + eur(coste) + ') es más alto que lo que cuesta en tiendas (' + rangoEur(min, max) + ')</b>' +
        '<small>Le estarías pagando la pieza de más al técnico. Como mucho, lo que cuesta en la tienda más cara.</small>' +
        '<button type="button" class="btn btn-ghost btn-sm" data-poner-coste="' + max + '">Poner ' + eur(max) + '</button></div></div>';
    }
    return '<p class="small" style="color:var(--green-ink)"><b>✓ Tu coste (' + eur(coste) + ') encaja con el precio real.</b></p>';
  }

  // Historial de una pieza: lo que cuesta hoy, lo que le cuesta a cada técnico y todo lo apuntado
  function historialPieza(id) {
    var p = piezaCat(id);
    if (!p) return;
    var s = P.abrirHoja(P.cabeceraHoja(p.nombre, P.aparato(p.aparato).n + ' · historial de precios') + '<div id="hp" style="display:grid;gap:14px"></div>', 'Historial de precios');
    var res = null, buscando = false;
    function pintarH() {
      var ref = precioActual(id), tq = tiquesPorTecnico(id), todos = preciosDe(id), refMin = ref ? Number(ref.importe) : 0;
      var h = '<div class="blk"><h4>Precio de hoy</h4><p>' + etiquetaPrecio(ref) + (ref && ref.origen ? ' <span class="small">· ' + esc(ORIGEN_PZ[ref.origen] || '') + (ref.nota ? ': ' + esc(ref.nota) : '') + '</span>' : '') + '</p>';
      if (buscando) h += '<p class="small">ChatGPT está mirando el precio de hoy en las tiendas…</p>';
      if (res && res.error) h += '<p class="small" style="color:var(--red)">' + esc(res.error) + '</p>';
      if (res && res.aviso) h += '<p class="small">' + esc(res.aviso) + (res.resumen ? ' ChatGPT dice: «' + esc(res.resumen) + '»' : '') + '</p>';
      if (res && res.ofertas && res.ofertas.length) {
        h += '<div class="real"><b>ChatGPT ha encontrado ' + rangoEur(res.min, res.max) + '</b>' + (res.resumen ? '<p class="small">' + esc(res.resumen) + '</p>' : '') +
          '<ul>' + listaOfertas(res.ofertas) + '</ul><p class="small">Abre los enlaces para comprobarlo. Si te cuadra, ponlo como precio de referencia.</p>' +
          '<button type="button" class="btn btn-ghost btn-sm" data-hp-ref>' + ic('check') + 'Poner ' + rangoEur(res.min, res.max) + ' como precio de referencia</button></div>';
      }
      h += '<div class="acciones"><button type="button" class="btn btn-ghost btn-sm" data-hp-buscar>' + ic('search') + 'Comprobar ahora con ChatGPT</button></div></div>';
      h += '<div class="blk"><h4>Lo que le cuesta a cada técnico</h4>' + (tq.length ? '<dl class="kv">' + tq.map(function (x) {
        var dif = refMin ? Math.round((x.media / refMin - 1) * 100) : null;
        return '<dt>' + esc(nombreTec(x.tecnico_id)) + '</dt><dd>' + x.n + (x.n === 1 ? ' compra' : ' compras') + ' · última ' + eur(x.ultimo.importe) + ' (' + diaCorto(x.ultimo.fecha) + ') · media <b>' + eur(x.media) + '</b>' +
          (dif != null && Math.abs(dif) >= 5 ? ' <span class="tagp ' + (dif > 15 ? 'amber' : 'grey') + '">' + (dif > 0 ? '+' : '') + dif + ' % sobre la tienda</span>' : '') + '</dd>';
      }).join('') + '</dl>' : '<p class="small">Aún ningún técnico ha cerrado un trabajo con esta pieza. Cuando lo hagan, aquí verás lo que les costó según su tique.</p>') + '</div>';
      h += '<div class="blk"><h4>Apuntar un precio que has visto</h4><div class="grid2"><div class="field"><label for="hp-imp">Precio (con IVA)</label><input id="hp-imp" type="number" step="0.01" min="0.5"></div>' +
        '<div class="field"><label for="hp-hasta">Hasta <span class="small">(si es un rango)</span></label><input id="hp-hasta" type="number" step="0.01" min="0.5"></div></div>' +
        '<div class="grid2"><div class="field"><label for="hp-donde">Dónde</label><input id="hp-donde" maxlength="80" placeholder="Tienda o web"></div>' +
        '<div class="field"><label for="hp-url">Enlace <span class="small">(opcional)</span></label><input id="hp-url" type="url" maxlength="500" placeholder="https://…"></div></div>' +
        '<button type="button" class="btn btn-ghost btn-sm" data-hp-apuntar>' + ic('plus') + 'Apuntar y ponerlo de referencia</button></div>';
      h += '<div class="blk"><h4>Todo el historial (' + todos.length + ')</h4>' + (todos.length ? todos.slice(0, 80).map(function (x) {
        var url = enlaceSeguro(x.url);
        return '<div class="hp-fila"><span>' + diaCorto(x.fecha) + '</span><span><b>' + rangoEur(x.importe, x.hasta) + '</b> · ' + esc(ORIGEN_PZ[x.origen] || x.origen) +
          (x.tecnico_id ? ' · ' + esc(nombreTec(x.tecnico_id)) + (x.trabajo_id ? ' (#' + x.trabajo_id + ')' : '') : '') +
          (x.donde ? ' · ' + (url ? '<a href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">' + esc(x.donde) + '</a>' : esc(x.donde)) : '') +
          (x.modelo ? ' · para ' + esc(x.modelo) : '') + (x.ofertas && x.ofertas.length ? ' · ' + x.ofertas.length + ' tiendas' : '') +
          (x.nota && x.origen !== 'ia' ? '<br><span class="small">' + esc(x.nota) + '</span>' : '') +
          (x.ofertas && x.ofertas.length ? '<ul class="small">' + listaOfertas(x.ofertas, 6) + '</ul>' : '') + '</span></div>';
      }).join('') : '<p class="small">Sin precios todavía.</p>') + '</div>';
      s.querySelector('#hp').innerHTML = h;
    }
    s.querySelector('#hp').addEventListener('click', function (e) {
      var b;
      if (e.target.closest('[data-hp-buscar]')) {
        if (buscando) return;
        buscando = true; res = null; pintarH();
        comprobarPrecio(id, '', true).then(function (r) { res = r; return recargarPrecios(); })
          .catch(function (er) { res = {error: er.message}; }).then(function () { buscando = false; pintarH(); });
        return;
      }
      if ((b = e.target.closest('[data-hp-ref]')) && res && res.ofertas) {
        P.conBoton(b, async function () {
          var r = await sb.from('piezas').update({precio_min: res.min, precio_max: res.max, revisado: hoyISO(),
            fuente: 'ChatGPT en ' + res.ofertas.length + ' tiendas, ' + diaCorto(hoyISO())}).eq('id', id);
          if (r.error) throw r.error;
        }).then(function () { P.aviso('Precio de referencia actualizado.'); return cargar(); }).then(function () { res = null; pintarH(); }).catch(function () {});
        return;
      }
      if ((b = e.target.closest('[data-hp-apuntar]'))) {
        var imp = Number(s.querySelector('#hp-imp').value), hasta = Number(s.querySelector('#hp-hasta').value) || null;
        var donde = s.querySelector('#hp-donde').value.trim(), url = s.querySelector('#hp-url').value.trim();
        if (!(imp >= 0.5)) { P.aviso('Pon el precio.', true); return; }
        if (hasta != null && hasta < imp) { P.aviso('«Hasta» tiene que ser mayor que el precio.', true); return; }
        if (donde.length < 2) { P.aviso('Di dónde lo has visto.', true); return; }
        if (url && !/^https:\/\//i.test(url)) { P.aviso('El enlace tiene que empezar por https://', true); return; }
        P.conBoton(b, async function () {
          var r = await sb.from('piezas_precios').insert({pieza_id: id, importe: imp, hasta: hasta && hasta > imp ? hasta : null, origen: 'tienda', donde: donde, url: url || null});
          if (r.error) throw r.error;
          r = await sb.from('piezas').update({precio_min: imp, precio_max: hasta || imp, revisado: hoyISO(), fuente: donde + ' (apuntado a mano)'}).eq('id', id);
          if (r.error) throw r.error;
        }).then(function () { P.aviso('Precio apuntado.'); return cargar(); }).then(pintarH).catch(function () {});
      }
    });
    pintarH();
  }

  // Averías de la tarifa con el precio de la pieza viejo o que no encaja con lo que cuesta de verdad
  function avisosPrecios() {
    if (!E.ppOk) return '';
    var viejos = [], fuera = [], sinPieza = [];
    E.tarifa.forEach(function (x) {
      if (!x.activa) return;
      [['pieza_id', 'pieza_txt', 'pieza_coste'], ['alt_pieza_id', 'alt_pieza_txt', 'alt_pieza_coste']].forEach(function (c) {
        if (!P.llevaPieza(x[c[1]] || '') || (c[0] === 'alt_pieza_id' && !x.alt_precio)) return;
        if (!x[c[0]]) { sinPieza.push(x); return; }
        var h = precioActual(x[c[0]]);
        if (!h || diasDesde(h.fecha) > DIAS_PRECIO) { viejos.push({x: x, id: x[c[0]], h: h}); return; }
        var coste = Number(x[c[2]]), min = Number(h.importe), max = Number(h.hasta || h.importe);
        if (coste + 0.5 < min || coste > max * 1.15 + 1) fuera.push({x: x, campo: c[2], coste: coste, min: min, max: max});
      });
    });
    if (!viejos.length && !fuera.length && !sinPieza.length) return '';
    var fila = function (izq, btn) { return '<div style="display:flex;justify-content:space-between;gap:10px;align-items:center;font-size:13.5px;padding:8px 0;border-top:1px solid var(--line)"><span>' + izq + '</span>' + btn + '</div>'; };
    return '<div class="card"><h3 style="font-size:16px">Precios de las piezas de tu tarifa</h3><p class="small">El coste de la pieza de cada avería tiene que ser el precio real de hoy: es lo que le pagas al técnico por ella. Los precios de tienda de hace más de ' + DIAS_PRECIO + ' días se avisan para revisarlos.</p>' +
      fuera.map(function (a) {
        return fila('<b>' + esc(P.aparato(a.x.aparato).n) + ' · ' + esc(a.x.nombre) + '</b><br><span class="small">Tu coste: ' + eur(a.coste) + ' · en tiendas: ' + rangoEur(a.min, a.max) + (a.coste < a.min ? ' (más barato que la tienda más barata)' : ' (más caro que en tiendas)') + '</span>',
          '<button type="button" class="btn btn-ghost btn-sm" data-coste-taf="' + a.x.id + '" data-campo="' + a.campo + '" data-valor="' + (a.coste < a.min ? a.min : a.max) + '">Poner ' + eur(a.coste < a.min ? a.min : a.max) + '</button>');
      }).join('') +
      viejos.map(function (a) {
        return fila('<b>' + esc(P.aparato(a.x.aparato).n) + ' · ' + esc(a.x.nombre) + '</b><br><span class="small">Precio de la pieza: ' + (a.h ? rangoEur(a.h.importe, a.h.hasta) + ', ' + haceDias(a.h.fecha) : 'sin precio') + '</span>',
          '<button type="button" class="btn btn-ghost btn-sm" data-hist-pz="' + a.id + '">Comprobar</button>');
      }).join('') +
      sinPieza.map(function (x) {
        return fila('<b>' + esc(P.aparato(x.aparato).n) + ' · ' + esc(x.nombre) + '</b><br><span class="small">No está enlazada con ninguna pieza del catálogo: no se puede comprobar su precio.</span>',
          '<button type="button" class="btn btn-ghost btn-sm" data-ir="tarifa">Enlazar</button>');
      }).join('') + '</div>';
  }

  function nuevaAveria() {
    var s = P.abrirHoja(P.cabeceraHoja('Añadir avería a la tarifa') +
      '<form id="f-taf" style="display:grid;gap:12px"><div class="field"><label for="ta-ap">Aparato</label><select id="ta-ap" required>' + Object.keys(P.APARATOS).map(function (k) { return '<option value="' + k + '">' + P.APARATOS[k].n + '</option>'; }).join('') + '</select></div>' +
      '<div class="field"><label for="ta-n">Nombre corto</label><input id="ta-n" required maxlength="80" placeholder="Ej.: Bomba de desagüe averiada"></div>' +
      '<div class="field"><label for="ta-d">Diagnóstico (lo verán el cliente y el técnico)</label><textarea id="ta-d" required maxlength="600"></textarea></div>' +
      '<div class="grid2"><div class="field"><label for="ta-p">Precio cerrado (IVA incl.)</label><input id="ta-p" type="number" step="0.01" min="1" required></div><div class="field"><label for="ta-t">Tiempo</label><input id="ta-t" maxlength="40" placeholder="45 min"></div></div>' +
      '<div class="grid2"><div class="field"><label for="ta-pz">Pieza</label><input id="ta-pz" maxlength="120"></div><div class="field"><label for="ta-pc">Coste pieza</label><input id="ta-pc" type="number" step="0.01" min="0" value="0"></div></div>' +
      '<label class="check"><input type="checkbox" id="ta-dos"><span><b>Con dos opciones</b> (p. ej. compatible u original). El precio y la pieza de arriba son la opción 1.</span></label>' +
      '<div id="ta-alt" style="display:none;gap:12px"><div class="grid2"><div class="field"><label for="ta-op">Nombre de la opción 1</label><input id="ta-op" maxlength="80" placeholder="Pantalla compatible de calidad"></div>' +
      '<div class="field"><label for="ta-aop">Nombre de la opción 2</label><input id="ta-aop" maxlength="80" placeholder="Pantalla original de la marca"></div></div>' +
      '<div class="grid2"><div class="field"><label for="ta-ap2">Precio opción 2 (IVA incl.)</label><input id="ta-ap2" type="number" step="0.01" min="1"></div><div class="field"><label for="ta-apz">Pieza opción 2</label><input id="ta-apz" maxlength="120"></div></div>' +
      '<div class="grid2"><div class="field"><label for="ta-apc">Coste pieza 2</label><input id="ta-apc" type="number" step="0.01" min="0" value="0"></div><div></div></div></div>' +
      '<button class="btn btn-green btn-block" type="submit">' + ic('plus') + 'Añadir</button></form>', 'Añadir avería');
    var taDos = s.querySelector('#ta-dos');
    taDos.addEventListener('change', function () {
      s.querySelector('#ta-alt').style.display = taDos.checked ? 'grid' : 'none';
      ['ta-op', 'ta-aop', 'ta-ap2'].forEach(function (id) { s.querySelector('#' + id).required = taDos.checked; });
    });
    s.querySelector('#f-taf').addEventListener('submit', function (e) {
      e.preventDefault();
      function v(id) { return s.querySelector('#' + id).value.trim(); }
      P.conBoton(e.target.querySelector('button[type=submit]'), async function () {
        var fila = {aparato: v('ta-ap'), nombre: v('ta-n'), diagnostico: v('ta-d'), precio: Number(v('ta-p')), tiempo: v('ta-t') || null, pieza_txt: v('ta-pz') || null, pieza_coste: Number(v('ta-pc') || 0)};
        if (taDos.checked) Object.assign(fila, {opcion: v('ta-op'), alt_opcion: v('ta-aop'), alt_precio: Number(v('ta-ap2')), alt_pieza_txt: v('ta-apz') || null, alt_pieza_coste: Number(v('ta-apc') || 0)});
        var r = await sb.from('tarifa').insert(fila);
        if (r.error) throw r.error;
      }).then(function () { P.cerrarHoja(); P.aviso('Avería añadida.'); cargar(); }).catch(function () {});
    });
  }

  // ---------- Clics del panel ----------
  function clicMain(e) {
    var b;
    if ((b = e.target.closest('[data-ir]'))) { E.sec = b.getAttribute('data-ir'); if (E.sec === 'trabajos') E.filtro = 'activos'; pintar(); return; }
    if (e.target.closest('[data-nuevo]')) { formTrabajo(null); return; }
    if ((b = e.target.closest('[data-filtro]'))) { E.filtro = b.getAttribute('data-filtro'); pintar(); return; }
    if ((b = e.target.closest('[data-filtro-wa]'))) { E.filtroWa = b.getAttribute('data-filtro-wa'); pintar(); return; }
    if ((b = e.target.closest('[data-filtro-pz]'))) { E.filtroPz = b.getAttribute('data-filtro-pz'); pintar(); return; }
    if ((b = e.target.closest('[data-editar-pz]'))) { editarPieza(Number(b.getAttribute('data-editar-pz'))); return; }
    if ((b = e.target.closest('[data-hist-pz]'))) { historialPieza(Number(b.getAttribute('data-hist-pz'))); return; }
    if ((b = e.target.closest('[data-entrada]'))) { verEntrada(Number(b.getAttribute('data-entrada'))); return; }
    if ((b = e.target.closest('[data-trabajo]')) && b.getAttribute('data-trabajo')) { verTrabajo(Number(b.getAttribute('data-trabajo'))); return; }
    if ((b = e.target.closest('[data-copiar]'))) { copiar(b.getAttribute('data-copiar')); return; }
    if ((b = e.target.closest('[data-prueba]'))) { P.enlaceTemporal('pruebas', b.getAttribute('data-prueba')).then(function (u) { if (u) window.open(u, '_blank', 'noopener'); else P.aviso('No se ha podido abrir la prueba.', true); }); return; }
    if ((b = e.target.closest('[data-tec]'))) {
      var est = b.getAttribute('data-est');
      if (est === 'suspendido' && !window.confirm('¿Poner en pausa a este técnico? Dejará de ver trabajos nuevos.')) return;
      P.conBoton(b, async function () {
        var r = await sb.rpc('admin_estado_tecnico', {p_tecnico: b.getAttribute('data-tec'), p_estado: est});
        if (r.error) throw r.error;
      }).then(function () { P.aviso(est === 'aprobado' ? 'Técnico aprobado. Avísale por WhatsApp: ya puede ver trabajos.' : 'Técnico en pausa.'); cargar(); }).catch(function () {});
      return;
    }
    if ((b = e.target.closest('[data-enviar-cambio]'))) {
      var id = Number(b.getAttribute('data-enviar-cambio')), precio = Number(raiz.querySelector('#cp-' + id).value);
      if (!precio || precio <= 0) { P.aviso('Pon el precio nuevo.', true); return; }
      P.conBoton(b, async function () {
        var r = await sb.from('cambios').update({precio_nuevo: precio, estado: 'enviado_cliente'}).eq('id', id);
        if (r.error) throw r.error;
      }).then(function () {
        return cargar().then(function () {
          var c = E.cambios.find(function (x) { return x.id === id; }), t = trabajo(c.trabajo_id), pv = E.privado[t.id] || {};
          var s = P.abrirHoja(P.cabeceraHoja('Precio nuevo listo', 'Ahora avisa al cliente') +
            '<div class="okbox">' + ic('check') + '<div><b>El cliente ya lo ve en su ficha: ' + eur(precio) + '</b><small>Mándale el enlace para que lo acepte o no. El técnico lo verá aquí al momento.</small></div></div>' +
            botonesFicha(t, pv, 'cambio') + '<button type="button" class="btn btn-ghost btn-block" data-cerrar>Cerrar</button>', 'Precio nuevo enviado');
          s.addEventListener('click', function (ev) { var cp = ev.target.closest('[data-copiar]'); if (cp) copiar(cp.getAttribute('data-copiar')); });
        });
      }).catch(function () {});
      return;
    }
    if ((b = e.target.closest('[data-descartar-cambio]'))) {
      if (!window.confirm('¿Descartar la propuesta y mantener el diagnóstico original?')) return;
      P.conBoton(b, async function () {
        var r = await sb.from('cambios').update({estado: 'descartado'}).eq('id', Number(b.getAttribute('data-descartar-cambio')));
        if (r.error) throw r.error;
      }).then(function () { P.aviso('Descartado.'); cargar(); }).catch(function () {});
      return;
    }
    if ((b = e.target.closest('[data-pagar]'))) {
      P.conBoton(b, async function () {
        var r = await sb.from('pagos').update({estado: 'pagado', pagado: new Date().toISOString()}).eq('id', Number(b.getAttribute('data-pagar')));
        if (r.error) throw r.error;
      }).then(function () { P.aviso('Marcado como pagado.'); cargar(); }).catch(function () {});
      return;
    }
    if ((b = e.target.closest('[data-guardar-cobro]'))) {
      var iban = document.getElementById('aj-iban').value.replace(/\s+/g, '').toUpperCase();
      if (iban && !ibanValido(iban)) { P.aviso('Ese IBAN no parece correcto. Revísalo.', true); return; }
      var datosAj = {iban: iban ? iban.replace(/(.{4})/g, '$1 ').trim() : null, iban_titular: document.getElementById('aj-titular').value.trim() || null, pago_online: document.getElementById('aj-online').checked};
      if (datosAj.pago_online && !window.confirm('¿Ya has puesto las claves de Stripe en Supabase y creado el webhook? Si no, el botón de pagar le dará un aviso de error al cliente.')) return;
      P.conBoton(b, async function () {
        var r = await sb.from('ajustes').update(datosAj).eq('id', E.aj.id);
        if (r.error) throw r.error;
      }).then(function () { P.aviso('Guardado.'); cargar(); }).catch(function () {});
      return;
    }
    if ((b = e.target.closest('[data-coste-taf]'))) {
      var cambioTaf = {}; cambioTaf[b.getAttribute('data-campo')] = Number(b.getAttribute('data-valor'));
      P.conBoton(b, async function () {
        var r = await sb.from('tarifa').update(cambioTaf).eq('id', Number(b.getAttribute('data-coste-taf')));
        if (r.error) throw r.error;
      }).then(function () { P.aviso('Coste de la pieza actualizado en la tarifa. Revisa si quieres cambiar el precio al cliente.'); cargar(); }).catch(function () {});
      return;
    }
    if (e.target.closest('[data-nueva-averia]')) { nuevaAveria(); return; }
    if ((b = e.target.closest('[data-guardar-taf]'))) {
      var fila = b.closest('[data-taf]'), datos = {};
      fila.querySelectorAll('[data-k]').forEach(function (i) { datos[i.getAttribute('data-k')] = i.hasAttribute('data-num') ? (i.value === '' ? null : Number(i.value)) : i.type === 'number' ? Number(i.value) : i.value.trim(); });
      P.conBoton(b, async function () {
        var r = await sb.from('tarifa').update(datos).eq('id', Number(b.getAttribute('data-guardar-taf')));
        if (r.error) throw r.error;
      }).then(function () { P.aviso('Tarifa guardada.'); cargar(); }).catch(function () {});
      return;
    }
    if ((b = e.target.closest('[data-activa-taf]'))) {
      var x = tarifa(Number(b.getAttribute('data-activa-taf')));
      P.conBoton(b, async function () {
        var r = await sb.from('tarifa').update({activa: !x.activa}).eq('id', x.id);
        if (r.error) throw r.error;
      }).then(function () { cargar(); }).catch(function () {});
    }
  }
  function cambioMain(e) {
    var i = e.target;
    if (i.matches('[data-cp]')) { var id = i.getAttribute('data-cp'); raiz.querySelector('#cc-' + id).textContent = Number(i.value) ? eur(P.cobroTecnico(Number(i.value), E.aj)) + ' + IVA' : '—'; }
    if (i.matches('[data-k="precio"]')) { var f = i.closest('[data-taf]'); f.querySelector('[data-cobra]').textContent = eur(P.cobroTecnico(Number(i.value), E.aj)); }
    if (i.matches('[data-k="precio"], [data-k="pieza_coste"]')) {
      var fn = i.closest('[data-taf]');
      fn.querySelector('[data-neto]').textContent = netoTecnico(fn.querySelector('[data-k="precio"]').value, fn.querySelector('[data-k="pieza_coste"]').value);
    }
    if (i.matches('[data-k="alt_precio"]')) { var f2 = i.closest('[data-taf]'); f2.querySelector('[data-cobra-alt]').textContent = eur(P.cobroTecnico(Number(i.value), E.aj)); }
  }
})();
