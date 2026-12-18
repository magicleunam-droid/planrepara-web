/* Plan Repara · código común de las apps (técnicos, panel y ficha del cliente).
   La clave de abajo es la PÚBLICA de Supabase: está pensada para ir en el navegador.
   La seguridad no depende de ella sino de las reglas de la base de datos. */
(function () {
  'use strict';

  var SUPABASE_URL = 'https://ojkpgnbclmmhwtaehmim.supabase.co';
  var SUPABASE_KEY = 'sb_publishable_LF1D_qNDnnixXDpaLL2BzQ_ZyRffX4p';

  // Antes de que Supabase lea el enlace del email, miramos qué tipo de enlace es o si trae un error.
  var hash = new URLSearchParams(location.hash.replace(/^#/, ''));
  var query = new URLSearchParams(location.search);
  var vieneDeRecuperacion = hash.get('type') === 'recovery';
  var errorEnlace = hash.get('error_description') || query.get('error_description');
  if (errorEnlace && history.replaceState) history.replaceState(null, '', location.pathname);

  var sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: {persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'implicit'}
  });

  var ZONAS = ['Ciutat Vella', 'Eixample', 'Sants-Montjuïc', 'Les Corts', 'Sarrià-Sant Gervasi', 'Gràcia',
    'Horta-Guinardó', 'Nou Barris', 'Sant Andreu', 'Sant Martí', "L'Hospitalet", 'Badalona'];
  var APARATOS = {
    lavadora: {n: 'Lavadora', i: 'washer'}, secadora: {n: 'Secadora', i: 'washer'},
    lavavajillas: {n: 'Lavavajillas', i: 'dish'}, frigorifico: {n: 'Frigorífico', i: 'fridge'},
    horno: {n: 'Horno', i: 'oven'}, placa: {n: 'Placa', i: 'hob'}, microondas: {n: 'Microondas', i: 'micro'},
    campana: {n: 'Campana', i: 'hood'}, movil: {n: 'Móvil', i: 'mobile'}
  };
  var DIAS = [['L', 'Lun'], ['M', 'Mar'], ['X', 'Mié'], ['J', 'Jue'], ['V', 'Vie'], ['S', 'Sáb'], ['D', 'Dom']];
  var WHATSAPP_PR = '34747748812';

  var SPRITE = '<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>' +
    '<symbol id="logo" viewBox="0 0 64 64"><path d="M16 9H42A12 12 0 0 1 54 21V37A12 12 0 0 1 42 49H25L14 58L15 49A11 11 0 0 1 4 38V21A12 12 0 0 1 16 9Z" fill="#fff" stroke="#03A03D" stroke-width="4.5" stroke-linejoin="round"/><g transform="translate(13 15) scale(1.22)"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.940 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" fill="#02203C" stroke="#02203C" stroke-width="1.7" stroke-linejoin="round"/></g><circle cx="51" cy="13" r="11" fill="#03A03D" stroke="#fff" stroke-width="3.5"/><path d="M45.6 13.3l3.7 3.7 7-7.2" fill="none" stroke="#fff" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></symbol>' +
    '<symbol id="i-washer" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="4.5" y="2.5" width="15" height="19" rx="2.5"/><path d="M4.5 7h15M8 4.8h.01M10.5 4.8h.01"/><circle cx="12" cy="14.3" r="4.2"/></g></symbol>' +
    '<symbol id="i-dish" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="4.5" y="2.5" width="15" height="19" rx="2.5"/><path d="M4.5 7h15M8.5 11v6.5M12 11v6.5M15.5 11v6.5"/></g></symbol>' +
    '<symbol id="i-fridge" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="2" width="12" height="20" rx="2.5"/><path d="M6 9.5h12M9 4.8v2.2M9 12.5v4"/></g></symbol>' +
    '<symbol id="i-oven" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3.5" width="18" height="17" rx="2.5"/><path d="M3 8h18M6.5 5.8h.01M9.5 5.8h.01"/><rect x="6" y="10.5" width="12" height="7" rx="1"/></g></symbol>' +
    '<symbol id="i-hob" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="5" width="19" height="14" rx="2.5"/><circle cx="8" cy="10" r="2.2"/><circle cx="16" cy="10" r="2.2"/><circle cx="8" cy="15.5" r="1.4"/><circle cx="16" cy="15.5" r="1.4"/></g></symbol>' +
    '<symbol id="i-micro" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="5" width="19" height="14" rx="2.5"/><rect x="5" y="8" width="10" height="8" rx="1"/><path d="M18 9h.01M18 12h.01M18 15h.01"/></g></symbol>' +
    '<symbol id="i-hood" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M9 3h6v6l5 6H4l5-6z"/><path d="M4 15h16v3H4zM8 18v2M16 18v2"/></g></symbol>' +
    '<symbol id="i-mobile" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="2.5" width="12" height="19" rx="2.5"/><path d="M10.5 18.5h3"/></g></symbol>' +
    '<symbol id="i-check" viewBox="0 0 24 24"><path d="M5 12.5l4.2 4.2L19 7" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></symbol>' +
    '<symbol id="i-x" viewBox="0 0 24 24"><path d="M7 7l10 10M17 7L7 17" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></symbol>' +
    '<symbol id="i-clock" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></g></symbol>' +
    '<symbol id="i-pin" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/></g></symbol>' +
    '<symbol id="i-cal" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/></g></symbol>' +
    '<symbol id="i-euro" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M17.5 6.5A7 7 0 1 0 17.5 17.5"/><path d="M4 10.5h9M4 13.5h9"/></g></symbol>' +
    '<symbol id="i-user" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 21c1.2-4 4.3-6 8-6s6.8 2 8 6"/></g></symbol>' +
    '<symbol id="i-users" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.9-3.4 3.4-5.2 6.5-5.2s5.6 1.8 6.5 5.2M16 4.8a3.5 3.5 0 0 1 0 6.6M18 14.9c1.7.7 2.9 2.4 3.5 5.1"/></g></symbol>' +
    '<symbol id="i-inbox" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 13.5l2.6-7.2A2 2 0 0 1 8 5h8a2 2 0 0 1 1.9 1.3l2.6 7.2V18a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/><path d="M3.5 13.5h4.5l1.5 2.5h5l1.5-2.5h4.5"/></g></symbol>' +
    '<symbol id="i-phonecall" viewBox="0 0 24 24"><path d="M6.6 3.5h2.6l1.5 4-2 1.4a11 11 0 0 0 6.4 6.4l1.4-2 4 1.5v2.6a2 2 0 0 1-2.2 2A16.5 16.5 0 0 1 4.6 5.7a2 2 0 0 1 2-2.2z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></symbol>' +
    '<symbol id="i-nav" viewBox="0 0 24 24"><path d="M20 4L3.5 10.8l7 2.7 2.7 7z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></symbol>' +
    '<symbol id="i-camera" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h3l1.6-2.5h6.8L17 8h3v11H4z"/><circle cx="12" cy="13.2" r="3.3"/></g></symbol>' +
    '<symbol id="i-video" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="6" width="13" height="12" rx="2.5"/><path d="M15.5 10.5l6-3.5v10l-6-3.5"/></g></symbol>' +
    '<symbol id="i-lock" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/></g></symbol>' +
    '<symbol id="i-wrench" viewBox="0 0 24 24"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></symbol>' +
    '<symbol id="i-alert" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3.5l9.5 16.5h-19z"/><path d="M12 10v4.5M12 17.3v.01"/></g></symbol>' +
    '<symbol id="i-doc" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 12h6M9 16h6"/></g></symbol>' +
    '<symbol id="i-eye" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/></g></symbol>' +
    '<symbol id="i-eyeoff" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4l16 16M10.6 6A9.7 9.7 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a17 17 0 0 1-3 3.8M6.6 7.2A16.7 16.7 0 0 0 2.5 12S6 18.5 12 18.5a9 9 0 0 0 4-.9M9.9 10A3 3 0 0 0 14 14.1"/></g></symbol>' +
    '<symbol id="i-mail" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5.5" width="18" height="13" rx="2.5"/><path d="M3.5 7l8.5 6 8.5-6"/></g></symbol>' +
    '<symbol id="i-key" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="14" r="4.5"/><path d="M11.2 10.8L20 2M16.5 5.5l2.5 2.5M14 8l2 2"/></g></symbol>' +
    '<symbol id="i-logout" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4.5H6.5a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2H14M10 12h10.5M17 8.5l3.5 3.5-3.5 3.5"/></g></symbol>' +
    '<symbol id="i-trash" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13M10 11v5.5M14 11v5.5"/></g></symbol>' +
    '<symbol id="i-plus" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></symbol>' +
    '<symbol id="i-refresh" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20 11a8 8 0 0 0-14.3-4.6L4 8.5M4 4v4.5h4.5M4 13a8 8 0 0 0 14.3 4.6L20 15.5M20 20v-4.5h-4.5"/></g></symbol>' +
    '<symbol id="i-copy" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="8" y="8" width="12.5" height="12.5" rx="2.5"/><path d="M16 8V5.5A2 2 0 0 0 14 3.5H5.5a2 2 0 0 0-2 2V14a2 2 0 0 0 2 2H8"/></g></symbol>' +
    '<symbol id="i-wa" viewBox="0 0 24 24"><path d="M12 2.5a9.5 9.5 0 0 0-8.2 14.3L2.5 21.5l4.8-1.3A9.5 9.5 0 1 0 12 2.5zm5.3 13.3c-.2.6-1.3 1.2-1.8 1.2-.5.1-1 .2-3.3-.7-2.8-1.1-4.5-3.9-4.7-4.1-.1-.2-1.1-1.5-1.1-2.9s.7-2 1-2.3c.2-.3.5-.3.7-.3h.5c.2 0 .4 0 .6.4l.9 2.1c.1.2.1.4 0 .6l-.4.6-.4.4c-.1.2-.3.3-.1.6.2.3.8 1.3 1.7 2.1 1.2 1 2.1 1.3 2.4 1.5.3.1.5.1.6-.1l.9-1c.2-.3.4-.2.6-.1l2 .9c.3.2.5.2.5.4.1.1.1.7-.1 1.3z" fill="currentColor"/></symbol>' +
    '<symbol id="i-shield" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l7.5 3v5.5c0 4.6-3.2 8.3-7.5 9.5-4.3-1.2-7.5-4.9-7.5-9.5V6z"/><path d="M8.8 12.2l2.3 2.3 4.2-4.4"/></g></symbol>' +
    '<symbol id="i-list" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M9 6.5h11M9 12h11M9 17.5h11M4.5 6.5h.01M4.5 12h.01M4.5 17.5h.01"/></g></symbol>' +
    '<symbol id="i-menu" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></g></symbol>' +
    '<symbol id="i-swap" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h14l-3.5-3.5M20 16H6l3.5 3.5"/></g></symbol>' +
    '<symbol id="i-home" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 11L12 4l8.5 7M6 9.5V20h12V9.5"/></g></symbol>' +
    '<symbol id="i-share" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M8.5 9.5H7A1.5 1.5 0 0 0 5.5 11v8.5A1.5 1.5 0 0 0 7 21h10a1.5 1.5 0 0 0 1.5-1.5V11A1.5 1.5 0 0 0 17 9.5h-1.5"/><path d="M12 3v11.5M8.5 6.5L12 3l3.5 3.5"/></g></symbol>' +
    '<symbol id="i-addsq" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="M12 8v8M8 12h8"/></g></symbol>' +
    '<symbol id="i-dots" viewBox="0 0 24 24"><g fill="currentColor"><circle cx="12" cy="5.5" r="1.9"/><circle cx="12" cy="12" r="1.9"/><circle cx="12" cy="18.5" r="1.9"/></g></symbol>' +
    '</defs></svg>';

  function iniciarPagina() {
    document.body.insertAdjacentHTML('afterbegin', SPRITE +
      '<div class="overlay" id="pr-overlay"></div>' +
      '<div class="sheet" id="pr-sheet" role="dialog" aria-modal="true" aria-label="Detalle"></div>' +
      '<div class="toast" id="pr-toast" role="status" aria-live="polite"><svg aria-hidden="true"><use href="#i-check"/></svg><span id="pr-toast-txt"></span></div>');
    document.getElementById('pr-overlay').addEventListener('click', cerrarHoja);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') cerrarHoja(); });
    document.getElementById('pr-sheet').addEventListener('click', function (e) {
      if (e.target.closest('[data-cerrar]')) cerrarHoja();
    });
  }

  // ---------- Utilidades ----------
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c];
    });
  }
  function eur(n) {
    if (n == null || n === '' || isNaN(n)) return '—';
    return Number(n).toLocaleString('es-ES', {minimumFractionDigits: 2, maximumFractionDigits: 2}) + ' €';
  }
  function ic(id) { return '<svg aria-hidden="true"><use href="#i-' + id + '"/></svg>'; }
  function aparato(id) { return APARATOS[id] || {n: id ? id.charAt(0).toUpperCase() + id.slice(1) : 'Aparato', i: 'wrench'}; }
  function fecha(d, conHora) {
    if (!d) return '';
    var x = new Date(d);
    var o = {day: 'numeric', month: 'short'};
    if (x.getFullYear() !== new Date().getFullYear()) o.year = 'numeric';
    if (conHora) { o.hour = '2-digit'; o.minute = '2-digit'; }
    return x.toLocaleString('es-ES', o);
  }
  function iniciales(nombre) {
    var p = String(nombre || '').trim().split(/\s+/).filter(Boolean);
    return ((p[0] || '?').charAt(0) + (p.length > 1 ? p[p.length - 1].charAt(0) : '')).toUpperCase();
  }
  function telLimpio(t) { return String(t || '').replace(/[^\d+]/g, ''); }
  function waNumero(t) {
    var d = String(t || '').replace(/\D/g, '');
    if (d.length === 9) d = '34' + d;
    return d;
  }
  function mapa(dir) { return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(dir); }

  // Lo que cobra el técnico (+ IVA) por un precio cerrado al cliente: igual que en la base de datos.
  function cobroTecnico(precio, aj) {
    if (precio == null || !aj) return null;
    return Math.round(((precio / aj.iva) - aj.servicio) * (1 - aj.comision) * 100) / 100;
  }
  function desglose(precio, pieza, aj) {
    var sinIva = Math.round(precio / aj.iva * 100) / 100;
    var base = Math.round((sinIva - aj.servicio) * 100) / 100;
    var comision = Math.round(base * aj.comision * 100) / 100;
    var cobras = Math.round((base - comision) * 100) / 100;
    var pz = Number(pieza || 0);
    return {sinIva: sinIva, servicio: aj.servicio, base: base, comision: comision, cobras: cobras, pieza: pz,
      neto: Math.round((cobras - pz / aj.iva) * 100) / 100};
  }

  // ---------- La pieza: cuánto suele tardar y qué día la tiene el técnico ----------
  function llevaPieza(txt) { return !!txt && !/^\s*sin pieza/i.test(txt); }
  // 0 → «Se compra el mismo día»; 3 → «Suele tardar 3 o 4 días»
  function textoPlazo(n, minuscula) {
    var t = n == null || n === '' ? 'No hace falta encargarla' : Number(n) === 0 ? 'Se compra el mismo día'
      : n <= 2 ? 'Suele tardar 1 o 2 días' : n <= 4 ? 'Suele tardar 3 o 4 días' : n <= 7 ? 'Suele tardar hasta una semana' : 'Puede tardar más de una semana';
    return minuscula ? t.charAt(0).toLowerCase() + t.slice(1) : t;
  }
  // Hoy en Barcelona, como «2026-12-21»
  function hoyMadrid() { return new Date().toLocaleDateString('en-CA', {timeZone: 'Europe/Madrid'}); }
  // «2026-12-21» → «jueves 21 de diciembre»
  function diaBonito(d) {
    return d ? new Date(d + 'T12:00:00').toLocaleDateString('es-ES', {weekday: 'long', day: 'numeric', month: 'long'}).replace(',', '') : '';
  }

  var toastTimer;
  function aviso(msg, esError) {
    var t = document.getElementById('pr-toast');
    document.getElementById('pr-toast-txt').textContent = msg;
    t.classList.toggle('err', !!esError);
    t.querySelector('use').setAttribute('href', esError ? '#i-alert' : '#i-check');
    t.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('on'); }, esError ? 6000 : 3500);
  }

  var hojaPrevia = null;
  function abrirHoja(html, etiqueta) {
    var s = document.getElementById('pr-sheet');
    s.innerHTML = '<span class="grab" aria-hidden="true"></span>' + html;
    s.setAttribute('aria-label', etiqueta || 'Detalle');
    if (!s.classList.contains('on')) hojaPrevia = document.activeElement;
    document.getElementById('pr-overlay').classList.add('on');
    s.classList.add('on');
    s.scrollTop = 0;
    var f = s.querySelector('[autofocus]') || s.querySelector('.close');
    if (f) setTimeout(function () { f.focus(); }, 60);
    return s;
  }
  function cerrarHoja() {
    var s = document.getElementById('pr-sheet');
    if (!s || !s.classList.contains('on')) return;
    s.classList.remove('on');
    document.getElementById('pr-overlay').classList.remove('on');
    s.querySelectorAll('video').forEach(function (v) { v.pause(); });
    if (hojaPrevia && hojaPrevia.focus) hojaPrevia.focus();
  }
  function cabeceraHoja(titulo, sub) {
    return '<div class="sheet-head"><div><h2>' + esc(titulo) + '</h2>' + (sub ? '<small>' + esc(sub) + '</small>' : '') +
      '</div><button type="button" class="close" data-cerrar aria-label="Cerrar">' + ic('x') + '</button></div>';
  }

  // Pone un botón "cargando" mientras dura una acción y devuelve el error traducido si lo hay.
  async function conBoton(btn, fn, silencioso) {
    var html = btn ? btn.innerHTML : '';
    if (btn) { btn.disabled = true; btn.innerHTML = '<span class="spin" aria-hidden="true"></span>' + html; }
    try { return await fn(); }
    catch (e) { if (!silencioso) aviso(traducir(e), true); throw e; }
    finally { if (btn && btn.isConnected) { btn.disabled = false; btn.innerHTML = html; } }
  }

  function traducir(e) {
    var m = (e && (e.message || e.error_description || e.msg)) || String(e || '');
    var tabla = [
      [/invalid login credentials/i, 'El email o la contraseña no son correctos.'],
      [/email not confirmed/i, 'Todavía no has confirmado tu email. Busca el email de Plan Repara y pulsa el enlace.'],
      [/user already registered|already been registered/i, 'Ya hay una cuenta con este email. Entra o recupera tu contraseña.'],
      [/password should be at least|weak password|password is too weak/i, 'La contraseña es demasiado débil: usa al menos 8 caracteres, mezclando letras y números.'],
      [/same.*password|new password should be different/i, 'La contraseña nueva tiene que ser distinta de la anterior.'],
      [/rate limit|too many requests/i, 'Has hecho demasiados intentos seguidos. Espera unos minutos y vuelve a probar.'],
      [/for security purposes.*after (\d+) seconds/i, function (x) { return 'Por seguridad, espera ' + x[1] + ' segundos antes de pedir otro email.'; }],
      [/signups not allowed|signup is disabled/i, 'Ahora mismo no se pueden crear cuentas nuevas.'],
      [/otp_expired|expired|invalid.*(link|token)/i, 'El enlace ha caducado o ya se usó. Pide uno nuevo.'],
      [/invalid.*(totp|code)|code.*invalid|invalid mfa/i, 'El código no es correcto. Mira el código que aparece ahora en la app y vuelve a probar.'],
      [/failed to fetch|network|load failed/i, 'No hay conexión. Comprueba internet y vuelve a probar.'],
      [/jwt|not authenticated|session/i, 'Tu sesión ha caducado. Vuelve a entrar.'],
      [/payload too large|exceeded the maximum allowed size|too large/i, 'El archivo es demasiado grande (máximo 50 MB). Graba un vídeo más corto.'],
      [/mime type|not supported/i, 'Ese tipo de archivo no se admite. Usa una foto o un vídeo.']
    ];
    for (var i = 0; i < tabla.length; i++) {
      var x = m.match(tabla[i][0]);
      if (x) return typeof tabla[i][1] === 'function' ? tabla[i][1](x) : tabla[i][1];
    }
    return m || 'Algo ha fallado. Vuelve a probar.';
  }

  // Sube una foto o vídeo al almacén privado y devuelve su ruta.
  async function subir(cubo, carpeta, archivo, prefijo) {
    if (!archivo) throw new Error('Falta el archivo.');
    if (archivo.size > 50 * 1024 * 1024) throw new Error('too large');
    var ext = (archivo.name.split('.').pop() || 'bin').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 5) || 'bin';
    var ruta = carpeta + '/' + (prefijo ? prefijo + '-' : '') + Date.now() + '-' + Math.random().toString(36).slice(2, 7) + '.' + ext;
    var r = await sb.storage.from(cubo).upload(ruta, archivo, {contentType: archivo.type || undefined, upsert: false});
    if (r.error) throw r.error;
    return ruta;
  }
  async function enlaceTemporal(cubo, ruta) {
    if (!ruta) return null;
    var r = await sb.storage.from(cubo).createSignedUrl(ruta, 3600);
    return r.error ? null : r.data.signedUrl;
  }
  function esVideo(ruta) { return /\.(mp4|mov|m4v|webm|3gp|mkv|avi)$/i.test(ruta || ''); }

  // Campo de archivo con vista previa. Devuelve una función para leer el archivo elegido.
  function campoArchivo(cont, opciones) {
    var id = 'f' + Math.random().toString(36).slice(2, 8);
    cont.innerHTML = '<div class="file"><input type="file" id="' + id + '" accept="' + (opciones.accept || 'image/*,video/*') + '"' +
      (opciones.capture ? ' capture="environment"' : '') + '><label class="btn btn-ghost btn-block" for="' + id + '">' + ic('camera') +
      esc(opciones.texto || 'Hacer foto o vídeo') + '</label><div class="prev" hidden></div></div>';
    var input = cont.querySelector('input'), prev = cont.querySelector('.prev'), elegido = null;
    input.addEventListener('change', function () {
      elegido = input.files && input.files[0] || null;
      if (!elegido) { prev.hidden = true; return; }
      var url = URL.createObjectURL(elegido);
      prev.hidden = false;
      prev.innerHTML = (elegido.type.indexOf('video') === 0 ? '<video src="' + url + '" muted playsinline></video>' : '<img src="' + url + '" alt="">') +
        '<span><b>' + esc(elegido.name) + '</b><br><span class="small">' + (elegido.size / 1048576).toFixed(1) + ' MB</span></span>';
      if (opciones.alCambiar) opciones.alCambiar(elegido);
    });
    return function () { return elegido; };
  }

  // ---------- Pantalla de acceso (entrar, crear cuenta, enlace, contraseña olvidada) ----------
  function acceso(el, op) {
    op = op || {};
    var volver = op.volver || (location.origin + location.pathname);
    var est = {modo: vieneDeRecuperacion ? 'nueva' : (op.modo || 'entrar'), email: '', msg: null};
    if (errorEnlace) est.msg = {tipo: 'err', txt: traducir(errorEnlace)};

    function pw(id, auto, label) {
      return '<div class="field"><label for="' + id + '">' + label + '</label><div class="pw"><input id="' + id + '" type="password" autocomplete="' + auto +
        '" required minlength="8"><button type="button" data-ver="' + id + '" aria-label="Mostrar la contraseña">' + ic('eye') + '</button></div>' +
        (auto === 'new-password' ? '<span class="hint">Mínimo 8 caracteres. Mejor si mezclas letras y números.</span>' : '') + '</div>';
    }
    function emailCampo() {
      return '<div class="field"><label for="a-email">Email</label><input id="a-email" type="email" autocomplete="email" inputmode="email" required value="' + esc(est.email) + '"></div>';
    }
    function msg() {
      if (!est.msg) return '';
      return '<div class="auth-msg ' + est.msg.tipo + '" role="' + (est.msg.tipo === 'err' ? 'alert' : 'status') + '">' +
        ic(est.msg.tipo === 'err' ? 'alert' : 'check') + '<span>' + est.msg.txt + '</span></div>';
    }

    function pintar() {
      var c = '';
      if (est.modo === 'entrar') {
        c = '<h2>Entrar</h2>' + msg() + '<form class="auth-card-f" data-f="entrar" style="display:grid;gap:14px">' + emailCampo() + pw('a-pass', 'current-password', 'Contraseña') +
          '<button class="btn btn-green btn-block" type="submit">' + ic('lock') + 'Entrar</button></form>' +
          '<div class="auth-links"><button type="button" class="link" data-modo="enlace">Entrar con un enlace al email</button>' +
          '<button type="button" class="link" data-modo="olvido">¿Olvidaste la contraseña?</button></div>' +
          (op.registro !== false ? '<button type="button" class="btn btn-ghost btn-block" data-modo="registro">' + esc(op.textoRegistro || 'Crear una cuenta') + '</button>' : '');
      } else if (est.modo === 'registro') {
        c = '<h2>' + esc(op.textoRegistro || 'Crear una cuenta') + '</h2>' + (op.subRegistro ? '<p class="sub">' + op.subRegistro + '</p>' : '') + msg() +
          '<form data-f="registro" style="display:grid;gap:14px">' +
          '<div class="field"><label for="a-nombre">Nombre y apellidos</label><input id="a-nombre" autocomplete="name" required maxlength="120"></div>' +
          (op.telefono !== false ? '<div class="field"><label for="a-tel">Teléfono móvil</label><input id="a-tel" type="tel" autocomplete="tel" inputmode="tel" required maxlength="20"></div>' : '') +
          emailCampo() + pw('a-pass', 'new-password', 'Contraseña') +
          (op.condiciones ? '<label class="check"><input type="checkbox" id="a-cond" required><span>' + op.condiciones + '</span></label>' : '') +
          '<button class="btn btn-green btn-block" type="submit">' + ic('check') + 'Crear mi cuenta</button></form>' +
          '<button type="button" class="link" data-modo="entrar">Ya tengo cuenta: entrar</button>';
      } else if (est.modo === 'enlace') {
        c = '<h2>Entrar con un enlace</h2><p class="sub">Te mandamos un email con un enlace. Lo pulsas y entras sin escribir la contraseña.</p>' + msg() +
          '<form data-f="enlace" style="display:grid;gap:14px">' + emailCampo() +
          '<button class="btn btn-green btn-block" type="submit">' + ic('mail') + 'Enviarme el enlace</button></form>' +
          '<button type="button" class="link" data-modo="entrar">Volver a entrar con contraseña</button>';
      } else if (est.modo === 'olvido') {
        c = '<h2>Recuperar la contraseña</h2><p class="sub">Te mandamos un email con un enlace para crear una contraseña nueva.</p>' + msg() +
          '<form data-f="olvido" style="display:grid;gap:14px">' + emailCampo() +
          '<button class="btn btn-green btn-block" type="submit">' + ic('mail') + 'Enviarme el enlace</button></form>' +
          '<button type="button" class="link" data-modo="entrar">Volver a entrar</button>';
      } else if (est.modo === 'nueva') {
        c = '<h2>Crea tu contraseña nueva</h2>' + msg() + '<form data-f="nueva" style="display:grid;gap:14px">' + pw('a-pass', 'new-password', 'Contraseña nueva') +
          '<button class="btn btn-green btn-block" type="submit">' + ic('key') + 'Guardar la contraseña</button></form>';
      } else if (est.modo === 'revisa') {
        c = '<h2>Revisa tu email</h2>' + msg() +
          '<p class="small">¿No te llega? Mira en la carpeta de spam o promociones. El enlace caduca en 1 hora.</p>' +
          '<button type="button" class="btn btn-ghost btn-block" data-modo="entrar">Volver a entrar</button>';
      }
      el.innerHTML = '<div class="auth-wrap"><div class="auth"><div class="auth-head"><span class="brand"><svg aria-hidden="true"><use href="#logo"/></svg><span>Plan <span class="r">Repara</span></span></span>' +
        (op.tag ? '<span class="tag">' + esc(op.tag) + '</span>' : '') + '<h1>' + esc(op.titulo || 'Bienvenido') + '</h1>' + (op.texto ? '<p>' + esc(op.texto) + '</p>' : '') +
        '</div><div class="auth-card">' + c + '</div><p class="auth-foot">' + (op.pie || '¿Dudas? Escríbenos por <a href="https://wa.me/' + WHATSAPP_PR + '">WhatsApp</a>.') + '</p></div></div>';
      var f = el.querySelector('form input:not([type=hidden])');
      if (f && est.modo !== 'revisa') setTimeout(function () { (el.querySelector('#a-email') && !est.email ? el.querySelector('#a-email') : f).focus(); }, 30);
    }

    el.onclick = function (e) {
      var b = e.target.closest('[data-modo]');
      if (b) { guardarEmail(); est.modo = b.getAttribute('data-modo'); est.msg = null; pintar(); return; }
      var v = e.target.closest('[data-ver]');
      if (v) {
        var inp = el.querySelector('#' + v.getAttribute('data-ver'));
        var ver = inp.type === 'password';
        inp.type = ver ? 'text' : 'password';
        v.innerHTML = ic(ver ? 'eyeoff' : 'eye');
        v.setAttribute('aria-label', ver ? 'Ocultar la contraseña' : 'Mostrar la contraseña');
      }
    };
    function guardarEmail() { var x = el.querySelector('#a-email'); if (x) est.email = x.value.trim(); }
    function val(id) { var x = el.querySelector('#' + id); return x ? x.value.trim() : ''; }

    el.onsubmit = async function (e) {
      e.preventDefault();
      var form = e.target, btn = form.querySelector('button[type=submit]'), tipo = form.getAttribute('data-f');
      guardarEmail();
      try {
        await conBoton(btn, async function () {
          var r;
          if (tipo === 'entrar') {
            r = await sb.auth.signInWithPassword({email: est.email, password: el.querySelector('#a-pass').value});
            if (r.error) throw r.error;
            est.msg = null;
          } else if (tipo === 'registro') {
            var datos = {nombre: val('a-nombre')};
            if (op.tipo) datos.tipo = op.tipo;
            if (op.telefono !== false) datos.telefono = val('a-tel');
            r = await sb.auth.signUp({email: est.email, password: el.querySelector('#a-pass').value, options: {data: datos, emailRedirectTo: volver}});
            if (r.error) throw r.error;
            if (r.data.user && r.data.user.identities && r.data.user.identities.length === 0) {
              est.modo = 'entrar';
              est.msg = {tipo: 'err', txt: 'Ya hay una cuenta con este email. Entra con tu contraseña o pulsa «¿Olvidaste la contraseña?».'};
            } else if (!r.data.session) {
              est.modo = 'revisa';
              est.msg = {tipo: 'ok', txt: 'Te hemos enviado un email a <b>' + esc(est.email) + '</b>. Pulsa el enlace que contiene para confirmar tu cuenta.'};
            }
            pintar();
          } else if (tipo === 'enlace') {
            r = await sb.auth.signInWithOtp({email: est.email, options: {shouldCreateUser: false, emailRedirectTo: volver}});
            if (r.error && !/signups not allowed|user not found/i.test(r.error.message)) throw r.error;
            est.modo = 'revisa';
            est.msg = {tipo: 'ok', txt: 'Si <b>' + esc(est.email) + '</b> tiene una cuenta, te acabamos de mandar un enlace para entrar.'};
            pintar();
          } else if (tipo === 'olvido') {
            r = await sb.auth.resetPasswordForEmail(est.email, {redirectTo: volver});
            if (r.error) throw r.error;
            est.modo = 'revisa';
            est.msg = {tipo: 'ok', txt: 'Si <b>' + esc(est.email) + '</b> tiene una cuenta, te acabamos de mandar un enlace para crear una contraseña nueva.'};
            pintar();
          } else if (tipo === 'nueva') {
            r = await sb.auth.updateUser({password: el.querySelector('#a-pass').value});
            if (r.error) throw r.error;
            vieneDeRecuperacion = false;
            aviso('Contraseña guardada.');
            if (op.alGuardarClave) op.alGuardarClave();
          }
        }, true);
      } catch (err) {
        est.msg = {tipo: 'err', txt: esc(traducir(err))};
        pintar();
      }
    };
    pintar();
    return {
      modo: function (m, mensaje) { est.modo = m; est.msg = mensaje || null; pintar(); }
    };
  }

  function recuperacionPendiente() { return vieneDeRecuperacion; }

  iniciarPagina();

  window.PR = {
    sb: sb, ZONAS: ZONAS, APARATOS: APARATOS, DIAS: DIAS, WHATSAPP: WHATSAPP_PR,
    esc: esc, eur: eur, ic: ic, aparato: aparato, fecha: fecha, iniciales: iniciales, telLimpio: telLimpio,
    waNumero: waNumero, mapa: mapa, cobroTecnico: cobroTecnico, desglose: desglose,
    llevaPieza: llevaPieza, textoPlazo: textoPlazo, hoyMadrid: hoyMadrid, diaBonito: diaBonito,
    aviso: aviso, abrirHoja: abrirHoja, cerrarHoja: cerrarHoja, cabeceraHoja: cabeceraHoja, conBoton: conBoton,
    traducir: traducir, subir: subir, enlaceTemporal: enlaceTemporal, esVideo: esVideo, campoArchivo: campoArchivo,
    acceso: acceso, recuperacionPendiente: recuperacionPendiente
  };
})();
