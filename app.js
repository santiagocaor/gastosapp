// GastosApp - Sincronizada con Google Sheets BDGastosApp
// Spreadsheet: 1LCPp8qmQC0G-5-w6rTzA4aIG_PQkPs-BDLppPNJ4TbA (vía Google Apps Script)

const STORAGE_KEY = 'gastosapp_sheets_state';

// Base de Datos Estructurada de Gastos extraída directamente de tu Google Sheets (BDGastos)
const BD_GASTOS = {
  "Necesidades": {
    icon: "health_and_safety",
    color: "#006c49",
    subcategorias: {
      "Vivienda": ["Alquiler de vivienda", "Mantenimiento", "Seguro de hogar"],
      "Alimentación": ["Supermercado"],
      "Servicios": ["Energía", "Internet", "Plan de telefonía"],
      "Transporte": ["Gasolina", "Tarjeta de transporte público", "Seguro vehicular", "Mantenimiento mecánico", "Cambio de aceite", "Parqueaderos recurrentes"],
      "Salud": ["Póliza de salud", "Consultas con médicos", "Medicamentos recetados y botiquín familiar", "Tratamientos odontológicos y salud visual"],
      "Educación": ["Matrícula y pensión escolar / universitaria", "Cursos online y certificaciones profesionales", "Libros, útiles escolares y material académico"],
      "Impuestos y trámites": ["Impuesto DIAN", "Asesoría Contador Canadá", "Asesoría Contador Colombia", "Declaración de renta y asesoría tributaria contable"],
      "Vestimenta": ["Ropa de trabajo, dotación y calzado esencial"]
    }
  },
  "Deseos": {
    icon: "celebration",
    color: "#4edea3",
    subcategorias: {
      "Entretenimiento": ["Salidas a restaurantes, cafeterías y bares", "Suscripciones de streaming (Netflix, Spotify, etc.)"],
      "Hobbies y ocio": ["Membresía de gimnasio / actividades deportivas"],
      "Cuidado personal": ["Peluquería, barbería y tratamientos estéticos"],
      "Vacaciones": ["Boletos aéreos, reservas hoteleras y tours turísticos"],
      "Artículos de lujo": ["Perfumería exclusiva, gadgets no esenciales y accesorios"],
      "Regalos y celebraciones": ["Obsequios de cumpleaños, aniversarios y fiestas decembrinas"]
    }
  },
  "Deudas": {
    icon: "credit_card",
    color: "#ba1a1a",
    subcategorias: {
      "Préstamos bancarios": ["Cuota mensual de préstamo"],
      "Tarjetas de crédito": ["Intereses y cargos TC"],
      "Deudas familiares": ["Cuota periódica pactada con familiares"]
    }
  },
  "Ahorros": {
    icon: "savings",
    color: "#004f35",
    subcategorias: {
      "Fondo de emergencia": ["Aporte a cuenta de alto rendimiento para imprevistos"],
      "Viaje Colombia": ["Aporte programado para tiquetes y viáticos a Colombia"]
    }
  },
  "Inversiones": {
    icon: "trending_up",
    color: "#2b6954",
    subcategorias: {
      "Fondo de pensiones voluntarias": ["Aporte a fondo de pensión voluntaria con beneficio tributario"],
      "Portafolio de inversión": ["Inversión periódica en ETFs indexados globales y acciones"],
      "Vivienda": ["Aporte a fiducia / cuota inicial de inversión sobre planos"]
    }
  }
};

// Base de Datos Estructurada de Ingresos extraída directamente de tu Google Sheets (BDIngresos)
const BD_INGRESOS = {
  "Laboral": {
    icon: "work",
    conceptos: ["Nómina Santiago", "Nómina Lina"]
  },
  "Gubernamental": {
    icon: "account_balance",
    conceptos: ["Ayuda de gobierno"]
  },
  "Capacitación / Subsidio": {
    icon: "school",
    conceptos: ["Francisation"]
  },
  "Servicios Profesionales": {
    icon: "support_agent",
    conceptos: ["Asesorías"]
  }
};

// Presupuestos mensuales sugeridos por Macro-categoría
const PRESUPUESTOS_DEFAULT = {
  "Necesidades": 3500000,
  "Deseos": 800000,
  "Deudas": 600000,
  "Ahorros": 1000000,
  "Inversiones": 1000000
};

const DEFAULT_STATE = {
  currency: { code: 'COP ($)', sym: '$' },
  balanceHidden: false,
  activeTab: 'inicio',
  googleScriptUrl: '', // URL del Webhook de Google Apps Script
  sheetsToken: '',     // clave opcional configurada en el script (CONFIG.TOKEN)
  sheetsProtocol: 0,   // 0 desconocido · 1 script antiguo (solo crear) · 2 sincronización completa
  pendingDeletes: [],  // [{ type, id }] borrados que aún no llegan a Sheets
  lastPull: 0,
  presupuestos: { ...PRESUPUESTOS_DEFAULT },
  customCategorias: {}, // { macro: { subcategoria: [conceptos] } } añadidos desde la app
  gastos: [],
  ingresos: []
};

// ========================================================
// UTILIDADES
// ========================================================

// Fecha local en formato YYYY-MM-DD (toISOString usa UTC y adelanta el día en la noche)
function localISODate(d = new Date()) {
  const pad = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function isIsoDate(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function parseISODate(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function addDays(iso, n) {
  const d = parseISODate(iso);
  d.setDate(d.getDate() + n);
  return localISODate(d);
}

function daysBetween(fromIso, toIso) {
  return Math.round((parseISODate(toIso) - parseISODate(fromIso)) / 864e5);
}

function currentMonthKey() {
  return localISODate().slice(0, 7);
}

function shiftMonth(key, delta) {
  const [y, m] = key.split('-').map(Number);
  return localISODate(new Date(y, m - 1 + delta, 1)).slice(0, 7);
}

function daysInMonth(key) {
  const [y, m] = key.split('-').map(Number);
  return new Date(y, m, 0).getDate();
}

function capitalize(s) {
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
}

function monthLabel(key, withYear = false) {
  const [y, m] = key.split('-').map(Number);
  const opts = withYear ? { month: 'long', year: 'numeric' } : { month: 'long' };
  return capitalize(new Date(y, m - 1, 1).toLocaleDateString('es-CO', opts));
}

function shortMonthLabel(key) {
  const [y, m] = key.split('-').map(Number);
  return capitalize(new Date(y, m - 1, 1).toLocaleDateString('es-CO', { month: 'short' }).replace('.', ''));
}

// Normaliza fechas venidas de Google Sheets ("2026-10-27T04:00:00.000Z", "2026-10-27" o "27/10/2026")
function normalizeSheetDate(value) {
  if (typeof value !== 'string') return value;
  if (value.includes('T')) {
    const d = new Date(value);
    if (!isNaN(d)) return localISODate(d);
  }
  const dmy = value.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (dmy) return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  return value.split('T')[0];
}

function formatDisplayDate(fecha) {
  if (!isIsoDate(fecha)) return fecha || '';
  const today = localISODate();
  if (fecha === today) return 'Hoy';
  if (fecha === addDays(today, -1)) return 'Ayer';
  const opts = { day: 'numeric', month: 'short' };
  if (fecha.slice(0, 4) !== today.slice(0, 4)) opts.year = 'numeric';
  return parseISODate(fecha).toLocaleDateString('es-CO', opts);
}

function inRange(fecha, start, end) {
  if (!isIsoDate(fecha)) return start === null && end === null;
  return (start === null || fecha >= start) && (end === null || fecha < end);
}

// Monto desde Sheets: número o texto como "3.200.000" / "3,200,000.50"
function toAmount(v) {
  if (typeof v === 'number') return v;
  let s = String(v ?? '').replace(/[^0-9.,-]+/g, '');
  if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
  else s = s.replace(/,/g, '');
  return Number(s) || 0;
}

// ---------- Monedas ----------
// Cada movimiento guarda `valor` en COP (columna "Valor" de Sheets). Los registrados en CAD
// guardan además moneda: 'CAD', montoOriginal (en CAD) y tasa (COP por 1 CAD de ese día).

function cadRate() {
  return CONVERTER_STATE.rateCadToCop > 0 ? CONVERTER_STATE.rateCadToCop : 1;
}

// Toda la app se muestra en CAD. COP queda como opción al registrar y en el conversor.
function displayCurrency() {
  return 'CAD';
}

// Los límites guardados en COP (versiones anteriores) pasan a CAD una sola vez, con una tasa
// real del día, para que no cambien cada día con la tasa
function ensureCadBudgets() {
  if (state.data.presupuestoMoneda === 'CAD' || !CONVERTER_STATE.lastUpdated) return;
  state.ensureBudgetCurrency('CAD');
  state.markBudgetsDirty();
}

// Valor del movimiento expresado en COP para sumar. Si se muestran totales en CAD, los
// movimientos hechos en CAD aportan su monto original exacto (montoOriginal × tasa de hoy,
// que al dividir entre la misma tasa vuelve a dar el monto original).
function itemCOP(item) {
  if (displayCurrency() === 'CAD' && item.moneda === 'CAD' && Number(item.montoOriginal) > 0) {
    return Number(item.montoOriginal) * cadRate();
  }
  return Number(item.valor || 0);
}

function toDisplay(cop) {
  return displayCurrency() === 'CAD' ? cop / cadRate() : cop;
}

function fromDisplay(amount) {
  return displayCurrency() === 'CAD' ? amount * cadRate() : amount;
}

function formatCurrency(amount, currency, { compact = false } = {}) {
  const n = Number(amount || 0);
  const sign = n < 0 ? '-' : '';
  if (currency === 'CAD') {
    const decimals = compact && Math.abs(n) >= 1000 ? 0 : 2;
    return `${sign}CA$${Math.abs(n).toLocaleString('en-CA', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}`;
  }
  return `${sign}$${Math.round(Math.abs(n)).toLocaleString('es-CO')}`;
}

function sumValor(items) {
  return items.reduce((sum, item) => sum + itemCOP(item), 0);
}

// Escapa texto antes de insertarlo con innerHTML
function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Comparación sin tildes ni mayúsculas para el buscador
function normalizeText(s) {
  return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

function newId(prefix) {
  return `${prefix}${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
}

function sortMovements(a, b) {
  return String(b.fecha || '').localeCompare(String(a.fecha || '')) || (b.createdAt || 0) - (a.createdAt || 0);
}

// Medios de pago de los gastos: código guardado → nombre e ícono
const MEDIOS_PAGO = {
  debito: { label: 'Débito', short: 'Débito', icon: 'account_balance' },
  efectivo: { label: 'Efectivo', short: 'Efectivo', icon: 'payments' },
  credito: { label: 'Tarjeta de crédito', short: 'TC', icon: 'credit_card' }
};

// Cuentas (v8): tarjetas débito/crédito y efectivo. Todas llevan el saldo en CAD.
const CUENTAS_NOMBRES = [
  'Debito Nu - Lina',
  'Credito Nu - Lina',
  'Debito Royal Bank - Lina',
  'Debito Caja Social - Lina',
  'Debito Wealthsimple - Lina',
  'Debito Nu - Santiago',
  'Credito Nu - Santiago',
  'Debito Wealthsimple - Santiago',
  'Debito Scotiabank - Santiago',
  'Credito Canadian Tire - Santiago',
  'Efectivo'
];

// Contraparte de los ajustes de saldo (se guardan como transferencias; no es una cuenta)
const AJUSTE_SALDO = 'Ajuste de saldo';

const TIPOS_CUENTA = {
  debito: { label: 'Débito', icon: 'account_balance' },
  credito: { label: 'Crédito', icon: 'credit_card' },
  efectivo: { label: 'Efectivo', icon: 'payments' }
};

function accountTypeFromName(nombre) {
  const t = normalizeText(nombre);
  if (t.startsWith('credito')) return 'credito';
  if (t.startsWith('efectivo')) return 'efectivo';
  return 'debito';
}

// "Debito Nu - Lina" → titular "Lina"
function accountOwnerFromName(nombre) {
  const m = String(nombre || '').match(/\s-\s*(.+)$/);
  return m ? m[1].trim() : '';
}

function defaultAccounts() {
  return CUENTAS_NOMBRES.map(nombre => ({ nombre, tipo: accountTypeFromName(nombre), titular: accountOwnerFromName(nombre), saldo: 0, fecha: '', activa: true }));
}

// Color e iniciales de cada banco, según el nombre de la cuenta (sin imágenes: funciona sin conexión)
const BANCOS = [
  { match: /\bnu\b/, sigla: 'Nu', bg: '#820AD1', fg: '#ffffff' },
  { match: /royal bank|\brbc\b/, sigla: 'RBC', bg: '#005DAA', fg: '#FFD200' },
  { match: /caja social/, sigla: 'BCS', bg: '#003B7A', fg: '#ffffff' },
  { match: /wealthsimple/, sigla: 'WS', bg: '#1D1D1B', fg: '#ffffff' },
  { match: /scotia/, sigla: 'S', bg: '#EC111A', fg: '#ffffff' },
  { match: /canadian tire|\bctfs\b/, sigla: 'CT', bg: '#C8102E', fg: '#ffffff' }
];
function bankOf(nombre) {
  const t = normalizeText(nombre);
  return BANCOS.find(b => b.match.test(t)) || null;
}

// Nombre corto: "Debito Nu - Lina" → "Nu débito"
function accountShortName(nombre) {
  const m = String(nombre || '').match(/^(debito|débito|credito|crédito)\s+(.+?)(\s-\s.*)?$/i);
  if (!m) return String(nombre || '');
  return `${m[2]} ${accountTypeFromName(nombre) === 'credito' ? 'crédito' : 'débito'}`;
}

// Clave del límite de un concepto
function budgetKey(macro, sub, concepto) {
  return JSON.stringify([String(macro || ''), String(sub || ''), String(concepto || '')]);
}

// Monto de un movimiento en CAD (los saldos de las cuentas van en CAD)
function itemCAD(item) {
  if (item.moneda === 'CAD' && Number(item.montoOriginal) > 0) return Number(item.montoOriginal);
  const tasa = Number(item.tasa) > 0 ? Number(item.tasa) : cadRate();
  return Number(item.valor || 0) / tasa;
}

// Acepta el código o el nombre que llega de Sheets ("Tarjeta de crédito", "Débito"...)
function normalizeMedio(v) {
  const t = normalizeText(v).trim();
  if (!t) return undefined;
  if (MEDIOS_PAGO[t]) return t;
  if (t.startsWith('tarjeta') || t.includes('credito') || t === 'tc') return 'credito';
  if (t.startsWith('debito')) return 'debito';
  if (t.startsWith('efectivo')) return 'efectivo';
  return undefined;
}

// Nombres cortos para mostrar; en la app y en Sheets se guarda el concepto completo
const SHORT_CONCEPTS = {
  "Tarjeta de transporte público": "Transporte público",
  "Medicamentos recetados y botiquín familiar": "Medicamentos",
  "Tratamientos odontológicos y salud visual": "Odontología y visión",
  "Matrícula y pensión escolar / universitaria": "Matrícula y pensión",
  "Cursos online y certificaciones profesionales": "Cursos y certificaciones",
  "Libros, útiles escolares y material académico": "Libros y útiles",
  "Declaración de renta y asesoría tributaria contable": "Declaración de renta",
  "Ropa de trabajo, dotación y calzado esencial": "Ropa y calzado",
  "Salidas a restaurantes, cafeterías y bares": "Restaurantes y bares",
  "Suscripciones de streaming (Netflix, Spotify, etc.)": "Streaming",
  "Membresía de gimnasio / actividades deportivas": "Gimnasio y deporte",
  "Peluquería, barbería y tratamientos estéticos": "Peluquería y estética",
  "Boletos aéreos, reservas hoteleras y tours turísticos": "Vuelos, hoteles y tours",
  "Perfumería exclusiva, gadgets no esenciales y accesorios": "Lujos y gadgets",
  "Obsequios de cumpleaños, aniversarios y fiestas decembrinas": "Regalos",
  "Cuota periódica pactada con familiares": "Cuota a familiares",
  "Aporte a cuenta de alto rendimiento para imprevistos": "Fondo de emergencia",
  "Aporte programado para tiquetes y viáticos a Colombia": "Ahorro viaje Colombia",
  "Aporte a fondo de pensión voluntaria con beneficio tributario": "Pensión voluntaria",
  "Inversión periódica en ETFs indexados globales y acciones": "ETFs y acciones",
  "Aporte a fiducia / cuota inicial de inversión sobre planos": "Fiducia / cuota inicial"
};

function shortConcept(c) {
  return SHORT_CONCEPTS[c] || c || '';
}

// Ícono y color de cada macro-categoría (las nuevas reciben uno estable según su nombre)
const MACRO_STYLES = {
  "Necesidades": { icon: "health_and_safety", color: "#006c49" },
  "Deseos": { icon: "celebration", color: "#4edea3" },
  "Deudas": { icon: "credit_card", color: "#7c3aed" }, // violeta: el rojo en la app significa «excedido»
  "Ahorros": { icon: "savings", color: "#004f35" },
  "Inversiones": { icon: "trending_up", color: "#1d4ed8" }
};
const EXTRA_COLORS = ['#c2410c', '#7c3aed', '#ca8a04', '#be185d', '#0b7285', '#15803d', '#475569'];
const INGRESO_ICONS = { "Laboral": "work", "Gubernamental": "account_balance", "Capacitación / Subsidio": "school", "Servicios Profesionales": "support_agent" };

function hashText(s) {
  let h = 0;
  for (const ch of String(s)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h;
}

function macroConf(macro) {
  return MACRO_STYLES[macro] || { icon: 'category', color: EXTRA_COLORS[hashText(macro) % EXTRA_COLORS.length] };
}

// Estructura base { macro: { subcategoría: [conceptos] } } de la hoja o de la app
function baseGastoCatalog() {
  const fromSheet = state.data.catalogoSheets && state.data.catalogoSheets.gasto;
  if (fromSheet && Object.keys(fromSheet).length) return fromSheet;
  const out = {};
  Object.entries(BD_GASTOS).forEach(([macro, conf]) => { out[macro] = conf.subcategorias; });
  return out;
}

// Tipos de ingreso → { icon, conceptos }
function ingresoCatalog() {
  const fromSheet = state.data.catalogoSheets && state.data.catalogoSheets.ingreso;
  if (fromSheet && Object.keys(fromSheet).length) {
    const out = {};
    Object.entries(fromSheet).forEach(([tipo, conceptos]) => { out[tipo] = { icon: INGRESO_ICONS[tipo] || 'payments', conceptos: [...conceptos] }; });
    return out;
  }
  return BD_INGRESOS;
}

function macroList() {
  return Object.keys(getCategorias());
}

// Catálogo de gastos: el de la hoja (o el de la app) + lo que se haya añadido desde la app
function getCategorias() {
  const merged = {};
  Object.entries(baseGastoCatalog()).forEach(([macro, subs]) => {
    merged[macro] = { ...macroConf(macro), subcategorias: {} };
    Object.entries(subs).forEach(([sub, list]) => {
      merged[macro].subcategorias[sub] = [...list];
    });
  });
  Object.entries(state.data.customCategorias || {}).forEach(([macro, subs]) => {
    if (!merged[macro]) merged[macro] = { ...macroConf(macro), subcategorias: {} }; // macro-categoría nueva creada en la app
    Object.entries(subs).forEach(([sub, list]) => {
      const target = merged[macro].subcategorias[sub] || (merged[macro].subcategorias[sub] = []);
      list.forEach(c => { if (!target.includes(c)) target.push(c); });
    });
  });
  return merged;
}

function isCustomConcept(macro, sub, concepto) {
  return !!state.data.customCategorias?.[macro]?.[sub]?.includes(concepto);
}

// Rango de fechas [start, end) de un periodo de estadísticas y su periodo anterior equivalente
function periodRange(period, monthKey) {
  const today = localISODate();

  if (period === 'semana') {
    const back = 7 * (ui.statsWeek || 0);
    const start = addDays(today, -6 - back);
    const end = addDays(today, 1 - back);
    const fmt = f => new Date(f + 'T12:00:00').toLocaleDateString('es-CO', { day: 'numeric', month: 'short' }).replace('.', '');
    return {
      start, end, prevStart: addDays(start, -7), prevEnd: start, days: 7,
      label: back ? `${fmt(start)} – ${fmt(addDays(end, -1))}` : 'Últimos 7 días',
      prevLabel: 'la semana anterior', isLatest: !back
    };
  }

  if (period === 'anio') {
    const y = Number(monthKey.slice(0, 4));
    const start = `${y}-01-01`;
    const end = `${y + 1}-01-01`;
    const prevStart = `${y - 1}-01-01`;
    const isCurrent = String(y) === today.slice(0, 4);
    const fullDays = daysBetween(start, end);
    const days = isCurrent ? daysBetween(start, today) + 1 : (start > today ? 0 : fullDays);
    const prevEnd = isCurrent ? addDays(prevStart, days) : start;
    return { start, end, prevStart, prevEnd, days, label: `Año ${y}`, prevLabel: isCurrent ? `${y - 1} a la misma fecha` : `${y - 1}`, isLatest: isCurrent };
  }

  if (period === 'total') {
    const fechas = [...state.data.gastos, ...state.data.ingresos].map(m => m.fecha).filter(isIsoDate).sort();
    const first = fechas[0] || today;
    return { start: null, end: null, days: Math.max(1, daysBetween(first, today) + 1), label: 'Todo el historial', isLatest: true };
  }

  // Mes
  const start = `${monthKey}-01`;
  const end = `${shiftMonth(monthKey, 1)}-01`;
  const prevStart = `${shiftMonth(monthKey, -1)}-01`;
  const curKey = today.slice(0, 7);
  const isCurrent = monthKey === curKey;
  const days = isCurrent ? Number(today.slice(8)) : (monthKey < curKey ? daysInMonth(monthKey) : 0);
  const prevEnd = isCurrent ? (addDays(prevStart, days) < start ? addDays(prevStart, days) : start) : start;
  return {
    start, end, prevStart, prevEnd, days,
    label: monthLabel(monthKey, true), isLatest: isCurrent,
    prevLabel: (isCurrent ? 'los mismos días de ' : '') + monthLabel(shiftMonth(monthKey, -1)).toLowerCase()
  };
}

function downloadFile(filename, content, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ========================================================
// ESTADO
// ========================================================
class AppState {
  constructor() {
    this.load();
  }

  load() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      this.data = saved ? JSON.parse(saved) : JSON.parse(JSON.stringify(DEFAULT_STATE));
    } catch (e) {
      console.error('Error loading state:', e);
      this.data = JSON.parse(JSON.stringify(DEFAULT_STATE));
    }
    this.migrate();
    this.save();
  }

  migrate() {
    const d = this.data;
    if (!Array.isArray(d.gastos)) d.gastos = [];
    if (!Array.isArray(d.ingresos)) d.ingresos = [];
    if (!d.presupuestos || typeof d.presupuestos !== 'object') d.presupuestos = { ...PRESUPUESTOS_DEFAULT };
    if (!d.customCategorias || typeof d.customCategorias !== 'object') d.customCategorias = {};
    if (!d.currency) d.currency = { ...DEFAULT_STATE.currency };
    if (typeof d.googleScriptUrl !== 'string') d.googleScriptUrl = '';
    if (typeof d.sheetsToken !== 'string') d.sheetsToken = '';
    // Tiendas creadas desde Ajustes que aún no tienen compras (solo en este dispositivo)
    if (!Array.isArray(d.tiendasExtra)) d.tiendasExtra = [];
    if (![0, 1, 2].includes(d.sheetsProtocol)) d.sheetsProtocol = 0;
    if (!Array.isArray(d.pendingDeletes)) d.pendingDeletes = [];
    if (typeof d.lastPull !== 'number') d.lastPull = 0;
    d.displayCurrency = 'CAD';
    if (!['COP', 'CAD'].includes(d.registroMoneda)) d.registroMoneda = 'CAD';
    if (!['COP', 'CAD'].includes(d.presupuestoMoneda)) d.presupuestoMoneda = 'COP';
    if (typeof d.sheetsVersion !== 'number') d.sheetsVersion = 0;
    if (!Array.isArray(d.recurrentes)) d.recurrentes = [];
    if (!MEDIOS_PAGO[d.registroMedio]) d.registroMedio = 'debito';
    // Script v7: presupuestos y recurrentes en la hoja
    if (typeof d.presupuestosPendientes !== 'number') d.presupuestosPendientes = 0; // marca de la edición sin enviar (0 = nada)
    if (!Array.isArray(d.pendingRecDeletes)) d.pendingRecDeletes = [];             // ids de recurrentes borrados sin enviar
    if (typeof d.recurrentesEnHoja !== 'boolean') d.recurrentesEnHoja = false;     // ya se hizo la primera sincronización
    // Script v8: cuentas y transferencias
    if (!Array.isArray(d.cuentas) || d.cuentas.length === 0) d.cuentas = defaultAccounts();
    if (!Array.isArray(d.transferencias)) d.transferencias = [];
    if (typeof d.cuentasPendientes !== 'number') d.cuentasPendientes = 0; // marca de la edición sin enviar (0 = nada)
    if (typeof d.registroCuenta !== 'string') d.registroCuenta = '';     // última cuenta usada al registrar
    // Script v9: presupuesto por concepto ({ clave: límite } en presupuestoMoneda; clave = budgetKey)
    if (!d.presupuestosConcepto || typeof d.presupuestosConcepto !== 'object') d.presupuestosConcepto = {};
    if (typeof d.presupuestosConceptoEnHoja !== 'boolean') d.presupuestosConceptoEnHoja = false;
    // Script v10: cambios del catálogo de gastos aún sin enviar, en orden ({ action, body })
    if (!Array.isArray(d.pendingCatalogOps)) d.pendingCatalogOps = [];
    // Marcas que quedaron de ediciones hechas sin una hoja que las reciba
    if (!this.supportsConfig()) d.presupuestosPendientes = 0;
    if (!this.supportsAccounts()) d.cuentasPendientes = 0;
  }

  // ---------- Cuentas (v8) ----------

  accounts() {
    return this.data.cuentas.filter(a => a.activa !== false);
  }

  account(nombre) {
    const k = normalizeText(nombre).trim();
    return k ? this.data.cuentas.find(a => normalizeText(a.nombre).trim() === k) : undefined;
  }

  supportsAccounts() {
    return this.isFullSync() && this.data.sheetsVersion >= 8;
  }

  markAccountsDirty() {
    // Sin un script v8 no hay a dónde enviarlas: no se deja marca, para que al conectar
    // la hoja (si ya tiene cuentas de otro dispositivo) no quede pisada por este
    this.data.cuentasPendientes = this.supportsAccounts() ? this.editStamp() : 0;
    this.save();
    this.pushConfigSoon();
  }

  setAccountStart(nombre, saldo, fecha) {
    const acc = this.account(nombre);
    if (!acc) return;
    acc.saldo = Math.round(Number(saldo) * 100) / 100;
    acc.fecha = isIsoDate(fecha) ? fecha : localISODate();
    this.markAccountsDirty();
  }

  // Movimientos de una cuenta desde su saldo inicial: [{ kind, item, signed }] (signed en CAD:
  // + suma al saldo de débito/efectivo; en crédito, + aumenta la deuda)
  accountMovements(nombre, { all = false } = {}) {
    const acc = this.account(nombre);
    if (!acc) return [];
    const credit = acc.tipo === 'credito';
    const from = !all && isIsoDate(acc.fecha) ? acc.fecha : '';
    const same = n => normalizeText(n).trim() === normalizeText(acc.nombre).trim();
    const out = [];
    const push = (kind, item, sign) => {
      if (from && String(item.fecha || '') < from) return;
      out.push({ kind, item, signed: sign * itemCAD(item) });
    };
    this.data.gastos.forEach(g => { if (same(g.cuenta)) push('gasto', g, credit ? 1 : -1); });
    this.data.ingresos.forEach(i => { if (same(i.cuenta)) push('ingreso', i, credit ? -1 : 1); });
    this.data.transferencias.forEach(t => {
      if (same(t.cuentaOrigen)) push('salida', t, credit ? 1 : -1);
      if (same(t.cuentaDestino)) push('entrada', t, credit ? -1 : 1);
    });
    return out.sort((a, b) => sortMovements(a.item, b.item));
  }

  // Totales en CAD de las cuentas activas: { disponible, deuda, neto }
  accountsTotals() {
    let disponible = 0;
    let deuda = 0;
    this.accounts().forEach(a => {
      const b = this.accountBalance(a.nombre);
      if (a.tipo === 'credito') deuda += b; else disponible += b;
    });
    const r = n => Math.round(n * 100) / 100;
    return { disponible: r(disponible), deuda: r(deuda), neto: r(disponible - deuda) };
  }

  // Cuadre: de "ingresos − gastos" (todo el historial, en CAD) al saldo neto de las cuentas.
  // Cada movimiento queda en una sola fila: contado en una cuenta activa, sin cuenta, en una
  // cuenta inactiva o que no existe, o anterior a la fecha del saldo inicial de su cuenta.
  accountsReconcile() {
    const r = n => Math.round(n * 100) / 100;
    const rows = { total: 0, sinCuenta: 0, otraCuenta: 0, antes: 0, saldos: 0, ajustes: 0, transf: 0 };
    const counts = { sinCuenta: 0, otraCuenta: 0, antes: 0, ajustes: 0, transf: 0 };
    const where = (nombre, fecha) => {
      if (!normalizeText(nombre).trim()) return 'sinCuenta';
      const acc = this.account(nombre);
      if (!acc || acc.activa === false) return 'otraCuenta';
      if (isIsoDate(acc.fecha) && String(fecha || '') < acc.fecha) return 'antes';
      return 'ok';
    };
    const mov = (item, sign) => {
      const v = sign * itemCAD(item);
      rows.total += v;
      const w = where(item.cuenta, item.fecha);
      if (w !== 'ok') { rows[w] -= v; counts[w] += 1; }
    };
    this.data.gastos.forEach(g => mov(g, -1));
    this.data.ingresos.forEach(i => mov(i, 1));
    this.accounts().forEach(a => { rows.saldos += (a.tipo === 'credito' ? -1 : 1) * Number(a.saldo || 0); });
    // Transferencias: entre dos cuentas contadas se compensan; los ajustes y las que tocan una
    // cuenta fuera del cálculo sí cambian el total
    this.data.transferencias.forEach(t => {
      const v = itemCAD(t);
      const net = (where(t.cuentaDestino, t.fecha) === 'ok' ? v : 0) - (where(t.cuentaOrigen, t.fecha) === 'ok' ? v : 0);
      if (Math.abs(net) < 0.005) return;
      const k = t.cuentaOrigen === AJUSTE_SALDO || t.cuentaDestino === AJUSTE_SALDO ? 'ajustes' : 'transf';
      rows[k] += net;
      counts[k] += 1;
    });
    Object.keys(rows).forEach(k => { rows[k] = r(rows[k]); });
    // Diferencia que no viene de los saldos iniciales ni de las fechas de inicio: movimientos
    // fuera de las cuentas, ajustes de saldo y transferencias con cuentas fuera del cálculo
    const diff = r(rows.sinCuenta + rows.otraCuenta + rows.ajustes + rows.transf);
    return { rows, counts, neto: this.accountsTotals().neto, diff };
  }

  // Movimientos que no entran en ningún saldo: sin cuenta, o con una cuenta inactiva o que ya no existe
  movementsOutsideAccounts() {
    const c = { sinCuenta: 0, otraCuenta: 0 };
    [...this.data.gastos, ...this.data.ingresos].forEach(m => {
      if (!normalizeText(m.cuenta).trim()) c.sinCuenta += 1;
      else { const a = this.account(m.cuenta); if (!a || a.activa === false) c.otraCuenta += 1; }
    });
    return c;
  }

  // Saldo en CAD: lo disponible en débito/efectivo, lo que se debe en crédito
  accountBalance(nombre) {
    const acc = this.account(nombre);
    if (!acc) return 0;
    return Math.round((Number(acc.saldo || 0) + this.accountMovements(nombre).reduce((a, m) => a + m.signed, 0)) * 100) / 100;
  }

  save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
    } catch (e) {
      console.error('Error saving state:', e);
      showToast('No se pudo guardar en este dispositivo', 'error');
    }
  }

  // Recibe un monto en COP y lo muestra en la moneda elegida (CAD o COP)
  formatMoney(amountCOP, opts) {
    return formatCurrency(toDisplay(Number(amountCOP || 0)), displayCurrency(), opts);
  }

  gastosEntre(start, end) {
    return this.data.gastos.filter(g => inRange(g.fecha, start, end));
  }

  ingresosEntre(start, end) {
    return this.data.ingresos.filter(i => inRange(i.fecha, start, end));
  }

  monthBounds(key) {
    return [`${key}-01`, `${shiftMonth(key, 1)}-01`];
  }

  getGastosMes(key) {
    return sumValor(this.gastosEntre(...this.monthBounds(key)));
  }

  getIngresosMes(key) {
    return sumValor(this.ingresosEntre(...this.monthBounds(key)));
  }

  getBalanceTotal() {
    return sumValor(this.data.ingresos) - sumValor(this.data.gastos);
  }

  macroTotals(gastos) {
    const totals = {};
    macroList().forEach(macro => { totals[macro] = 0; });
    gastos.forEach(g => {
      if (totals[g.macroCategoria] !== undefined) totals[g.macroCategoria] += itemCOP(g);
    });
    return totals;
  }

  // Los presupuestos se guardan en la moneda en que se editaron (presupuestoMoneda);
  // para comparar con los gastos se pasan a COP.
  budgetToCOP(v) {
    return this.data.presupuestoMoneda === 'CAD' ? Number(v || 0) * cadRate() : Number(v || 0);
  }

  // Límite de una macro-categoría: la suma de sus conceptos si alguno tiene límite;
  // si no, el límite general de la macro-categoría
  budgetCOP(macro) {
    const concepts = this.conceptBudgetsOf(macro);
    if (concepts.length) return concepts.reduce((a, c) => a + this.budgetToCOP(c.limite), 0);
    return this.budgetToCOP(this.data.presupuestos[macro]);
  }

  // [{ macro, sub, concepto, limite }] con límite > 0 (de una macro, o todos)
  conceptBudgetsOf(macro, sub) {
    return Object.entries(this.data.presupuestosConcepto)
      .map(([k, limite]) => { const [m, sb, c] = JSON.parse(k); return { macro: m, sub: sb, concepto: c, limite: Number(limite) }; })
      .filter(x => x.limite > 0 && (macro === undefined || x.macro === macro) && (sub === undefined || x.sub === sub));
  }

  conceptBudgetCOP(macro, sub, concepto) {
    return this.budgetToCOP(this.data.presupuestosConcepto[budgetKey(macro, sub, concepto)]);
  }

  // Si se edita en otra moneda, todos los límites (generales y por concepto) pasan a ella
  ensureBudgetCurrency(cur) {
    if (this.data.presupuestoMoneda === cur) return;
    const conv = v => {
      const cop = this.budgetToCOP(v);
      return cur === 'CAD' ? Math.round((cop / cadRate()) * 100) / 100 : Math.round(cop);
    };
    Object.keys(this.data.presupuestos).forEach(m => { this.data.presupuestos[m] = conv(this.data.presupuestos[m]); });
    Object.keys(this.data.presupuestosConcepto).forEach(k => { this.data.presupuestosConcepto[k] = conv(this.data.presupuestosConcepto[k]); });
    this.data.presupuestoMoneda = cur;
  }

  // Límite de un concepto en la moneda mostrada; null o 0 lo quita
  setConceptBudget(macro, sub, concepto, amountDisplay) {
    const cur = displayCurrency();
    this.ensureBudgetCurrency(cur);
    const k = budgetKey(macro, sub, concepto);
    if (!amountDisplay) delete this.data.presupuestosConcepto[k];
    else this.data.presupuestosConcepto[k] = cur === 'CAD' ? Math.round(amountDisplay * 100) / 100 : Math.round(amountDisplay);
    this.markBudgetsDirty();
  }

  // Gastado que se compara con el presupuesto. En una macro-categoría con límites por concepto
  // solo cuentan los conceptos con límite; lo demás va aparte (fuera = sin límite).
  // Devuelve { spent: { macro: COP }, fuera: { macro: COP } }
  budgetSpent(gastos) {
    const spent = {};
    const fuera = {};
    macroList().forEach(m => { spent[m] = 0; fuera[m] = 0; });
    const budgeted = this.conceptBudgetsOf();
    const keys = new Set(budgeted.map(c => budgetKey(c.macro, c.sub, c.concepto)));
    const byConcept = new Set(budgeted.map(c => c.macro));
    gastos.forEach(g => {
      const m = g.macroCategoria;
      if (spent[m] === undefined) return;
      if (!byConcept.has(m) || keys.has(budgetKey(m, g.subcategoria, g.concepto))) spent[m] += itemCOP(g);
      else fuera[m] += itemCOP(g);
    });
    return { spent, fuera };
  }

  // v10: el catálogo de gastos se edita desde la app (sin Sheets, se edita solo en este dispositivo)
  supportsCatalogEdit() {
    return this.isFullSync() && this.data.sheetsVersion >= 10;
  }

  // v12: columna Tienda en Registro de Gastos (y renombrar tiendas en la hoja)
  supportsStores() {
    return this.isFullSync() && this.data.sheetsVersion >= 12;
  }

  // v13: pestaña Tiendas (las creadas desde Ajustes se comparten aunque no tengan compras)
  supportsStoreList() {
    return this.isFullSync() && this.data.sheetsVersion >= 13;
  }

  canEditCatalog() {
    return !this.data.googleScriptUrl || this.supportsCatalogEdit();
  }

  queueCatalogOp(action, body) {
    if (!this.supportsCatalogEdit()) return;
    this.data.pendingCatalogOps.push({ action, body });
    this.save();
    this.pushConfigSoon();
  }

  supportsConceptBudgets() {
    return this.isFullSync() && this.data.sheetsVersion >= 9;
  }

  getGlobalBudget() {
    // Solo las macro-categorías vigentes (las borradas del catálogo no cuentan)
    return macroList().reduce((a, macro) => a + this.budgetCOP(macro), 0);
  }

  // Guarda un límite escrito en la moneda que se está mostrando. Si esa moneda no es la de
  // los presupuestos, todos se convierten a ella para que queden fijos en esa moneda.
  setBudget(macro, amountDisplay) {
    const cur = displayCurrency();
    this.ensureBudgetCurrency(cur);
    this.data.presupuestos[macro] = cur === 'CAD' ? Math.round(amountDisplay * 100) / 100 : Math.round(amountDisplay);
    this.markBudgetsDirty();
  }

  // ---------- Presupuestos y recurrentes en la hoja (script v7) ----------
  // Regla de conflictos: cada cambio hecho en la app se envía a la hoja (o queda en cola sin
  // conexión) y al sincronizar la hoja manda, salvo lo que este dispositivo aún no ha enviado.
  // Así, lo último que llega a la hoja gana. Si la pestaña Presupuestos está vacía se suben
  // los de la app; la primera vez, los recurrentes de la app se suman a los de la hoja.

  supportsConfig() {
    return this.isFullSync() && this.data.sheetsVersion >= 7;
  }

  // Cada edición lleva una marca: si cambia mientras se envía, sigue pendiente
  editStamp() {
    this._stamp = Math.max(Date.now(), (this._stamp || 0) + 1);
    return this._stamp;
  }

  markBudgetsDirty() {
    // Igual que las cuentas: solo hay cambio pendiente si hay un script v7+ que lo reciba.
    // Si al conectar la hoja está vacía, se suben los de la app (mergeConfig).
    this.data.presupuestosPendientes = this.supportsConfig() ? this.editStamp() : 0;
    this.save();
    this.pushConfigSoon();
  }

  markRecurringDirty(tpl) {
    tpl.synced = false;
    tpl.editado = this.editStamp();
    this.save();
    this.pushConfigSoon();
  }

  deleteRecurring(id) {
    this.data.recurrentes = this.data.recurrentes.filter(t => t.id !== id);
    if (!this.data.pendingRecDeletes.includes(id)) this.data.pendingRecDeletes.push(id);
    this.save();
    this.pushConfigSoon();
  }

  configPendingCount() {
    if (!this.supportsConfig()) return 0;
    return this.data.pendingCatalogOps.length
      + (this.data.presupuestosPendientes ? 1 : 0)
      + (this.supportsAccounts() && this.data.cuentasPendientes ? 1 : 0)
      + this.data.recurrentes.filter(t => t.synced === false).length
      + this.data.pendingRecDeletes.length;
  }

  recurringPayload(tpl) {
    const d = tpl.datos;
    const gasto = tpl.type === 'gasto';
    return {
      id: tpl.id,
      type: tpl.type,
      categoria: (gasto ? d.macroCategoria : d.tipoIngreso) || '',
      subcategoria: gasto ? d.subcategoria || '' : '',
      concepto: d.concepto || '',
      nota: d.nota || '',
      monto: d.moneda === 'CAD' ? Number(d.montoOriginal) : Number(d.valor),
      moneda: d.moneda === 'CAD' ? 'CAD' : 'COP',
      medioPago: gasto ? MEDIOS_PAGO[d.medioPago]?.label || '' : '',
      cuenta: d.cuenta || '',
      dia: tpl.dia,
      modo: tpl.modo,
      activo: tpl.activo,
      ultimo: tpl.ultimo
    };
  }

  remoteToTemplate(r, prev) {
    const gasto = r.type !== 'ingreso';
    const cad = r.moneda === 'CAD';
    const monto = toAmount(r.monto);
    return {
      id: String(r.id),
      type: gasto ? 'gasto' : 'ingreso',
      modo: r.modo === 'auto' ? 'auto' : 'proponer',
      activo: r.activo !== false,
      dia: Math.min(Math.max(Math.round(Number(r.dia)) || 1, 1), 31),
      // Fila agregada a mano sin "Último mes": se empieza por el mes en curso
      ultimo: /^\d{4}-\d{2}$/.test(r.ultimo || '') ? r.ultimo : shiftMonth(currentMonthKey(), -1),
      datos: {
        macroCategoria: gasto ? r.categoria || 'Necesidades' : undefined,
        subcategoria: gasto ? r.subcategoria || 'Varios' : undefined,
        tipoIngreso: gasto ? undefined : r.categoria || 'Laboral',
        concepto: r.concepto || '',
        nota: r.nota || '',
        moneda: cad ? 'CAD' : 'COP',
        medioPago: gasto ? normalizeMedio(r.medioPago) : undefined,
        cuenta: r.cuenta || prev?.datos?.cuenta || undefined,
        montoOriginal: cad ? monto : undefined,
        valor: cad ? Math.round(monto * cadRate()) : Math.round(monto)
      },
      creado: prev?.creado || Date.now(),
      synced: true
    };
  }

  // Envía en segundo plano lo editado (sin esperar a la próxima sincronización)
  pushConfigSoon() {
    if (!this.supportsConfig() || !navigator.onLine) return;
    clearTimeout(this._configTimer);
    this._configTimer = setTimeout(() => this.pushConfig().then(() => { renderNotifications(); renderSettingsNotices(); }), 300);
  }

  // Envía borrados, presupuestos y recurrentes pendientes (uno a la vez, en orden)
  pushConfig() {
    this._configPush = (this._configPush || Promise.resolve()).then(() => this.pushConfigNow());
    return this._configPush;
  }

  async pushConfigNow() {
    if (!this.supportsConfig()) return;
    // Primero el catálogo: presupuestos y recurrentes ya usan los nombres nuevos
    while (this.data.pendingCatalogOps.length && this.supportsCatalogEdit()) {
      const op = this.data.pendingCatalogOps[0];
      const r = await this.callSheets({ action: op.action, ...op.body });
      if (r.network) return;
      this.data.pendingCatalogOps.shift();
      this.save();
      // Rechazado por la hoja: se descarta (al sincronizar vuelve el catálogo de la hoja)
      if (!r.ok) showToast(`La hoja no aplicó el cambio del catálogo: ${r.error || 'error desconocido'}`, 'error');
    }
    const ids = [...this.data.pendingRecDeletes];
    if (ids.length) {
      const r = await this.callSheets({ action: 'deleteRecurring', ids });
      if (!r.ok) return;
      this.data.pendingRecDeletes = this.data.pendingRecDeletes.filter(id => !ids.includes(id));
      this.save();
    }
    const stamp = this.data.presupuestosPendientes;
    if (stamp) {
      const body = { action: 'setBudgets', currency: this.data.presupuestoMoneda, budgets: { ...this.data.presupuestos } };
      // Script v9: también los límites por concepto (un script anterior los ignora)
      if (this.supportsConceptBudgets()) body.conceptBudgets = this.conceptBudgetsOf().map(c => ({ macro: c.macro, subcategoria: c.sub, concepto: c.concepto, limite: c.limite }));
      const r = await this.callSheets(body);
      if (r.network) return;
      if (r.ok && this.data.presupuestosPendientes === stamp) this.data.presupuestosPendientes = 0;
      this.save();
    }
    const accStamp = this.data.cuentasPendientes;
    if (accStamp && this.supportsAccounts()) {
      const r = await this.callSheets({ action: 'setAccounts', accounts: this.data.cuentas.map(a => ({ nombre: a.nombre, tipo: a.tipo, titular: a.titular, saldo: a.saldo, fecha: a.fecha, activa: a.activa !== false })) });
      if (r.network) return;
      if (r.ok && this.data.cuentasPendientes === accStamp) this.data.cuentasPendientes = 0;
      this.save();
    }
    const dirty = this.data.recurrentes.filter(t => t.synced === false);
    if (dirty.length) {
      const sent = dirty.map(t => [t, t.editado]);
      const r = await this.callSheets({ action: 'upsertRecurring', items: dirty.map(t => this.recurringPayload(t)) });
      if (!r.ok) return;
      sent.forEach(([t, editado]) => { if (t.editado === editado) t.synced = true; });
      this.save();
    }
  }

  // Combina los presupuestos y recurrentes de la hoja con los de la app.
  // Devuelve true si quedó algo por enviar (p. ej. la primera vez).
  mergeConfig(remote) {
    // Presupuestos: la hoja manda, salvo una edición local sin enviar
    if (!this.data.presupuestosPendientes) {
      const rows = remote.budgets.filter(b => b && b.macro);
      const conceptRows = rows.filter(b => b.concepto);
      const v9 = this.supportsConceptBudgets();
      if (rows.length === 0) {
        this.data.presupuestosPendientes = this.editStamp(); // hoja vacía: se suben los de la app
      } else {
        const cur = rows[0].moneda === 'COP' ? 'COP' : 'CAD';
        const fix = b => {
          const v = toAmount(b.limite);
          const from = b.moneda === 'COP' ? 'COP' : 'CAD';
          const conv = from === cur ? v : cur === 'CAD' ? v / cadRate() : v * cadRate();
          return cur === 'CAD' ? Math.round(conv * 100) / 100 : Math.round(conv);
        };
        // Primera vez con la v9: si la hoja aún no tiene conceptos, se conservan y se suben los de la app
        const keepLocalConcepts = !v9 || (!this.data.presupuestosConceptoEnHoja && conceptRows.length === 0 && this.conceptBudgetsOf().length > 0);
        if (keepLocalConcepts && v9) this.data.presupuestosPendientes = this.editStamp();
        if (keepLocalConcepts && this.data.presupuestoMoneda !== cur) this.ensureBudgetCurrency(cur);
        const presupuestos = {};
        rows.filter(b => !b.concepto).forEach(b => { presupuestos[b.macro] = fix(b); });
        this.data.presupuestos = presupuestos;
        if (!keepLocalConcepts) {
          const pc = {};
          conceptRows.forEach(b => { pc[budgetKey(b.macro, b.subcategoria || '', b.concepto)] = fix(b); });
          this.data.presupuestosConcepto = pc;
        }
        this.data.presupuestoMoneda = cur;
      }
      if (v9) this.data.presupuestosConceptoEnHoja = true;
    }

    // Cuentas (v8): la hoja manda, salvo una edición local sin enviar; si está vacía se suben las de la app
    if (this.supportsAccounts() && Array.isArray(remote.accounts) && !this.data.cuentasPendientes) {
      const rows = remote.accounts.filter(a => a && a.nombre);
      if (rows.length === 0) {
        this.data.cuentasPendientes = this.editStamp();
      } else {
        this.data.cuentas = rows.map(a => ({
          nombre: String(a.nombre),
          tipo: TIPOS_CUENTA[a.tipo] ? a.tipo : accountTypeFromName(a.nombre),
          titular: a.titular || accountOwnerFromName(a.nombre),
          saldo: toAmount(a.saldo),
          fecha: isIsoDate(a.fecha) ? a.fecha : '',
          activa: a.activa !== false
        }));
      }
    }

    // Recurrentes, por id
    const firstTime = !this.data.recurrentesEnHoja;
    const deleted = new Set(this.data.pendingRecDeletes);
    const localById = new Map(this.data.recurrentes.map(t => [t.id, t]));
    const remoteIds = new Set();
    const merged = [];
    remote.recurring.forEach(r => {
      if (!r || !r.id || deleted.has(String(r.id))) return;
      remoteIds.add(String(r.id));
      const prev = localById.get(String(r.id));
      if (prev && prev.synced === false) {
        // Edición local sin enviar: se conserva (sin retroceder el último mes registrado)
        if (r.ultimo > prev.ultimo) prev.ultimo = r.ultimo;
        merged.push(prev);
        return;
      }
      const tpl = this.remoteToTemplate(r, prev);
      // Un mes ya registrado u omitido en este dispositivo no se vuelve a proponer
      if (prev && prev.ultimo > tpl.ultimo) {
        tpl.ultimo = prev.ultimo;
        tpl.synced = false;
        tpl.editado = this.editStamp();
      }
      merged.push(tpl);
    });
    this.data.recurrentes.forEach(t => {
      if (remoteIds.has(t.id)) return;
      if (t.synced === false) merged.push(t);       // creado aquí, aún sin enviar
      else if (firstTime) {                          // la primera vez se suben los de la app
        t.synced = false;
        t.editado = this.editStamp();
        merged.push(t);
      }                                              // si no, se borró en la hoja u otro dispositivo
    });
    this.data.recurrentes = merged;
    this.data.recurrentesEnHoja = true;
    return this.configPendingCount() > 0;
  }

  list(type) {
    return type === 'gasto' ? this.data.gastos : type === 'transferencia' ? this.data.transferencias : this.data.ingresos;
  }

  find(type, id) {
    return this.list(type).find(m => m.id === id);
  }

  payload(type, item) {
    // Moneda original (el script v3 la guarda en columnas aparte; los anteriores la ignoran)
    const currency = item.moneda === 'CAD'
      ? { currency: 'CAD', originalAmount: item.montoOriginal, rate: item.tasa }
      : { currency: 'COP', originalAmount: '', rate: '' };
    if (type === 'transferencia') {
      return {
        type: 'transferencia',
        id: item.id,
        date: item.fecha,
        fromAccount: item.cuentaOrigen,
        toAccount: item.cuentaDestino,
        amount: item.valor,
        note: item.nota || '',
        ...currency
      };
    }
    // Cuenta (v8): el script v7 la ignora
    const account = item.cuenta ? { account: item.cuenta } : {};
    if (type === 'gasto') {
      return {
        type: "gasto",
        id: item.id,
        date: item.fecha,
        macroCategory: item.macroCategoria,
        subcategory: item.subcategoria,
        concept: item.concepto,
        amount: item.valor,
        note: item.nota || "",
        paymentMethod: item.nota || "", // nombre que usaba el script antiguo
        paymentType: MEDIOS_PAGO[item.medioPago]?.label || "",
        store: item.tienda || "", // v12: un script anterior lo ignora
        ...account,
        ...currency
      };
    }
    return {
      type: "ingreso",
      id: item.id,
      date: item.fecha,
      incomeType: item.tipoIngreso,
      concept: item.concepto,
      amount: item.valor,
      note: item.nota || "",
      paymentMethod: item.nota || "",
      ...account,
      ...currency
    };
  }

  async addMovement(type, item) {
    item.id = item.id || newId(type === 'gasto' ? 'tx_g_' : type === 'transferencia' ? 'tx_t_' : 'tx_i_');
    item.fecha = isIsoDate(item.fecha) ? item.fecha : localISODate();
    item.createdAt = Date.now();
    item.synced = false; // pendiente hasta que llegue a Google Sheets
    item.editado = this.editStamp();
    this.list(type).unshift(item);
    this.save();

    if (this.data.googleScriptUrl) {
      await this.syncItem(type, item);
    }
    return item;
  }

  updateMovement(type, id, changes) {
    const item = this.find(type, id);
    if (!item) return null;
    Object.assign(item, changes);
    item.editado = this.editStamp(); // si había un envío en curso, esta versión sigue pendiente
    // Con el script v2 la edición también se envía a Sheets
    if (this.isFullSync()) item.synced = false;
    this.save();
    return item;
  }

  deleteMovement(type, id) {
    const item = this.find(type, id);
    if (type === 'gasto') this.data.gastos = this.data.gastos.filter(g => g.id !== id);
    else if (type === 'transferencia') this.data.transferencias = this.data.transferencias.filter(t => t.id !== id);
    else this.data.ingresos = this.data.ingresos.filter(i => i.id !== id);
    // También si se está enviando por primera vez: ese envío puede crearlo en la hoja. El borrado
    // queda pendiente (así una lectura de la hoja no lo trae de vuelta) y syncItemNow lo envía
    // en cuanto termina ese envío, en orden.
    const sending = this._inFlight?.has(`${type}:${id}`);
    if (item && (item.remote || sending) && this.isFullSync()) this.addPendingDelete(type, id);
    this.save();
  }

  addPendingDelete(type, id) {
    if (!this.data.pendingDeletes.some(p => p.type === type && p.id === id)) this.data.pendingDeletes.push({ type, id });
  }

  // Envía un borrado pendiente; lo quita de la lista si la hoja respondió bien
  async sendDelete(d) {
    const r = await this.callSheets({ action: 'delete', type: d.type, id: d.id });
    if (r.ok) {
      this.data.pendingDeletes = this.data.pendingDeletes.filter(p => !(p.type === d.type && p.id === d.id));
      this.save();
    }
    return r;
  }

  clearAllMovements() {
    this.data.gastos = [];
    this.data.ingresos = [];
    this.data.transferencias = [];
    this.data.pendingDeletes = [];
    this.save();
  }

  // true cuando el Apps Script soporta editar y borrar (protocolo v2)
  isFullSync() {
    return !!this.data.googleScriptUrl && this.data.sheetsProtocol === 2;
  }

  getPending() {
    return [
      ...this.data.gastos.filter(g => g.synced === false).map(item => ({ type: 'gasto', item })),
      ...this.data.ingresos.filter(i => i.synced === false).map(item => ({ type: 'ingreso', item })),
      // Las transferencias solo se envían a un script v8 (los anteriores no tienen dónde guardarlas)
      ...(this.supportsAccounts() ? this.data.transferencias.filter(t => t.synced === false).map(item => ({ type: 'transferencia', item })) : [])
    ];
  }

  pendingCount() {
    return this.getPending().length + (this.isFullSync() ? this.data.pendingDeletes.length : 0) + this.configPendingCount();
  }

  // Los envíos van de uno en uno y en orden: así una edición nunca llega a la hoja antes que
  // la versión anterior del mismo registro
  syncItem(type, item) {
    this._syncQueue = (this._syncQueue || Promise.resolve()).then(() => this.syncItemNow(type, item));
    return this._syncQueue;
  }

  async syncItemNow(type, item) {
    if (type === 'transferencia' && !this.supportsAccounts()) return false;
    // Borrado mientras esperaba su turno: no se vuelve a crear en la hoja
    if (this.find(type, item.id) !== item) return false;
    // Ya lo envió una llamada anterior de la cola (con su versión más reciente)
    if (item.synced === true) return true;
    const stamp = item.editado;
    const key = `${type}:${item.id}`;
    (this._inFlight = this._inFlight || new Set()).add(key);
    let ok;
    try {
    if (this.isFullSync()) {
      const r = await this.callSheets({ action: 'upsert', ...this.payload(type, item) });
      ok = r.ok === true;
      // La hoja respondió pero rechazó el registro (p. ej. una lista desplegable): se guarda el motivo
      if (!ok && !r.network && !r.auth) {
        item.syncError = r.error || 'La hoja rechazó el registro';
        this.save();
      }
    } else {
      ok = await this.legacyPost(this.payload(type, item));
    }
    } finally {
      this._inFlight.delete(key);
    }
    // Se borró mientras se enviaba: el envío pudo crearlo en la hoja, así que se borra allí ahora
    if (this.find(type, item.id) !== item) {
      if (ok && this.isFullSync()) {
        this.addPendingDelete(type, item.id);
        this.save();
        await this.sendDelete({ type, id: item.id });
      }
      return false;
    }
    if (ok) {
      if (this.isFullSync()) item.remote = true;
      // Si se editó mientras se enviaba, la versión nueva sigue pendiente
      if (item.editado === stamp) {
        item.synced = true;
        delete item.syncError;
      }
      this.save();
    }
    return ok;
  }

  // Envía borrados y registros pendientes; devuelve cuántos cambios siguen sin enviarse
  async resendPending() {
    if (!this.data.googleScriptUrl) return this.pendingCount();
    if (this.isFullSync()) {
      for (const d of [...this.data.pendingDeletes]) {
        // Si su primer envío sigue en curso, lo borra syncItemNow al terminar (después, no antes)
        if (this._inFlight?.has(`${d.type}:${d.id}`)) continue;
        const r = await this.sendDelete(d);
        if (!r.ok && (r.network || r.auth)) break;
      }
    }
    for (const p of this.getPending()) {
      if (!(await this.syncItem(p.type, p.item)) && (!this.isFullSync() || this.authError)) break;
    }
    await this.pushConfig();
    return this.pendingCount();
  }

  // Protocolo v2: POST con JSON en text/plain (petición "simple", sin preflight CORS),
  // así la app puede leer la respuesta del script y saber si guardó.
  async callSheets(body) {
    try {
      const res = await fetch(this.data.googleScriptUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        // fx: tasa CAD→COP de hoy; el script v4 la usa para guardar la hoja en CAD
        // Solo con una tasa real (no la aproximada de partida): el script la guarda y la usa para migrar
        body: JSON.stringify({ ...body, ...(CONVERTER_STATE.lastUpdated ? { fx: Math.round(cadRate() * 100) / 100 } : {}), ...(this.data.sheetsToken ? { token: this.data.sheetsToken } : {}) })
      });
      const data = await res.json();
      if (!data || data.ok !== true) console.warn('Google Sheets respondió con error:', data);
      // La clave falta o no coincide: no es culpa de ningún registro; se avisa en Ajustes
      if (data && data.ok === false && data.auth) {
        if (this.authError !== data.error) { this.authError = data.error; renderSettingsNotices?.(); }
      } else if (data && data.ok === true && this.authError) {
        this.authError = null;
        renderSettingsNotices?.();
      }
      return data || { ok: false, error: 'Respuesta vacía' };
    } catch (err) {
      console.error('Error al comunicarse con Google Sheets:', err);
      return { ok: false, error: 'Sin conexión con Google Sheets', network: true };
    }
  }

  // Script antiguo: POST no-cors. La respuesta es opaca, así que solo se detectan fallos de red.
  async legacyPost(payload) {
    try {
      await fetch(this.data.googleScriptUrl, {
        method: "POST",
        mode: "no-cors",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      return true;
    } catch (err) {
      console.error("Error al sincronizar con Google Sheets:", err);
      return false;
    }
  }

  // Averigua qué versión del script hay detrás de la URL. Se usa GET para no enviarle
  // al script antiguo un POST que no entiende (podría crear filas vacías).
  async detectProtocol() {
    let data = null;
    try {
      const res = await fetch(this.data.googleScriptUrl);
      data = await res.json();
    } catch (err) {
      console.error('No se pudo consultar el script:', err);
      return { protocol: this.data.sheetsProtocol || 0, error: 'No se pudo conectar con el script' };
    }

    let protocol = 0;
    let error = null;
    if (data && data.version >= 2) {
      protocol = 2;
      this.data.sheetsVersion = data.version;
    } else if (data && data.ok === false && /clave/i.test(data.error || '')) {
      // Script v2+ con clave: se confirma por POST
      const ping = await this.callSheets({ action: 'ping' });
      if (ping.ok) {
        protocol = 2;
        this.data.sheetsVersion = ping.version || 2;
      } else {
        error = ping.error || 'Clave incorrecta';
      }
    } else if (data && Array.isArray(data.gastos)) {
      protocol = 1;
    } else {
      error = 'La URL no responde como el script de GastosApp';
    }

    if (protocol) {
      this.data.sheetsProtocol = protocol;
      this.save();
    }
    return { protocol, error };
  }

  remoteToLocal(type, r, i) {
    if (Array.isArray(r)) {
      // Script antiguo: filas sin id
      return type === 'gasto'
        ? { id: "tx_g_gs_" + i, fecha: normalizeSheetDate(r[0]), valor: toAmount(r[1]), macroCategoria: r[2] || "Necesidades", subcategoria: r[3] || "Varios", concepto: r[4] || "", nota: r[5] || "", synced: true }
        : { id: "tx_i_gs_" + i, fecha: normalizeSheetDate(r[0]), valor: toAmount(r[1]), tipoIngreso: r[2] || "Laboral", concepto: r[3] || "", nota: r[4] || "", synced: true };
    }
    const base = { id: String(r.id), fecha: normalizeSheetDate(String(r.fecha || '')), valor: toAmount(r.valor), concepto: r.concepto || "", nota: r.nota || "", synced: true, remote: true };
    // Movimientos creados por un recurrente (en este u otro dispositivo): rec_<plantilla>_<mes>
    if (base.id.startsWith('rec_')) base.recurrenteId = base.id.split('_')[1];
    const medio = normalizeMedio(r.medioPago);
    if (medio) base.medioPago = medio;
    if (r.cuenta) base.cuenta = String(r.cuenta);
    if (r.moneda === 'CAD' && toAmount(r.montoOriginal) > 0) {
      Object.assign(base, { moneda: 'CAD', montoOriginal: toAmount(r.montoOriginal), tasa: toAmount(r.tasa) || (base.valor / toAmount(r.montoOriginal)) });
    } else if (r.moneda === 'COP') {
      base.moneda = 'COP';
    }
    if (type === 'transferencia') return { ...base, cuentaOrigen: String(r.cuentaOrigen || ''), cuentaDestino: String(r.cuentaDestino || '') };
    if (type === 'gasto' && String(r.tienda || '').trim()) base.tienda = String(r.tienda).trim();
    return type === 'gasto'
      ? { ...base, macroCategoria: r.macroCategoria || "Necesidades", subcategoria: r.subcategoria || "Varios" }
      : { ...base, tipoIngreso: r.tipoIngreso || "Laboral" };
  }

  // Sincroniza en ambos sentidos: primero envía los cambios locales y luego trae la hoja.
  // Los registros que aún no se pudieron enviar se conservan tal como están en la app.
  async fetchFromGoogleSheets({ silent = false } = {}) {
    if (!this.data.googleScriptUrl) {
      if (!silent) showToast("Configura primero la URL de tu Google Apps Script", 'error');
      return false;
    }
    if (this._pulling) return this._pulling;

    this._pulling = (async () => {
      try {
        if (!silent) showToast("Sincronizando con Google Sheets...", 'info');
        if (!this.data.sheetsProtocol) {
          const det = await this.detectProtocol();
          if (!det.protocol) throw new Error(det.error);
        }

        await ensureFreshRate();
        const hadAccounts = this.supportsAccounts();
        await this.resendPending();

        let remote;
        if (this.isFullSync()) {
          remote = await this.callSheets({ action: 'list' });
          if (!remote.ok) throw new Error(remote.error || 'Respuesta inválida del script');
          // Así se nota cuando se publica una versión nueva del script
          if (typeof remote.version === 'number') this.data.sheetsVersion = remote.version;
        } else {
          const res = await fetch(this.data.googleScriptUrl);
          remote = await res.json();
          // Filas de encabezado del script antiguo
          if (Array.isArray(remote.gastos)) remote.gastos = remote.gastos.slice(1).filter(r => r[0] && r[1]);
          if (Array.isArray(remote.ingresos)) remote.ingresos = remote.ingresos.slice(1).filter(r => r[0] && r[1]);
        }

        // Script v6: catálogo de la hoja (BDGastos / BDIngresos)
        // (si hay cambios del catálogo sin enviar, se conserva el de la app hasta enviarlos)
        if (remote.catalog && (remote.catalog.gasto || remote.catalog.ingreso) && !this.data.pendingCatalogOps.length) {
          const prevCatalog = JSON.stringify(this.data.catalogoSheets && [this.data.catalogoSheets.gasto, this.data.catalogoSheets.ingreso]);
          this.data.catalogoSheets = { gasto: remote.catalog.gasto || null, ingreso: remote.catalog.ingreso || null, actualizado: Date.now() };
          // El formulario de registro no se redibuja con renderAll(): se actualiza si cambió el catálogo
          if (prevCatalog !== JSON.stringify([this.data.catalogoSheets.gasto, this.data.catalogoSheets.ingreso])) {
            renderFormSelectors();
          }
        }

        const deleted = new Set(this.data.pendingDeletes.map(d => `${d.type}:${d.id}`));
        ['gasto', 'ingreso', 'transferencia'].forEach(type => {
          const key = type === 'gasto' ? 'gastos' : type === 'transferencia' ? 'transferencias' : 'ingresos';
          if (!Array.isArray(remote[key])) return;
          const local = this.data[key];
          const pending = local.filter(m => m.synced === false);
          const pendingIds = new Set(pending.map(m => m.id));
          const localById = new Map(local.map(m => [m.id, m]));
          const fromSheet = remote[key]
            .map((r, i) => this.remoteToLocal(type, r, i))
            .filter(m => !pendingIds.has(m.id) && !deleted.has(`${type}:${m.id}`))
            .map(m => {
              const prev = localById.get(m.id);
              if (!prev) return m;
              const merged = { ...m, createdAt: prev.createdAt, recurrenteId: prev.recurrenteId };
              // Script sin columna de medio de pago: se conserva el guardado en la app
              if (!m.medioPago && prev.medioPago) merged.medioPago = prev.medioPago;
              // Script sin columna Cuenta (v7): se conserva la cuenta guardada en la app
              if (!m.cuenta && prev.cuenta) merged.cuenta = prev.cuenta;
              // Script sin columna Tienda (antes de v12): se conserva la tienda guardada en la app
              if (!this.supportsStores() && !m.tienda && prev.tienda) merged.tienda = prev.tienda;
              // Script sin columnas de moneda: se conserva la moneda original guardada en la app
              if (!m.moneda && prev.moneda === 'CAD' && Math.round(prev.valor) === Math.round(m.valor)) {
                Object.assign(merged, { moneda: 'CAD', montoOriginal: prev.montoOriginal, tasa: prev.tasa });
              }
              return merged;
            });
          this.data[key] = [...pending, ...fromSheet];
        });

        // Script v13: tiendas de la pestaña Tiendas
        if (this.supportsStoreList() && Array.isArray(remote.stores)) {
          const remoteStores = remote.stores.map(n => String(n || '').trim()).filter(Boolean);
          if (!this.data.tiendasSubidas) {
            // Primera vez con v13: las tiendas creadas en este dispositivo se envían a la hoja
            const have = new Set(remoteStores.map(storeKey));
            (this.data.tiendasExtra || []).filter(n => !have.has(storeKey(n))).forEach(n => this.queueCatalogOp('addStore', { name: n }));
            this.data.tiendasSubidas = true;
          }
          this.data.tiendasExtra = remoteStores;
        }

        // Renombres del catálogo aún sin enviar: los gastos traídos de la hoja conservan el nombre nuevo
        this.data.pendingCatalogOps.forEach(o => {
          if (o.action === 'renameCatalog') renameGastosPath(o.body.from, o.body.to);
          if (o.action === 'renameStore') { renameStoreLocal(o.body.from, o.body.to); renameStoreExtras(o.body.from, o.body.to); }
          if (o.action === 'addStore') addStoreExtra(o.body.name);
        });

        // Script v7: presupuestos y recurrentes compartidos (después de los movimientos, para
        // que los recurrentes ya registrados en otro dispositivo no se vuelvan a crear)
        let configChanged = false;
        if (this.supportsConfig() && Array.isArray(remote.budgets) && Array.isArray(remote.recurring)) {
          const before = JSON.stringify([this.data.presupuestos, this.data.presupuestosConcepto, this.data.presupuestoMoneda, this.data.recurrentes, this.data.cuentas]);
          if (this.mergeConfig(remote)) await this.pushConfig();
          configChanged = before !== JSON.stringify([this.data.presupuestos, this.data.presupuestosConcepto, this.data.presupuestoMoneda, this.data.recurrentes, this.data.cuentas]);
        }
        // Recién se detectó un script v8: las transferencias guardadas solo aquí se envían ya
        if (!hadAccounts && this.supportsAccounts() && this.data.transferencias.some(t => t.synced === false)) {
          await this.resendPending();
        }

        this.data.lastPull = Date.now();
        this.save();
        ensureCadBudgets(); // si la hoja tenía los límites en COP, quedan en CAD (y se envían)
        if (configChanged) processRecurring();
        renderAll();

        const left = this.pendingCount();
        if (!silent) {
          showToast(left > 0
            ? `Sincronizado; quedan ${left} cambio(s) sin enviar`
            : "¡Sincronizado con Google Sheets!", left > 0 ? 'info' : 'success');
        }
        return true;
      } catch (err) {
        console.error("Error al sincronizar con Google Sheets:", err);
        if (!silent) showToast(err.message || "Error al leer desde Google Sheets", 'error');
        return false;
      } finally {
        this._pulling = null;
      }
    })();
    return this._pulling;
  }

  exportJSON() {
    const { activeTab, ...data } = this.data;
    return JSON.stringify({ app: 'GastosApp', version: 1, exportedAt: new Date().toISOString(), data }, null, 2);
  }

  exportCSV() {
    const cell = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = [['Tipo', 'Fecha', 'Valor (COP)', 'Categoría', 'Subcategoría', 'Concepto', 'Nota', 'Moneda', 'Monto original', 'Tasa CAD→COP', 'Medio de pago', 'Cuenta']];
    [...this.data.gastos.map(g => ({ ...g, t: 'Gasto' })), ...this.data.ingresos.map(i => ({ ...i, t: 'Ingreso' }))]
      .sort(sortMovements)
      .forEach(m => rows.push([
        m.t, m.fecha, m.valor,
        m.t === 'Gasto' ? m.macroCategoria : m.tipoIngreso,
        m.t === 'Gasto' ? m.subcategoria : '',
        m.concepto, m.nota,
        m.moneda === 'CAD' ? 'CAD' : 'COP', m.moneda === 'CAD' ? m.montoOriginal : '', m.moneda === 'CAD' ? m.tasa : '',
        MEDIOS_PAGO[m.medioPago]?.label || '',
        m.cuenta || ''
      ]));
    return '﻿' + rows.map(r => r.map(cell).join(',')).join('\r\n');
  }

  importJSON(text) {
    const parsed = JSON.parse(text);
    const data = parsed && parsed.data ? parsed.data : parsed;
    if (!data || !Array.isArray(data.gastos) || !Array.isArray(data.ingresos)) {
      throw new Error('El archivo no es un respaldo válido de GastosApp');
    }
    // La conexión con Sheets es de cada dispositivo: si este ya tiene una, se conserva
    const { googleScriptUrl, sheetsToken, sheetsProtocol } = this.data;
    this.data = { ...JSON.parse(JSON.stringify(DEFAULT_STATE)), ...data };
    if (googleScriptUrl) Object.assign(this.data, { googleScriptUrl, sheetsToken, sheetsProtocol });
    this.migrate();
    this.save();
  }
}

const state = new AppState();

// Qué macro-categorías y subcategorías quedaron abiertas en Presupuesto
const BUDGET_OPEN_KEY = 'gastosapp_budget_open';
function loadBudgetOpen() {
  try {
    const v = JSON.parse(localStorage.getItem(BUDGET_OPEN_KEY) || '{}');
    return { macros: Array.isArray(v.macros) ? v.macros : [], subs: Array.isArray(v.subs) ? v.subs : [] };
  } catch { return { macros: [], subs: [] }; }
}
function saveBudgetOpen() {
  try { localStorage.setItem(BUDGET_OPEN_KEY, JSON.stringify({ macros: [...ui.openAcc], subs: [...ui.openSubs] })); } catch { /* sin espacio */ }
}
const subKey = (macro, sub) => JSON.stringify([String(macro || ''), String(sub || '')]);

// Estado de la interfaz (no se guarda, salvo lo abierto en Presupuesto)
const ui = {
  viewMonth: currentMonthKey(),
  statsPeriod: 'mes',
  statsWeek: 0,        // semanas hacia atrás en Estadísticas → Semana
  statsDonutMacro: '', // macro-categoría abierta en el donut ('' = todas)
  statsDonutSub: '',   // subcategoría abierta dentro de esa macro ('' = ninguna)
  statsBudgetOpen: new Set(['over']), // Presupuesto vs. gasto: acordeones abiertos (over / left / full)
  statsBudgetTouched: false,
  openAcc: new Set(loadBudgetOpen().macros), // macro-categorías desplegadas en Presupuesto (se recuerda)
  openSubs: new Set(loadBudgetOpen().subs),  // subcategorías desplegadas en Presupuesto (clave subKey)
  categorySearch: '',
  converterOpen: false,
  taxOpen: false,
  mov: { q: '', type: 'all', cat: 'all', concept: 'all', period: 'mes', accs: [] }, // filtros de la pestaña Movimientos (accs: cuentas elegidas; '' = sin cuenta)
  movFiltersOpen: false, // panel de filtros desplegado en Movimientos
  openAccount: null, // cuenta desplegada en la pestaña Cuentas
  catalogOpen: new Set(), // macro-categorías desplegadas en Ajustes → Categorías
  catEditing: null   // { mode: 'rename' | 'move', path } en el modal de edición del catálogo
};

// Estado del formulario de registro
const form = {
  type: 'gasto',
  macro: 'Necesidades',
  sub: 'Vivienda',
  concepto: '',
  tipoIngreso: 'Laboral',
  conceptoIngreso: '',
  editing: null // { type, id } cuando se edita un registro existente
};

// ========================================================
// INICIALIZACIÓN
// ========================================================
document.addEventListener('DOMContentLoaded', () => {
  initNavigation();
  initActions();
  initForm();
  initPrivacyToggle();
  initModals();
  initSettings();
  initCategorySearch();
  initMovementsFilters();
  initConceptTrend();
  initBudgetPairs();
  initCurrencyConverter();
  initTaxCalculator();
  switchView(state.data.activeTab || 'inicio', { scroll: false });
  processRecurring();
  backgroundSync();
  registerServiceWorker();
  setTimeout(checkForUpdate, 3000);
  document.getElementById('updateBannerBtn')?.addEventListener('click', applyUpdate);
});

window.addEventListener('online', () => backgroundSync({ force: true }));
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    processRecurring();
    backgroundSync();
    checkForUpdate();
  }
});

// --------------------------------------------------------
// Aviso de versión nueva: compara la marca (ETag) del app.js que está corriendo con la del
// publicado. No hay que numerar versiones: cada publicación en GitHub Pages cambia la marca.
// --------------------------------------------------------
let lastUpdateCheck = 0;
const versionTag = res => res && res.ok ? (res.headers.get('etag') || res.headers.get('last-modified') || '') : '';

async function checkForUpdate() {
  if (!location.protocol.startsWith('http') || !navigator.onLine) return;
  if (Date.now() - lastUpdateCheck < 60 * 1000) return;
  lastUpdateCheck = Date.now();
  try {
    // El que está corriendo: la copia guardada en la caché del navegador (con la que se cargó)
    if (!checkForUpdate.running) checkForUpdate.running = versionTag(await fetch('app.js', { cache: 'force-cache' }));
    const published = versionTag(await fetch('app.js', { method: 'HEAD', cache: 'no-store' }));
    const isNew = !!(checkForUpdate.running && published && published !== checkForUpdate.running);
    document.getElementById('updateBanner')?.classList.toggle('hidden', !isNew);
  } catch (e) {
    // Sin conexión o sin cabeceras: no se muestra nada
  }
}

// Descarga de nuevo la página y sus archivos (saltándose la caché) y recarga
async function applyUpdate() {
  const btn = document.getElementById('updateBannerBtn');
  if (btn) btn.textContent = 'Actualizando…';
  try {
    await Promise.all(['./', 'index.html', 'app.js', 'styles.css'].map(u => fetch(u, { cache: 'reload' }).catch(() => null)));
    const reg = await navigator.serviceWorker?.getRegistration?.();
    await reg?.update?.();
  } catch (e) { /* se recarga igual */ }
  location.reload();
}

// Sincronización silenciosa: al abrir la app, al volver a ella y al recuperar la conexión.
// Con el script v2 trae también los cambios hechos en la hoja o en otro dispositivo.
async function backgroundSync({ force = false } = {}) {
  if (!state.data.googleScriptUrl || !navigator.onLine) return;
  const before = state.pendingCount();

  if (state.isFullSync() || !state.data.sheetsProtocol) {
    const stale = Date.now() - (state.data.lastPull || 0) > 2 * 60 * 1000;
    if (!force && !stale && before === 0) return;
    await state.fetchFromGoogleSheets({ silent: true });
  } else if (before > 0) {
    await state.resendPending();
    renderAll();
  }

  const sent = before - state.pendingCount();
  if (sent > 0) showToast(`Se enviaron ${sent} cambio(s) pendientes a Google Sheets`);
}

function registerServiceWorker() {
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').catch(err => console.warn('Service worker no registrado:', err));
  }
}

// Navegación
function initNavigation() {
  document.querySelectorAll('nav a[data-path]').forEach(link => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      switchView(link.getAttribute('data-path'));
    });
  });
}

const VIEW_TITLES = {
  inicio: 'Inicio',
  estadisticas: 'Estadísticas',
  registrar: 'Registrar',
  movimientos: 'Movimientos',
  cuentas: 'Cuentas',
  presupuestos: 'Presupuesto'
};

function switchView(viewName, { scroll = true } = {}) {
  if (!VIEW_TITLES[viewName]) viewName = 'inicio';
  if (viewName !== 'registrar' && (form.editing || form.fromTemplate)) resetForm();

  state.data.activeTab = viewName;
  state.save();

  document.querySelectorAll('.view-panel').forEach(p => p.classList.remove('active'));
  const panel = document.getElementById(`view-${viewName}`);
  if (panel) panel.classList.add('active');

  document.querySelectorAll('nav a[data-path]').forEach(link => {
    const isCurrent = link.getAttribute('data-path') === viewName;
    link.classList.toggle('text-secondary', isCurrent);
    link.classList.toggle('font-semibold', isCurrent);
    link.classList.toggle('text-on-surface-variant', !isCurrent);
    if (isCurrent) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });

  const titleEl = document.getElementById('headerTitle');
  const backBtn = document.getElementById('headerBackBtn');
  if (titleEl) titleEl.textContent = viewName === 'registrar' && form.editing ? 'Editar registro' : viewName === 'registrar' && form.fromTemplate ? 'Registrar recurrente' : VIEW_TITLES[viewName];
  if (backBtn) backBtn.classList.toggle('hidden', viewName !== 'registrar');

  if (scroll) window.scrollTo({ top: 0, behavior: 'smooth' });
  renderAll();
}
window.switchView = switchView;

// Acciones con data-action (delegación de eventos: evita onclick con datos interpolados)
function initActions() {
  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-action]');
    if (!el) return;
    const d = el.dataset;

    switch (d.action) {
      case 'goto': switchView(d.view); break;
      case 'month-prev': changeViewMonth(-1); break;
      case 'month-next': changeViewMonth(1); break;
      case 'month-today': changeViewMonth(0); break;
      case 'mov-type':
        ui.mov.type = d.type;
        renderMovementsView();
        break;
      case 'mov-period':
        ui.mov.period = d.period;
        renderMovementsView();
        break;
      case 'copy-tax': copyTax(d.part); break;
      case 'toggle-tax':
        ui.taxOpen = !ui.taxOpen;
        renderConverterToggle();
        if (ui.taxOpen) setTimeout(() => document.getElementById('taxAmount')?.focus(), 50);
        break;
      case 'toggle-converter':
        ui.converterOpen = !ui.converterOpen;
        renderConverterToggle();
        break;
      case 'edit': markEditHintSeen(); startEdit(d.type, d.id); break;
      case 'mov-filters':
        ui.movFiltersOpen = !ui.movFiltersOpen;
        renderMovementsView();
        break;
      case 'mov-clear':
        if (d.f === 'all') Object.assign(ui.mov, { type: 'all', cat: 'all', concept: 'all', period: 'mes', accs: [] });
        else ui.mov[d.f] = d.f === 'period' ? 'mes' : d.f === 'accs' ? [] : 'all';
        renderMovementsView();
        break;
      case 'mov-acc': {
        const accs = new Set(ui.mov.accs);
        if (accs.has(d.acc)) accs.delete(d.acc); else accs.add(d.acc);
        ui.mov.accs = [...accs];
        renderMovementsView();
        break;
      }
      case 'delete': deleteItem(d.type, d.id); break;
      case 'set-type': setFormType(d.type); break;
      case 'select-macro':
        form.macro = d.macro;
        form.concepto = '';
        renderFormSelectors();
        break;
      case 'select-sub':
        form.sub = d.sub;
        form.concepto = '';
        renderFormSelectors();
        setTimeout(() => document.getElementById('regConceptoSelect')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 60);
        break;
      case 'quick-fill': applyQuickCombo(ui.quickCombos?.[Number(d.i)]); break;
      case 'store-pick': pickStore(ui.storeChoices?.[Number(d.i)]); break;
      case 'open-stores':
        closeModal('sheetsConfigModal');
        renderStoresModal();
        openModal('storesModal');
        break;
      case 'store-rename': openStoreEdit(ui.storeRows?.[Number(d.i)]); break;
      case 'store-new': openStoreEdit({ nueva: true, nombre: '' }); break;
      case 'pair-focus': {
        const i = Number(d.i);
        pairsFilter.focus = pairsFilter.focus === i ? null : i;
        renderBudgetPairs(ui.pairsRows);
        break;
      }
      case 'stats-stores-all': ui.statStoresAll = !ui.statStoresAll; renderStatisticsView(); break;
      case 'stats-store': {
        const s = ui.statStoreRows?.[Number(d.i)];
        if (!s) break;
        gotoStoreMovements(s);
        // En Mes se ven las compras de ese mes (Movimientos comparte el mes)
        if (ui.statsPeriod === 'mes') { ui.mov.period = 'mes'; renderMovementsView(); }
        break;
      }
      case 'store-delete': deleteStore(ui.storeRows?.[Number(d.i)]); break;
      case 'store-movements': gotoStoreMovements(ui.storeRows?.[Number(d.i)]); break;
      case 'store-sort': ui.storeSort = d.sort; renderStoresModal(); break;
      case 'select-cuenta':
        form.cuenta = d.cuenta;
        renderFormAccount();
        renderFormQuick();
        break;
      case 'select-tipo':
        form.tipoIngreso = d.tipo;
        form.conceptoIngreso = '';
        renderFormSelectors();
        break;
      case 'delete-editing': {
        const ed = form.editing;
        if (!ed) break;
        const before = !!state.find(ed.type, ed.id);
        deleteItem(ed.type, ed.id);
        if (before && !state.find(ed.type, ed.id)) { resetForm(); switchView('movimientos'); }
        break;
      }
      case 'cancel-edit':
        resetForm();
        switchView('inicio');
        break;
      case 'stats-period':
        ui.statsPeriod = d.period;
        ui.statsWeek = 0;
        renderStatisticsView();
        break;
      case 'stats-shift': shiftStatsPeriod(Number(d.dir)); break;
      case 'set-concept-limit': promptConceptLimit(d.macro, d.sub, d.concepto, d.suggest); break;
      case 'stats-budget-group':
        if (!ui.statsBudgetTouched) {
          ui.statsBudgetTouched = true;
          // lo que se veía abierto por defecto queda abierto
          document.querySelectorAll('[data-action="stats-budget-group"][aria-expanded="true"]').forEach(b => ui.statsBudgetOpen.add(b.dataset.group));
        }
        if (ui.statsBudgetOpen.has(d.group)) ui.statsBudgetOpen.delete(d.group);
        else ui.statsBudgetOpen.add(d.group);
        renderStatisticsView();
        break;
      case 'open-reconcile': {
        const det = document.getElementById('accReconcile');
        if (det) { det.open = true; det.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
        break;
      }
      case 'stats-donut':
        ui.statsDonutMacro = d.macro || '';
        ui.statsDonutSub = d.sub || '';
        renderStatisticsView();
        break;
      case 'toggle-acc':
        if (ui.openAcc.has(d.macro)) ui.openAcc.delete(d.macro);
        else ui.openAcc.add(d.macro);
        renderBudgetsView();
        break;
      case 'toggle-sub': {
        const k = subKey(d.macro, d.sub);
        if (ui.openSubs.has(k)) ui.openSubs.delete(k);
        else ui.openSubs.add(k);
        renderBudgetsView();
        break;
      }
      case 'budget-expand-all': toggleAllBudgets(); break;
      case 'remove-concept': removeCustomConcept(d.macro, d.sub, d.concepto); break;
      case 'open-catalog':
        closeModal('sheetsConfigModal');
        renderCatalogModal();
        openModal('catalogModal');
        break;
      case 'toggle-catalog-macro':
        if (ui.catalogOpen.has(d.macro)) ui.catalogOpen.delete(d.macro);
        else ui.catalogOpen.add(d.macro);
        renderCatalogModal();
        break;
      case 'cat-rename': openCatalogEdit('rename', pathFromDataset(d)); break;
      case 'cat-delete': startCatalogDelete(pathFromDataset(d)); break;
      case 'cat-edit-save': saveCatalogEdit(); break;
      case 'use-concept': useConcept(d.macro, d.sub, d.concepto); break;
      case 'reset-budgets': resetBudgets(); break;
      case 'set-form-currency': setFormCurrency(d.currency); break;
      case 'set-medio': setFormMedio(d.medio); break;
      case 'toggle-account':
        ui.openAccount = ui.openAccount === d.account ? null : d.account;
        renderAccountsView();
        break;
      case 'save-account-start': saveAccountStart(d.account); break;
      case 'adjust-account': adjustAccount(d.account); break;
      case 'open-transfer': openTransferModal(d.account); break;
      case 'pay-card': openCardPayment(d.account); break;
      case 'convert-payment': openPaymentConversion(d.id); break;
      case 'not-payment': markNotPayment(d.id); break;
      case 'open-bank-check': openBankCheck(); break;
      case 'save-bank-check': saveBankCheck(); break;
      case 'toggle-owner': {
        const closed = accOwnersClosed();
        if (closed.has(d.owner)) closed.delete(d.owner); else closed.add(d.owner);
        localStorage.setItem(ACC_OWNERS_KEY, JSON.stringify([...closed]));
        renderAccountsView();
        break;
      }
      case 'save-transfer': saveTransfer(); break;
      case 'delete-transfer': deleteItem('transferencia', d.id); break;
      case 'open-recurring':
        closeModal('sheetsConfigModal');
        renderRecurringModal();
        openModal('recurringModal');
        break;
      case 'rec-register':
      case 'rec-edit':
      case 'rec-skip':
      case 'rec-toggle-mode':
      case 'rec-toggle-active':
      case 'rec-delete':
        handleRecurringAction(d.action, d.tpl, d.month);
        break;
      case 'assign-accounts':
        // Movimientos sin cuenta, de todo el historial: se editan uno a uno y al guardar se vuelve aquí
        Object.assign(ui.mov, { cat: 'all', concept: 'all', type: 'all', period: 'todo', accs: [''] });
        switchView('movimientos');
        break;
      case 'goto-account-movements':
        ui.mov.cat = 'all';
        ui.mov.accs = [state.account(d.account)?.nombre || d.account];
        ui.mov.concept = 'all';
        ui.mov.type = 'all';
        switchView('movimientos');
        break;
      case 'open-modal': openModal(d.modal); break;
      case 'close-modal': closeModal(d.modal); break;
    }
  });

  // Presupuestos y montos de recurrentes editables en línea
  document.addEventListener('change', (e) => {
    const recInput = e.target.closest('input[data-rec-amount]');
    if (recInput) {
      updateRecurringAmount(recInput.dataset.recAmount, recInput.value);
      return;
    }
    const cInput = e.target.closest('input[data-budget-concept]');
    if (cInput) {
      const { macro, sub, concepto } = cInput.dataset;
      const raw = cInput.value.trim();
      const num = Number(raw);
      if (raw !== '' && (!Number.isFinite(num) || num < 0)) {
        showToast('Introduce un monto válido para el presupuesto', 'error');
        cInput.value = conceptBudgetInputValue(macro, sub, concepto);
        return;
      }
      state.setConceptBudget(macro, sub, concepto, raw === '' ? 0 : num);
      renderAll();
      showToast(raw === '' || num === 0 ? `Límite de ${shortConcept(concepto)} quitado` : `Límite de ${shortConcept(concepto)} actualizado`);
      return;
    }
    const input = e.target.closest('input[data-budget]');
    if (!input) return;
    const num = Number(input.value);
    if (input.value.trim() === '' || !Number.isFinite(num) || num < 0) {
      showToast('Introduce un monto válido para el presupuesto', 'error');
      input.value = budgetInputValue(input.dataset.budget);
      return;
    }
    state.setBudget(input.dataset.budget, num);
    renderAll();
    showToast(`Presupuesto de ${input.dataset.budget} actualizado`);
  });
}

function changeViewMonth(delta) {
  const next = delta === 0 ? currentMonthKey() : shiftMonth(ui.viewMonth, delta);
  if (next > currentMonthKey() || next === ui.viewMonth) return;
  ui.viewMonth = next;
  // En Movimientos, elegir un mes muestra ese mes (no "Todo")
  if (state.data.activeTab === 'movimientos') ui.mov.period = 'mes';
  renderAll();
}

// Selectores de mes de Movimientos, Estadísticas y Presupuesto (comparten el mes con Inicio)
function renderMonthPickers() {
  const key = ui.viewMonth;
  const isCurrent = key === currentMonthKey();
  document.querySelectorAll('.month-picker').forEach(p => {
    const label = p.querySelector('[data-month-label]');
    if (label) {
      label.textContent = `${capitalize(monthLabel(key))} ${key.slice(0, 4)}`;
      label.title = isCurrent ? 'Mes actual' : 'Volver al mes actual';
    }
    const next = p.querySelector('[data-action="month-next"]');
    if (next) {
      next.disabled = isCurrent;
      next.classList.toggle('opacity-30', isCurrent);
    }
    p.querySelector('[data-month-today]')?.classList.toggle('hidden', isCurrent);
  });
}

function initPrivacyToggle() {
  const btn = document.getElementById('balanceToggleBtn');
  if (btn) {
    btn.addEventListener('click', () => {
      state.data.balanceHidden = !state.data.balanceHidden;
      state.save();
      updateBalance();
    });
  }
}

function updateBalance() {
  const balEl = document.getElementById('balanceAmount');
  const eye = document.getElementById('eyeIcon');
  if (!balEl) return;

  if (state.data.balanceHidden) {
    balEl.textContent = '••••••••';
    if (eye) eye.textContent = 'visibility_off';
  } else {
    // El mismo total que la pestaña Cuentas (siempre en CAD, como las cuentas)
    balEl.textContent = formatCurrency(state.accountsTotals().neto, 'CAD');
    if (eye) eye.textContent = 'visibility';
  }
}

// Barra de presupuesto sobre el fondo verde oscuro de las tarjetas de Inicio y Presupuesto.
// Mismos estados que la lista: excedido = gris hasta el límite y rojo lo que se pasó.
function heroBudgetBar(trackId, spent, limit) {
  const track = document.getElementById(trackId);
  if (!track) return 'none';
  const level = budgetLevel(spent, limit);
  if (level === 'over') {
    const at = Math.max(0, Math.min(100, (limit / spent) * 100));
    track.innerHTML = `<div class="h-full bg-white/45" style="width: ${at}%"></div><div class="h-full flex-1 bg-red-400 border-l-2 border-primary-container"></div>`;
  } else {
    const pct = limit > 0 ? Math.min((spent / limit) * 100, 100) : 0;
    const color = { near: 'bg-amber-400', full: 'bg-emerald-300' }[level] || 'bg-secondary-fixed-dim';
    track.innerHTML = `<div class="h-full rounded-full transition-all duration-700 ${color}" style="width: ${pct}%"></div>`;
  }
  track.title = level === 'over' ? `Límite ${state.formatMoney(limit)} · te pasaste ${state.formatMoney(spent - limit)}` : '';
  return level;
}

// ========================================================
// RENDER
// ========================================================
function renderAll() {
  renderMonthPickers();
  updateBalance();
  renderDashboard();
  renderMovementsList();
  renderFormSyncHints();
  renderBudgetsView();
  renderMovementsView();
  renderAccountsView();
  renderStatisticsView();
  renderNotifications();
  renderSettingsStatus();
  renderSettingsNotices();
  renderRecurringCard();
  if (document.getElementById('recurringModal')?.classList.contains('open')) renderRecurringModal();
  if (document.getElementById('catalogModal')?.classList.contains('open')) renderCatalogModal();
  if (document.getElementById('storesModal')?.classList.contains('open')) renderStoresModal();
  renderConverterToggle();
}

function renderConverterToggle() {
  document.getElementById('converterBody')?.classList.toggle('hidden', !ui.converterOpen);
  document.getElementById('converterChevron')?.classList.toggle('rotate-180', ui.converterOpen);
  document.getElementById('converterToggleBtn')?.setAttribute('aria-expanded', ui.converterOpen);
  document.getElementById('taxBody')?.classList.toggle('hidden', !ui.taxOpen);
  document.getElementById('taxChevron')?.classList.toggle('rotate-180', ui.taxOpen);
  document.getElementById('taxToggleBtn')?.setAttribute('aria-expanded', ui.taxOpen);
}

function setText(id, text) {
  const el = document.getElementById(id);
  if (el) el.textContent = text;
}

// Resumen del presupuesto de un mes: gastado, límite, restante y días que quedan
function budgetSummary(monthKey) {
  // Lo gastado en conceptos sin límite (de categorías con límites por concepto) no cuenta
  const { fuera } = state.budgetSpent(state.gastosEntre(...state.monthBounds(monthKey)));
  const spent = state.getGastosMes(monthKey) - Object.values(fuera).reduce((a, v) => a + v, 0);
  const budget = state.getGlobalBudget();
  const curKey = currentMonthKey();
  const daysLeft = monthKey === curKey ? daysInMonth(monthKey) - new Date().getDate() + 1 : 0;
  const pctRaw = budget > 0 ? (spent / budget) * 100 : 0;
  return { spent, budget, rem: budget - spent, pctRaw, pct: Math.min(Math.round(pctRaw), 100), daysLeft, isCurrent: monthKey === curKey };
}

function renderDashboard() {
  const key = ui.viewMonth;
  const isCurrent = key === currentMonthKey();
  const totalIngresos = state.getIngresosMes(key);
  const totalGastos = state.getGastosMes(key);
  const b = budgetSummary(key);

  const hour = new Date().getHours();
  setText('greetingText', hour < 12 ? '¡Buenos días! ☀️' : hour < 19 ? '¡Buenas tardes! 👋' : '¡Buenas noches! 🌙');

  setText('dashMonthLabel', `${shortMonthLabel(key)} ${key.slice(0, 4)}`);
  const nextBtn = document.getElementById('monthNextBtn');
  if (nextBtn) {
    nextBtn.disabled = isCurrent;
    nextBtn.classList.toggle('opacity-30', isCurrent);
  }
  const todayBtn = document.getElementById('monthTodayBtn');
  if (todayBtn) todayBtn.classList.toggle('hidden', isCurrent);

  const compact = { compact: true };
  setText('dashIncome', `+${state.formatMoney(totalIngresos, compact)}`);
  setText('dashExpense', `-${state.formatMoney(totalGastos, compact)}`);
  const monthNet = totalIngresos - totalGastos;
  setText('balanceMonthText', `${isCurrent ? 'Este mes' : monthLabel(key)}: ${monthNet >= 0 ? '+' : ''}${state.formatMoney(monthNet, compact)}`);

  // Tasa de ahorro del mes
  const badge = document.getElementById('balanceBadge');
  if (badge) {
    if (totalIngresos > 0) {
      const rate = Math.round(((totalIngresos - totalGastos) / totalIngresos) * 100);
      badge.textContent = `${rate >= 0 ? 'Ahorro' : 'Déficit'} ${Math.abs(rate)}% del mes`;
      badge.classList.remove('hidden');
      badge.classList.toggle('bg-secondary', rate >= 0);
      badge.classList.toggle('bg-error', rate < 0);
    } else {
      badge.classList.add('hidden');
    }
  }

  setText('budgetProgressText', b.budget > 0 ? `Presupuesto ${Math.round(b.pctRaw)}%` : 'Sin presupuesto');
  const level = heroBudgetBar('budgetBarTrack', b.spent, b.budget);
  document.getElementById('budgetHomeBtn')?.setAttribute('title', `Gastado ${state.formatMoney(b.spent)} de ${state.formatMoney(b.budget)}`);
  let remText;
  if (level === 'over') remText = `Excedido por ${state.formatMoney(-b.rem)}`;
  else if (level === 'full') remText = '✓ Justo el límite';
  else if (b.isCurrent) remText = `Quedan ${state.formatMoney(b.rem)} · ${b.daysLeft} día${b.daysLeft === 1 ? '' : 's'}`;
  else remText = `Sobraron ${state.formatMoney(b.rem)}`;
  const remEl = document.getElementById('budgetRemainingText');
  if (remEl) {
    remEl.textContent = b.budget > 0 ? remText : '';
    remEl.className = `whitespace-nowrap ${level === 'over' ? 'text-red-300 font-bold' : level === 'near' ? 'text-amber-300 font-semibold' : 'text-on-primary font-medium'}`;
  }
}

// Ícono de un movimiento: según su concepto o subcategoría (regalo, ropa, comida…), y si no hay
// uno que encaje, el de su macro-categoría. Así la lista se distingue de un vistazo.
const MOV_ICONS = [
  [/regalo/, 'redeem'], [/celebra|cumplea|navidad|fiesta/, 'celebration'], [/ropa|calzado|vestimenta|zapato/, 'checkroom'],
  [/restaurante|bebida|cafe|comida|pizza/, 'restaurant'], [/supermercado|mercado/, 'shopping_cart'], [/alquiler|arriendo/, 'home'],
  [/articulos hogar|mueble|hogar/, 'chair'], [/gasolina|combustible/, 'local_gas_station'], [/opus|bus|metro|pasaje/, 'directions_bus'],
  [/parqueadero|parking/, 'local_parking'], [/mantenimiento|mecanic|repuesto/, 'build'], [/matricula|licencia|permiso/, 'badge'],
  [/seguro/, 'shield'], [/medicamento|farmacia|suplemento|salud oral|tratamiento/, 'medication'], [/peluquer|skin|belleza|cabello/, 'content_cut'],
  [/internet/, 'wifi'], [/telefon|celular/, 'smartphone'], [/energia|luz|hydro/, 'bolt'], [/colegio|guarderia|libro|educacion|util/, 'school'],
  [/suscrip|\bias?\b|streaming/, 'subscriptions'], [/interes|tarjeta|\btc\b/, 'credit_card'], [/prestamo|cuota/, 'payments'],
  [/impuesto|tramite|dian/, 'account_balance'], [/loteria/, 'casino'], [/juego|actividad|espectaculo|cine/, 'sports_esports'],
  [/accesorio|joya|lujo/, 'diamond'], [/cuota de manejo|banco/, 'account_balance_wallet']
];
function movementIcon(m) {
  if (m.type !== 'gasto') return ingresoCatalog()[m.tipoIngreso]?.icon || INGRESO_ICONS[m.tipoIngreso] || 'trending_up';
  for (const txt of [m.concepto, m.subcategoria]) {
    const t = normalizeText(txt);
    if (!t) continue;
    const hit = MOV_ICONS.find(([re]) => re.test(t));
    if (hit) return hit[1];
  }
  return macroConf(m.macroCategoria).icon;
}

// Etiqueta corta de una cuenta con el color de su banco: [WS] Santiago
function accountChip(nombre) {
  if (!nombre) return '';
  const acc = state.account(nombre);
  const bank = bankOf(nombre);
  const credit = (acc?.tipo || accountTypeFromName(nombre)) === 'credito';
  const owner = acc?.titular || (String(nombre).match(/\s-\s(.+)$/) || [])[1] || '';
  const tag = bank
    ? `<span class="inline-flex items-center px-1 rounded text-[11px] font-bold leading-[16px] shrink-0" style="background:${bank.bg};color:${bank.fg}">${escapeHtml(bank.sigla)}</span>`
    : `<span class="truncate">${escapeHtml(accountShortName(nombre))}</span>`;
  return `<span class="inline-flex items-center gap-1 min-w-0" title="${escapeHtml(nombre)}">${tag}${credit ? '<span class="material-symbols-outlined text-[13px] text-outline shrink-0">credit_card</span>' : ''}${owner ? `<span class="truncate">${escapeHtml(owner)}</span>` : ''}</span>`;
}

// Fila compacta de un movimiento (dentro de una tarjeta por día). Título: la nota si la hay
// (dice más: «Ropa para Martín»); si no, el concepto. Debajo: concepto o subcategoría · cuenta.
function movementRow(m) {
  const isGasto = m.type === 'gasto';
  const color = isGasto ? macroConf(m.macroCategoria).color : '#006c49';
  const concept = shortConcept(m.concepto) || (isGasto ? m.subcategoria : m.tipoIngreso) || 'Sin concepto';
  // Título: la nota o, si no hay, la tienda; el concepto pasa a la línea de abajo
  const tienda = isGasto ? String(m.tienda || '').trim() : '';
  const title = m.nota || tienda || concept;
  const detail = m.nota || tienda ? concept : (isGasto ? (m.subcategoria && m.subcategoria !== concept ? m.subcategoria : m.macroCategoria) : (m.tipoIngreso || 'Ingreso'));
  const pending = m.synced === false && state.data.googleScriptUrl
    ? (m.syncError
      ? `<span class="material-symbols-outlined text-[14px] text-error" title="${escapeHtml(m.syncError)}">sync_problem</span>`
      : `<span class="material-symbols-outlined text-[14px] text-outline" title="Pendiente de enviar a Google Sheets">cloud_off</span>`)
    : '';
  const medio = m.cuenta ? accountChip(m.cuenta)
    : isGasto && MEDIOS_PAGO[m.medioPago] ? `<span class="material-symbols-outlined text-[14px] text-outline" title="${MEDIOS_PAGO[m.medioPago].label}">${MEDIOS_PAGO[m.medioPago].icon}</span>` : '';
  const recurring = m.recurrenteId ? `<span class="material-symbols-outlined text-[14px] text-secondary" title="Movimiento recurrente">event_repeat</span>` : '';
  const store = tienda && !storeKey(title).includes(storeKey(tienda))
    ? `<span class="inline-flex items-center gap-0.5 min-w-0 shrink truncate" title="Tienda"><span class="material-symbols-outlined text-[13px] text-outline">storefront</span><span class="truncate">${escapeHtml(tienda)}</span></span><span class="text-outline shrink-0">·</span>` : '';
  // Monto en la moneda original cuando no coincide con la que se está mostrando
  const itemCurrency = m.moneda === 'CAD' ? 'CAD' : 'COP';
  const original = itemCurrency !== displayCurrency()
    ? `<span class="block text-[11px] text-outline whitespace-nowrap">${formatCurrency(itemCurrency === 'CAD' ? m.montoOriginal : m.valor, itemCurrency)}</span>` : '';
  return `
    <div role="button" tabindex="0" data-action="edit" data-type="${m.type}" data-id="${escapeHtml(m.id)}" class="px-3 py-2.5 flex items-center gap-3 transition-colors hover:bg-surface-container-low active:bg-surface-container-low group cursor-pointer" title="Toca para editar">
      <div class="w-9 h-9 rounded-full flex items-center justify-center shrink-0" style="background:${color}1f;color:${color}">
        <span class="material-symbols-outlined text-[19px]">${movementIcon(m)}</span>
      </div>
      <div class="flex-1 min-w-0">
        <p class="text-body-md font-semibold text-on-surface truncate">${escapeHtml(title)}</p>
        <p class="text-[12px] text-on-surface-variant flex items-center gap-1.5 min-w-0"><span class="truncate shrink-0 max-w-[70%]">${escapeHtml(detail)}</span>${store || medio ? '<span class="text-outline shrink-0">·</span>' : ''}${store && !medio ? store.replace(/<span class="text-outline shrink-0">·<\/span>$/, '') : store}${medio}${recurring}${pending}</p>
      </div>
      <div class="shrink-0 text-right leading-tight">
        <span class="text-body-md font-bold whitespace-nowrap ${isGasto ? 'text-on-surface' : 'text-secondary'}">${isGasto ? '' : '+'}${state.formatMoney(itemCOP(m))}</span>
        ${original}
      </div>
    </div>`;
}

// Fila compacta de una transferencia entre cuentas (o un ajuste de saldo)
function transferRow(t) {
  const ajuste = t.cuentaOrigen === AJUSTE_SALDO || t.cuentaDestino === AJUSTE_SALDO;
  const side = n => n === AJUSTE_SALDO ? `<span>${escapeHtml(AJUSTE_SALDO)}</span>` : accountChip(n);
  const pending = t.synced === false && state.data.googleScriptUrl
    ? `<span class="material-symbols-outlined text-[14px] text-outline" title="Pendiente de enviar a Google Sheets">cloud_off</span>` : '';
  return `
    <div class="px-3 py-2.5 flex items-center gap-3 group">
      <div class="w-9 h-9 rounded-full bg-surface-container-high text-on-surface-variant flex items-center justify-center shrink-0">
        <span class="material-symbols-outlined text-[19px]">${ajuste ? 'tune' : 'swap_horiz'}</span>
      </div>
      <div class="flex-1 min-w-0">
        <p class="text-body-md font-semibold text-on-surface truncate">${escapeHtml(t.nota || (ajuste ? AJUSTE_SALDO : 'Transferencia'))}</p>
        <p class="text-[12px] text-on-surface-variant flex flex-wrap items-center gap-1">${side(t.cuentaOrigen)}<span class="text-outline">→</span>${side(t.cuentaDestino)}${pending}</p>
      </div>
      <span class="shrink-0 text-body-md font-semibold text-on-surface-variant whitespace-nowrap">${state.formatMoney(itemCOP(t))}</span>
      <button aria-label="Eliminar transferencia" data-action="delete-transfer" data-id="${escapeHtml(t.id)}" class="[@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 focus:opacity-100 p-1 -mr-1 rounded-full text-outline hover:text-error hover:bg-error-container/40 transition-opacity shrink-0" type="button">
        <span class="material-symbols-outlined text-[18px]">delete</span>
      </button>
    </div>`;
}

const MOV_CARD = 'bg-surface-container-lowest rounded-xl shadow-xs divide-y divide-slate-100 overflow-hidden';
const movRowHtml = m => (m.type === 'transferencia' ? transferRow(m) : movementRow(m));

// Encabezado de un día: «Hoy», «Ayer» o «sáb 19 dic»
function dayLabel(fecha) {
  if (!isIsoDate(fecha)) return 'Sin fecha';
  const today = localISODate();
  if (fecha === today) return 'Hoy';
  if (fecha === addDays(today, -1)) return 'Ayer';
  const opts = { weekday: 'short', day: 'numeric', month: 'short' };
  if (fecha.slice(0, 4) !== today.slice(0, 4)) opts.year = 'numeric';
  return parseISODate(fecha).toLocaleDateString('es-CO', opts).replace(/\./g, '');
}

// La ayuda «Toca un movimiento para editarlo» se muestra hasta que se edita uno por primera vez
const EDIT_HINT_KEY = 'gastosapp_hint_edit_seen';
function updateEditHints() {
  let seen = false;
  try { seen = localStorage.getItem(EDIT_HINT_KEY) === '1'; } catch { /* sin almacenamiento */ }
  document.querySelectorAll('[data-edit-hint]').forEach(el => el.classList.toggle('hidden', seen));
}
function markEditHintSeen() {
  try { localStorage.setItem(EDIT_HINT_KEY, '1'); } catch { /* sin almacenamiento */ }
  updateEditHints();
}

function renderMovementsList() {
  const container = document.getElementById('recentTransactionsList');
  if (!container) return;

  const [start, end] = state.monthBounds(ui.viewMonth);
  const all = [
    ...state.gastosEntre(start, end).map(g => ({ ...g, type: 'gasto' })),
    ...state.ingresosEntre(start, end).map(i => ({ ...i, type: 'ingreso' }))
  ].sort(sortMovements);

  setText('movementsTitle', `Movimientos de ${monthLabel(ui.viewMonth).toLowerCase()}`);

  const LIMIT = 5;
  setText('toggleMovementsBtn', all.length > LIMIT ? `Ver todos (${all.length})` : 'Ver todos');

  if (all.length === 0) {
    container.innerHTML = `
      <div class="p-6 text-center text-on-surface-variant bg-surface-container-lowest rounded-xl space-y-2">
        <span class="material-symbols-outlined text-[32px] text-outline">receipt_long</span>
        <p class="text-body-md">No hay movimientos en ${escapeHtml(monthLabel(ui.viewMonth).toLowerCase())}.</p>
        <button type="button" data-action="goto" data-view="registrar" class="text-label-md text-secondary font-semibold hover:underline">Registrar el primero</button>
      </div>
    `;
    return;
  }

  // Por día, como en Movimientos (la fecha va en el encabezado del día, no en cada fila)
  const days = [];
  all.slice(0, LIMIT).forEach(m => {
    let d = days[days.length - 1];
    if (!d || d.fecha !== m.fecha) days.push(d = { fecha: m.fecha, items: [] });
    d.items.push(m);
  });
  container.innerHTML = days.map(d => `
    <div>
      <p class="px-1 pb-1 text-[12px] font-semibold text-on-surface-variant first-letter:uppercase">${escapeHtml(dayLabel(d.fecha))}</p>
      <div class="${MOV_CARD}">${d.items.map(movementRow).join('')}</div>
    </div>`).join('');
  updateEditHints();
}

// --------------------------------------------------------
// Pestaña Movimientos: buscador y filtros sobre todo el historial
// --------------------------------------------------------
function initMovementsFilters() {
  const q = document.getElementById('movSearch');
  q?.addEventListener('input', () => { ui.mov.q = q.value; renderMovementsView(); });
  const cat = document.getElementById('movCategory');
  if (cat) {
    fillMovementCategories();
    cat.addEventListener('change', () => { ui.mov.cat = cat.value; renderMovementsView(); });
  }
  const concept = document.getElementById('movConcept');
  concept?.addEventListener('change', () => { ui.mov.concept = concept.value; renderMovementsView(); });
}

// Opciones del filtro de conceptos según el tipo y la categoría elegidos: los del catálogo
// más los que aparecen en los movimientos (p. ej. conceptos que ya no están en la hoja).
// Valor: "g|<concepto>" para gastos e "i|<concepto>" para ingresos.
function fillMovementConcepts() {
  const sel = document.getElementById('movConcept');
  if (!sel) return;
  const f = ui.mov;
  const kind = f.cat === 'all' || f.cat.startsWith('a:') ? '' : f.cat.slice(0, 1);
  const name = f.cat.slice(2);
  const groups = []; // [{ label, prefix, conceptos: Set }]
  const group = (label, prefix) => {
    let g = groups.find(x => x.label === label && x.prefix === prefix);
    if (!g) groups.push(g = { label, prefix, conceptos: new Set() });
    return g;
  };

  if (f.type !== 'ingreso' && kind !== 'i') {
    const cats = getCategorias();
    const macros = kind === 'g' ? [name] : macroList();
    macros.forEach(macro => Object.entries(cats[macro]?.subcategorias || {}).forEach(([sub, list]) => {
      const g = group(kind === 'g' ? sub : `${macro} › ${sub}`, 'g');
      list.forEach(c => g.conceptos.add(c));
    }));
    state.data.gastos
      .filter(m => m.concepto && (kind !== 'g' || m.macroCategoria === name) && (kind !== 'm' || m.medioPago === name))
      .forEach(m => group(kind === 'g' ? m.subcategoria : `${m.macroCategoria} › ${m.subcategoria}`, 'g').conceptos.add(m.concepto));
  }
  if (f.type !== 'gasto' && kind !== 'g' && kind !== 'm') {
    const ing = ingresoCatalog();
    const tipos = kind === 'i' ? [name] : Object.keys(ing);
    tipos.forEach(t => (ing[t]?.conceptos || []).forEach(c => group(`Ingresos › ${t}`, 'i').conceptos.add(c)));
    state.data.ingresos
      .filter(m => m.concepto && (kind !== 'i' || m.tipoIngreso === name))
      .forEach(m => group(`Ingresos › ${m.tipoIngreso}`, 'i').conceptos.add(m.concepto));
  }

  const sig = JSON.stringify(groups.map(g => [g.label, g.prefix, [...g.conceptos]]));
  if (sel.dataset.sig !== sig) {
    sel.dataset.sig = sig;
    sel.innerHTML = `<option value="all">Todos los conceptos</option>` + groups
      .filter(g => g.conceptos.size)
      .map(g => `<optgroup label="${escapeHtml(g.label)}">${[...g.conceptos].map(c => `<option value="${escapeHtml(g.prefix + '|' + c)}">${escapeHtml(shortConcept(c))}</option>`).join('')}</optgroup>`)
      .join('');
  }
  sel.value = [...sel.options].some(o => o.value === f.concept) ? f.concept : 'all';
  f.concept = sel.value;
}

// Opciones del filtro de categorías; se regeneran si cambia el catálogo (p. ej. al sincronizar)
function fillMovementCategories() {
  const cat = document.getElementById('movCategory');
  if (!cat) return;
  const sig = JSON.stringify([macroList(), Object.keys(ingresoCatalog())]);
  if (cat.dataset.sig !== sig) {
  cat.dataset.sig = sig;
  cat.innerHTML = `<option value="all">Todas las categorías</option>
      <optgroup label="Gastos">${macroList().map(m => `<option value="g:${escapeHtml(m)}">${escapeHtml(m)}</option>`).join('')}</optgroup>
      <optgroup label="Ingresos">${Object.keys(ingresoCatalog()).map(t => `<option value="i:${escapeHtml(t)}">${escapeHtml(t)}</option>`).join('')}</optgroup>
      <optgroup label="Gastos por medio de pago">${Object.entries(MEDIOS_PAGO).map(([k, v]) => `<option value="m:${k}">${escapeHtml(v.label)}</option>`).join('')}</optgroup>`;
  }
  cat.value = [...cat.options].some(o => o.value === ui.mov.cat) ? ui.mov.cat : 'all';
  ui.mov.cat = cat.value;
}

function setPillState(selector, key, value) {
  document.querySelectorAll(selector).forEach(btn => {
    const active = btn.dataset[key] === value;
    btn.classList.toggle('bg-primary', active);
    btn.classList.toggle('text-on-primary', active);
    btn.classList.toggle('text-on-surface-variant', !active);
    btn.setAttribute('aria-pressed', active);
  });
}

function renderMovementsView() {
  const list = document.getElementById('movList');
  if (!list) return;
  fillMovementCategories();
  fillMovementConcepts();
  const f = ui.mov;

  setPillState('#movTypePills [data-type]', 'type', f.type);
  setPillState('#movPeriodPills [data-period]', 'period', f.period);
  setText('movPeriodMonth', `${shortMonthLabel(ui.viewMonth)} ${ui.viewMonth.slice(0, 4)}`);

  const [start, end] = f.period === 'mes' ? state.monthBounds(ui.viewMonth) : [null, null];
  const q = normalizeText(f.q.trim());
  let all = [
    ...(f.type !== 'ingreso' ? state.gastosEntre(start, end).map(g => ({ ...g, type: 'gasto' })) : []),
    ...(f.type !== 'gasto' ? state.ingresosEntre(start, end).map(i => ({ ...i, type: 'ingreso' })) : [])
  ];
  if (f.cat !== 'all') {
    const kind = f.cat.slice(0, 1);
    const name = f.cat.slice(2);
    all = all.filter(m => kind === 'g' ? m.type === 'gasto' && m.macroCategoria === name
      : kind === 'm' ? m.type === 'gasto' && m.medioPago === name
      : kind === 'a' ? normalizeText(m.cuenta) === normalizeText(name)
      : m.type === 'ingreso' && m.tipoIngreso === name);
  }
  // Cuentas elegidas (varias a la vez); '' = movimientos sin cuenta
  const accSet = new Set(f.accs.map(a => normalizeText(a).trim()));
  if (accSet.size) all = all.filter(m => accSet.has(normalizeText(m.cuenta).trim()));
  if (f.concept !== 'all') {
    const type = f.concept.startsWith('i|') ? 'ingreso' : 'gasto';
    const concepto = f.concept.slice(2);
    all = all.filter(m => m.type === type && m.concepto === concepto);
  }
  if (q) {
    all = all.filter(m => [m.concepto, shortConcept(m.concepto), m.nota, m.tienda, m.subcategoria, m.macroCategoria, m.tipoIngreso, m.cuenta]
      .some(v => normalizeText(v).includes(q)));
  }
  // Transferencias entre cuentas (y ajustes de saldo): en "Todos", sin filtro de categoría o
  // concepto, o al filtrar por una de sus cuentas. No suman en ingresos ni en gastos.
  const catKind = f.cat === 'all' ? '' : f.cat.slice(0, 1);
  const realAccs = [...accSet].filter(Boolean);
  if (f.type === 'all' && f.concept === 'all' && catKind === '' && (!accSet.size || realAccs.length)) {
    let transfers = state.data.transferencias.filter(t => inRange(t.fecha, start, end));
    if (realAccs.length) transfers = transfers.filter(t => accSet.has(normalizeText(t.cuentaOrigen).trim()) || accSet.has(normalizeText(t.cuentaDestino).trim()));
    if (q) transfers = transfers.filter(t => ['transferencia', t.nota, t.cuentaOrigen, t.cuentaDestino, accountShortName(t.cuentaOrigen), accountShortName(t.cuentaDestino)].some(v => normalizeText(v).includes(q)));
    all = all.concat(transfers.map(t => ({ ...t, type: 'transferencia' })));
  }
  all.sort(sortMovements);

  const gastos = sumValor(all.filter(m => m.type === 'gasto'));
  const ingresos = sumValor(all.filter(m => m.type === 'ingreso'));
  setText('movSummaryCount', `${all.length} movimiento${all.length === 1 ? '' : 's'}`);
  setText('movSummaryExpense', state.formatMoney(gastos, { compact: true }));
  setText('movSummaryIncome', `+${state.formatMoney(ingresos, { compact: true })}`);
  document.getElementById('movSummaryIncome')?.parentElement.classList.toggle('hidden', f.type === 'gasto');
  document.getElementById('movSummaryExpense')?.parentElement.classList.toggle('hidden', f.type === 'ingreso');

  // Filtros: plegados tras un botón; los activos se ven como etiquetas que se quitan con ✕
  const panel = document.getElementById('movFiltersPanel');
  const chipsBox = document.getElementById('movFilterChips');
  const catSel = document.getElementById('movCategory');
  const chipsList = [
    f.type !== 'all' && ['type', f.type === 'gasto' ? 'Solo gastos' : 'Solo ingresos'],
    f.period === 'todo' && ['period', 'Todo el historial'],
    f.cat !== 'all' && ['cat', catSel?.selectedOptions[0]?.textContent || f.cat.slice(2)],
    f.concept !== 'all' && ['concept', shortConcept(f.concept.slice(2))],
    f.accs.length && ['accs', f.accs.length === 1 ? (f.accs[0] ? `Cuenta: ${accountChipText(f.accs[0])}` : 'Sin cuenta') : `${f.accs.length} cuentas`]
  ].filter(Boolean);
  renderMovAccounts();
  panel?.classList.toggle('hidden', !ui.movFiltersOpen);
  const fBtn = document.getElementById('movFiltersBtn');
  if (fBtn) {
    fBtn.setAttribute('aria-expanded', ui.movFiltersOpen);
    fBtn.innerHTML = `<span class="material-symbols-outlined text-[18px]">tune</span>Filtros${chipsList.length ? ` <span class="px-1.5 rounded-full bg-secondary text-on-secondary text-[11px] leading-[18px]">${chipsList.length}</span>` : ''}<span class="material-symbols-outlined text-[18px] transition-transform ${ui.movFiltersOpen ? 'rotate-180' : ''}">expand_more</span>`;
  }
  if (chipsBox) {
    chipsBox.innerHTML = chipsList.map(([k, label]) => `<button type="button" data-action="mov-clear" data-f="${k}" class="inline-flex items-center gap-0.5 pl-2.5 pr-1.5 h-8 rounded-full bg-secondary-container/40 text-on-surface text-label-md font-semibold max-w-full" aria-label="Quitar filtro ${escapeHtml(label)}"><span class="truncate">${escapeHtml(label)}</span><span class="material-symbols-outlined text-[16px]">close</span></button>`).join('')
      + (chipsList.length > 1 ? `<button type="button" data-action="mov-clear" data-f="all" class="h-8 px-2 text-label-md font-semibold text-secondary hover:underline">Quitar todos</button>` : '');
  }

  if (all.length === 0) {
    list.innerHTML = `
      <div class="p-6 text-center text-on-surface-variant bg-surface-container-lowest rounded-xl space-y-1">
        <span class="material-symbols-outlined text-[32px] text-outline">search_off</span>
        <p class="text-body-md">No hay movimientos con esos filtros.</p>
      </div>`;
    return;
  }

  // Agrupados por mes (con lo que quedó o faltó) y, dentro, por día (con lo gastado ese día)
  const MAX = 300;
  const groups = [];
  all.slice(0, MAX).forEach(m => {
    const k = String(m.fecha || '').slice(0, 7);
    let g = groups[groups.length - 1];
    if (!g || g.k !== k) groups.push(g = { k, days: [] });
    let d = g.days[g.days.length - 1];
    if (!d || d.fecha !== m.fecha) g.days.push(d = { fecha: m.fecha, items: [] });
    d.items.push(m);
  });
  list.innerHTML = groups.map(g => {
    const items = g.days.flatMap(d => d.items);
    const inc = sumValor(items.filter(m => m.type === 'ingreso'));
    const exp = sumValor(items.filter(m => m.type === 'gasto'));
    const net = inc - exp;
    const showNet = f.type === 'all' && inc > 0;
    return `
      <div class="space-y-2">
        <div class="flex items-center justify-between gap-2 px-1 pt-1">
          <span class="text-label-lg font-bold text-on-surface">${escapeHtml(/^\d{4}-\d{2}$/.test(g.k) ? monthLabel(g.k, true) : 'Sin fecha')}</span>
          ${showNet ? `<span class="text-label-md font-semibold ${net < 0 ? 'text-error' : 'text-secondary'}">${net < 0 ? 'Te faltaron' : 'Te quedaron'} ${state.formatMoney(Math.abs(net), { compact: true })}</span>` : ''}
        </div>
        ${g.days.map(d => {
          const dayExp = sumValor(d.items.filter(m => m.type === 'gasto'));
          return `
          <div>
            <div class="flex items-center justify-between gap-2 px-1 pb-1 text-[12px] text-on-surface-variant">
              <span class="font-semibold first-letter:uppercase">${escapeHtml(dayLabel(d.fecha))}</span>
              ${dayExp > 0 ? `<span>Gastaste ${state.formatMoney(dayExp)}</span>` : ''}
            </div>
            <div class="${MOV_CARD}">${d.items.map(movRowHtml).join('')}</div>
          </div>`;
        }).join('')}
      </div>`;
  }).join('') + (all.length > MAX ? `<p class="text-center text-[12px] text-outline py-2">Se muestran los ${MAX} más recientes; usa los filtros para acotar.</p>` : '');
  updateEditHints();
}

function deleteItem(type, id) {
  const item = state.find(type, id);
  if (!item) return;
  let extra = '';
  if (state.isFullSync() && item.remote) extra = '\n\nTambién se borrará de Google Sheets.';
  else if (item.synced === true && state.data.googleScriptUrl) extra = '\n\nSolo se elimina en la app: en Google Sheets debes borrarlo a mano (actualiza el Apps Script para que se borre solo).';
  const what = type === 'transferencia' ? `esta transferencia de ${formatCurrency(itemCAD(item), 'CAD')}` : `este registro de ${state.formatMoney(itemCOP(item))}`;
  if (!confirm(`¿Deseas eliminar ${what}?${extra}`)) return;

  state.deleteMovement(type, id);
  renderAll();
  showToast('Registro eliminado');
  if (state.isFullSync() && state.data.pendingDeletes.length > 0) {
    state.resendPending().then(left => {
      renderAll();
      if (left > 0) showToast('Eliminado en la app; se borrará de Sheets al recuperar la conexión', 'info');
    });
  }
}

// --------------------------------------------------------
// Cuentas: saldos por tarjeta, movimientos y transferencias
// --------------------------------------------------------
function accountRowsHtml(acc) {
  const open = ui.openAccount === acc.nombre;
  const t = TIPOS_CUENTA[acc.tipo] || TIPOS_CUENTA.debito;
  const bal = state.accountBalance(acc.nombre);
  const credit = acc.tipo === 'credito';
  const movs = state.accountMovements(acc.nombre);
  const balText = formatCurrency(credit ? Math.abs(bal) : bal, 'CAD');
  const balLabel = credit ? (bal > 0.004 ? 'Debes' : bal < -0.004 ? 'A favor' : 'Sin deuda') : 'Disponible';
  const balColor = credit ? (bal > 0.004 ? 'text-error' : 'text-secondary') : (bal < -0.004 ? 'text-error' : 'text-on-surface');
  const bank = bankOf(acc.nombre);
  // Ajustes de saldo de esta cuenta: el saldo de la app no cuadraba con el banco
  const ajustes = movs.filter(m => m.item.cuentaOrigen === AJUSTE_SALDO || m.item.cuentaDestino === AJUSTE_SALDO);
  const ajusteTotal = ajustes.reduce((a, m) => a + (credit ? -m.signed : m.signed), 0);
  const badge = bank
    ? `<span class="relative w-10 h-10 rounded-full flex items-center justify-center shrink-0 font-bold ${bank.sigla.length > 2 ? 'text-[11px]' : 'text-[14px]'} tracking-tight" style="background:${bank.bg};color:${bank.fg}" aria-hidden="true">${escapeHtml(bank.sigla)}
        <span class="absolute -bottom-1 -right-1.5 w-[18px] h-[18px] rounded-full bg-surface-container-lowest flex items-center justify-center shadow-xs">
          <span class="material-symbols-outlined text-[12px] ${credit ? 'text-error' : 'text-primary'}">${t.icon}</span>
        </span>
      </span>`
    : `<span class="w-10 h-10 rounded-full ${credit ? 'bg-error-container/50 text-error' : acc.tipo === 'efectivo' ? 'bg-secondary-container/60 text-secondary' : 'bg-primary/10 text-primary'} flex items-center justify-center shrink-0">
        <span class="material-symbols-outlined text-[20px]">${t.icon}</span>
      </span>`;
  const ajusteText = ajustes.length
    ? `Ajustes a mano: ${ajusteTotal < 0 ? '−' : '+'}${formatCurrency(Math.abs(ajusteTotal), 'CAD')} (${ajustes.length})`
    : '';
  const lastCheck = accountLastCheck(acc, movs);
  // Este mes: en crédito, lo cargado (compras) y lo pagado; en débito, lo que entró y salió
  const mk = currentMonthKey();
  const monthMovs = movs.filter(m => String(m.item.fecha || '').slice(0, 7) === mk && m.item.cuentaOrigen !== AJUSTE_SALDO && m.item.cuentaDestino !== AJUSTE_SALDO);
  const plus = monthMovs.filter(m => m.signed > 0).reduce((a, m) => a + m.signed, 0);
  const minus = monthMovs.filter(m => m.signed < 0).reduce((a, m) => a - m.signed, 0);
  const nCompras = monthMovs.filter(m => m.kind === 'gasto').length;
  const head = `
    <button type="button" data-action="toggle-account" data-account="${escapeHtml(acc.nombre)}" class="w-full flex items-center justify-between gap-3 p-3 text-left" aria-expanded="${open}">
      <span class="flex items-center gap-3 min-w-0">
        ${badge}
        <span class="flex flex-col min-w-0">
          <span class="text-body-md font-semibold text-on-surface truncate">${escapeHtml(accountShortName(acc.nombre))}</span>
          <span class="text-[11px] text-on-surface-variant truncate">${t.label} · ${movs.length} movimiento${movs.length === 1 ? '' : 's'}</span>
          <span class="text-[11px] text-on-surface-variant truncate">${checkAgeHtml(lastCheck)}</span>
        </span>
      </span>
      <span class="flex items-center gap-1 shrink-0">
        <span class="flex flex-col items-end leading-tight">
          <span class="text-[11px] text-on-surface-variant">${balLabel}</span>
          <span class="font-data-metric text-[15px] font-bold ${balColor} whitespace-nowrap">${bal < -0.004 && !credit ? '-' : ''}${credit ? balText : formatCurrency(Math.abs(bal), 'CAD')}</span>
        </span>
        <span class="material-symbols-outlined text-[20px] text-outline transition-transform ${open ? 'rotate-180' : ''}">expand_more</span>
      </span>
    </button>`;
  const edge = bank ? ` style="border-left:4px solid ${bank.bg}"` : '';
  // Tarjeta de crédito: lo cargado este mes y el botón para pagarla, siempre a la vista
  const payRow = credit ? `
    <div class="flex items-center justify-between gap-2 px-3 pb-2.5 -mt-1">
      <span class="text-[12px] text-on-surface-variant min-w-0 truncate">Este mes: <b class="text-on-surface">${formatCurrency(plus, 'CAD')}</b> en ${nCompras} compra${nCompras === 1 ? '' : 's'}${minus > 0.004 ? ` · pagado ${formatCurrency(minus, 'CAD')}` : ''}</span>
      ${bal > 0.004 ? `<button type="button" data-action="pay-card" data-account="${escapeHtml(acc.nombre)}" class="shrink-0 h-8 px-3 rounded-lg bg-primary text-on-primary text-label-md font-semibold flex items-center gap-1"><span class="material-symbols-outlined text-[16px]">payments</span>Pagar</button>` : ''}
    </div>` : '';
  if (!open) return `<div class="bg-surface-container-lowest rounded-xl shadow-xs overflow-hidden"${edge}>${head}${payRow}</div>`;

  let lastDay = '';
  const rows = movs.slice(0, 30).map(({ kind, item, signed }) => {
    const dayHead = item.fecha !== lastDay ? `<p class="text-[11px] font-semibold text-on-surface-variant pt-2 first-letter:uppercase">${escapeHtml(dayLabel(item.fecha))}</p>` : '';
    lastDay = item.fecha;
    const shown = credit ? -signed : signed; // en crédito, pagar (reduce deuda) se ve en positivo
    const title = kind === 'gasto' ? shortConcept(item.concepto) || item.subcategoria
      : kind === 'ingreso' ? shortConcept(item.concepto) || item.tipoIngreso
      : item.cuentaOrigen === AJUSTE_SALDO || item.cuentaDestino === AJUSTE_SALDO ? AJUSTE_SALDO
      : kind === 'salida' ? `Transferencia a ${accountShortName(item.cuentaDestino)}`
      : `Transferencia de ${accountShortName(item.cuentaOrigen)}`;
    const isTransfer = kind === 'salida' || kind === 'entrada';
    const del = isTransfer
      ? `<button type="button" data-action="delete-transfer" data-id="${escapeHtml(item.id)}" aria-label="Eliminar" class="p-1 rounded-full text-on-surface-variant hover:text-error"><span class="material-symbols-outlined text-[16px]">delete</span></button>`
      : '';
    const pending = item.synced === false && state.data.googleScriptUrl ? `<span class="material-symbols-outlined text-[13px] text-outline align-middle" title="Pendiente de enviar a Google Sheets">cloud_off</span>` : '';
    return `${dayHead}
      <div class="flex items-center justify-between gap-2 py-1.5 border-t border-slate-100 ${isTransfer ? '' : 'cursor-pointer'}" ${isTransfer ? '' : `role="button" data-action="edit" data-type="${kind}" data-id="${escapeHtml(item.id)}"`}>
        <span class="flex flex-col min-w-0">
          <span class="text-body-sm text-on-surface truncate">${isTransfer ? `<span class="material-symbols-outlined text-[14px] align-middle text-outline">${title === AJUSTE_SALDO ? 'tune' : 'swap_horiz'}</span> ` : ''}${escapeHtml(title)} ${pending}</span>
          ${item.nota ? `<span class="text-[11px] text-on-surface-variant truncate">${escapeHtml(item.nota)}</span>` : ''}
        </span>
        <span class="flex items-center gap-1 shrink-0">
          <span class="text-body-sm font-semibold ${shown < 0 ? 'text-on-surface' : 'text-secondary'} whitespace-nowrap">${shown < 0 ? '-' : '+'}${formatCurrency(Math.abs(shown), 'CAD')}</span>
          ${del}
        </span>
      </div>`;
  }).join('');
  const fd = isIsoDate(acc.fecha) ? formatDisplayDate(acc.fecha) : '';
  const since = !fd ? 'desde el primer registro' : /^(hoy|ayer)$/i.test(fd) ? `desde ${fd.toLowerCase()}` : `desde el ${fd}`;
  return `
    <div class="bg-surface-container-lowest rounded-xl shadow-xs overflow-hidden"${edge}>
      ${head}${payRow}
      <div class="px-3 pb-3 space-y-3">
        <div class="bg-surface-container-low rounded-lg p-2.5 space-y-2">
          <span class="text-[12px] font-semibold text-on-surface block">${credit ? 'Deuda inicial' : 'Saldo inicial'} (CAD) al empezar el día</span>
          <div class="flex items-center gap-2">
            <input type="number" inputmode="decimal" step="any" data-account-saldo="${escapeHtml(acc.nombre)}" value="${Number(acc.saldo || 0)}" class="w-28 h-9 px-2 rounded-lg bg-surface-container-lowest border border-slate-200 text-body-sm" aria-label="Saldo inicial"/>
            <input type="date" data-account-fecha="${escapeHtml(acc.nombre)}" value="${isIsoDate(acc.fecha) ? acc.fecha : localISODate()}" class="flex-1 min-w-0 h-9 px-2 rounded-lg bg-surface-container-lowest border border-slate-200 text-body-sm" aria-label="Fecha del saldo"/>
            <button type="button" data-action="save-account-start" data-account="${escapeHtml(acc.nombre)}" class="h-9 px-3 rounded-lg bg-primary text-on-primary text-label-md font-semibold">Guardar</button>
          </div>
          <p class="text-[11px] text-on-surface-variant">${credit ? 'Lo que debías' : 'Lo que tenías'} al empezar ese día.</p>
        </div>
        <div class="bg-surface-container-low rounded-lg p-2.5 space-y-2">
          <span class="text-[12px] font-semibold text-on-surface block">${credit ? 'Ajustar a la deuda real' : 'Ajustar al saldo real'} (CAD)</span>
          <div class="flex items-center gap-2">
            <input type="number" inputmode="decimal" step="any" data-account-real="${escapeHtml(acc.nombre)}" placeholder="${Math.abs(bal).toFixed(2)}" class="flex-1 min-w-0 h-9 px-2 rounded-lg bg-surface-container-lowest border border-slate-200 text-body-sm" aria-label="${credit ? 'Deuda real' : 'Saldo real'}"/>
            <button type="button" data-action="adjust-account" data-account="${escapeHtml(acc.nombre)}" class="h-9 px-3 rounded-lg bg-primary text-on-primary text-label-md font-semibold">Ajustar</button>
          </div>
          <p class="text-[11px] text-on-surface-variant">Escribe ${credit ? 'lo que debes hoy según el banco' : 'el saldo de hoy según el banco'}; la diferencia no cuenta como gasto.${ajusteText ? ` ${escapeHtml(ajusteText)}.` : ''}</p>
        </div>
        <div class="flex gap-2">
          ${credit ? '' : `<button type="button" data-action="open-transfer" data-account="${escapeHtml(acc.nombre)}" class="flex-1 h-9 rounded-lg border border-outline-variant text-label-md font-semibold text-secondary flex items-center justify-center gap-1"><span class="material-symbols-outlined text-[18px]">swap_horiz</span>Transferir</button>`}
          <button type="button" data-action="goto-account-movements" data-account="${escapeHtml(acc.nombre)}" class="flex-1 h-9 rounded-lg border border-outline-variant text-label-md font-semibold text-on-surface-variant flex items-center justify-center gap-1"><span class="material-symbols-outlined text-[18px]">receipt_long</span>Ver en Movimientos</button>
        </div>
        <div>
          <span class="text-[12px] font-semibold text-on-surface block">Movimientos ${since}</span>
          <span class="text-[11px] text-on-surface-variant block">Este mes: ${credit ? `cargado <b class="text-on-surface">${formatCurrency(plus, 'CAD')}</b> · pagado <b class="text-secondary">${formatCurrency(minus, 'CAD')}</b>` : `entró <b class="text-secondary">${formatCurrency(plus, 'CAD')}</b> · salió <b class="text-on-surface">${formatCurrency(minus, 'CAD')}</b>`}</span>
          ${rows || '<p class="text-body-sm text-on-surface-variant py-1">Aún no hay movimientos en esta cuenta.</p>'}
          ${movs.length > 30 ? `<p class="text-[11px] text-outline pt-1">Se muestran los 30 más recientes.</p>` : ''}
        </div>
      </div>
    </div>`;
}

// Bloques por persona plegados (se recuerdan en este dispositivo)
const ACC_OWNERS_KEY = 'gastosapp_acc_owners_closed';
function accOwnersClosed() {
  try { return new Set(JSON.parse(localStorage.getItem(ACC_OWNERS_KEY) || '[]')); } catch { return new Set(); }
}

function renderAccountsView() {
  const list = document.getElementById('accountsList');
  if (!list) return;
  const accounts = state.accounts();
  const { disponible, deuda, neto } = state.accountsTotals();
  setText('accDisponible', formatCurrency(disponible, 'CAD'));
  const dispEl = document.getElementById('accDisponible');
  if (dispEl) dispEl.className = `text-label-lg font-bold ${disponible < -0.004 ? 'text-red-300' : 'text-secondary-fixed'}`;
  setText('accDeuda', formatCurrency(deuda, 'CAD'));
  setText('accNeto', formatCurrency(neto, 'CAD'));

  // Un bloque por persona (Lina, Santiago…) y al final las compartidas, como Efectivo.
  // Dentro de cada bloque, primero débito y efectivo, después las tarjetas de crédito.
  const owners = [...new Set(accounts.map(a => a.titular).filter(Boolean))].sort((x, y) => x.localeCompare(y));
  const blocks = [...owners.map(o => ({ title: o, accs: accounts.filter(a => a.titular === o) })),
    { title: 'Compartidas', shared: true, accs: accounts.filter(a => !a.titular) }]
    .filter(b => b.accs.length)
    .map(b => {
      const accs = [...b.accs].sort((x, y) => (x.tipo === 'credito') - (y.tipo === 'credito') || accounts.indexOf(x) - accounts.indexOf(y));
      let disp = 0, debt = 0;
      accs.forEach(a => { const v = state.accountBalance(a.nombre); if (a.tipo === 'credito') debt += v; else disp += v; });
      return { ...b, accs, disp, debt, neto: disp - debt, hasCredit: accs.some(a => a.tipo === 'credito') };
    });
  const money = v => `${v < -0.004 ? '−' : ''}${formatCurrency(Math.abs(v), 'CAD')}`;
  const closed = accOwnersClosed();
  list.innerHTML = blocks.map(b => `
      <div class="space-y-2">
        <button type="button" data-action="toggle-owner" data-owner="${escapeHtml(b.title)}" aria-expanded="${!closed.has(b.title)}" class="w-full flex items-center justify-between gap-2 px-1 pt-1 text-left">
          <span class="flex items-center gap-2 min-w-0">
            <span class="material-symbols-outlined text-[20px] text-on-surface-variant shrink-0 transition-transform ${closed.has(b.title) ? '' : 'rotate-90'}">chevron_right</span>
            <span class="w-7 h-7 rounded-full ${b.shared ? 'bg-secondary-container/60 text-secondary' : 'bg-primary-container text-on-primary'} flex items-center justify-center shrink-0 text-[13px] font-bold">
              ${b.shared ? '<span class="material-symbols-outlined text-[16px]">group</span>' : escapeHtml(b.title.charAt(0).toUpperCase())}
            </span>
            <span class="text-label-lg font-bold text-on-surface shrink-0">${escapeHtml(b.title)}</span>
          </span>
          <span class="flex flex-col items-end leading-tight min-w-0 text-right">
            <span class="text-label-md font-bold ${b.neto < -0.004 ? 'text-error' : 'text-secondary'}">${money(b.neto)}</span>
            ${b.hasCredit ? `<span class="text-[11px] text-on-surface-variant">Disponible ${money(b.disp)} · Deuda ${money(b.debt)}</span>` : ''}
          </span>
        </button>
        ${closed.has(b.title) ? '' : b.accs.map(accountRowsHtml).join('')}
      </div>`).join('');
  renderCardPayments();

  const out = state.movementsOutsideAccounts();
  const note = document.getElementById('accNote');
  if (note) {
    const parts = [];
    const pl = n => (n === 1 ? '' : 's');
    if (out.sinCuenta > 0) parts.push(`${out.sinCuenta} movimiento${pl(out.sinCuenta)} sin cuenta no se incluye${out.sinCuenta === 1 ? '' : 'n'} en los saldos (edítalo${pl(out.sinCuenta)} en Movimientos para elegirla).`);
    if (out.otraCuenta > 0) parts.push(`${out.otraCuenta} movimiento${pl(out.otraCuenta)} tiene${out.otraCuenta === 1 ? '' : 'n'} una cuenta inactiva o que ya no existe y no se incluye${out.otraCuenta === 1 ? '' : 'n'} en los saldos.`);
    note.innerHTML = parts.map(p => `<p>${escapeHtml(p)}</p>`).join('');
    note.classList.toggle('hidden', parts.length === 0);
  }
  renderAccountsReconcile();
}

// "¿Por qué no es igual a ingresos − gastos?": del total de ingresos − gastos al saldo neto, fila por fila
function renderAccountsReconcile() {
  const box = document.getElementById('accReconcileRows');
  if (!box) return;
  const { rows, counts, neto, diff } = state.accountsReconcile();

  // Alerta: hay una diferencia entre ingresos − gastos y el saldo en cuentas
  const alert = document.getElementById('accAlert');
  const hasDiff = Math.abs(diff) >= 0.01;
  document.getElementById('navCuentasDot')?.classList.toggle('hidden', !hasDiff);
  document.getElementById('accReconcile')?.classList.toggle('hidden', !hasDiff);
  // La alerta ya nombra los movimientos sin cuenta: la nota azul sobraría
  if (hasDiff) document.getElementById('accNote')?.classList.add('hidden');
  if (alert) {
    alert.classList.toggle('hidden', !hasDiff);
    if (hasDiff) {
      const pl = (n, a, b) => `${n} ${n === 1 ? a : b}`;
      const causes = [
        counts.sinCuenta && `${pl(counts.sinCuenta, 'movimiento', 'movimientos')} sin cuenta`,
        counts.otraCuenta && `${pl(counts.otraCuenta, 'movimiento', 'movimientos')} en cuentas inactivas o que ya no existen`,
        counts.ajustes && pl(counts.ajustes, 'corrección de saldo hecha a mano', 'correcciones de saldo hechas a mano'),
        counts.transf && `${pl(counts.transf, 'transferencia', 'transferencias')} con cuentas fuera del cálculo`
      ].filter(Boolean);
      alert.innerHTML = `
        <div class="flex items-start gap-2">
          <span class="material-symbols-outlined text-[20px] text-error shrink-0">warning</span>
          <div class="min-w-0 space-y-1">
            <p class="font-bold text-on-error-container">Tus cuentas no coinciden con tus movimientos por ${diff < 0 ? '−' : '+'}${formatCurrency(Math.abs(diff), 'CAD')}</p>
            <p class="text-on-error-container/90">Se debe a: ${escapeHtml(causes.join(', '))}.</p>
            <div class="flex flex-wrap items-center gap-x-4 gap-y-1">
              ${counts.sinCuenta ? `<button type="button" data-action="assign-accounts" class="inline-flex items-center gap-1 h-8 px-3 rounded-lg bg-error text-on-error font-semibold">Asignar cuenta (${counts.sinCuenta})</button>` : ''}
              <button type="button" data-action="open-reconcile" class="font-semibold text-error underline underline-offset-2">Ver por qué</button>
            </div>
          </div>
        </div>`;
    }
  }
  const n = k => (counts[k] ? ` (${counts[k]})` : '');
  const lines = [
    ['Ingresos − gastos de todo el historial', rows.total, true],
    [`Movimientos sin cuenta${n('sinCuenta')}`, rows.sinCuenta],
    [`En cuentas inactivas o que ya no existen${n('otraCuenta')}`, rows.otraCuenta],
    [`Antes de la fecha del saldo inicial${n('antes')} · ya están en ese saldo`, rows.antes],
    ['Saldos iniciales (las deudas restan)', rows.saldos],
    [`Correcciones de saldo hechas a mano${n('ajustes')}`, rows.ajustes],
    [`Transferencias con cuentas fuera del cálculo${n('transf')}`, rows.transf]
  ].filter(([, v, always]) => always || Math.abs(v) >= 0.005);
  const sum = lines.reduce((a, [, v]) => a + v, 0);
  const rounding = Math.round((neto - sum) * 100) / 100;
  if (Math.abs(rounding) >= 0.005) lines.push(['Redondeo', rounding]);
  const money = v => `${v < 0 ? '−' : '+'} ${formatCurrency(Math.abs(v), 'CAD')}`;
  box.innerHTML = lines.map(([label, v], i) => `
      <div class="flex items-start justify-between gap-3">
        <span class="text-on-surface-variant">${escapeHtml(label)}</span>
        <span class="font-semibold whitespace-nowrap ${i === 0 ? 'text-on-surface' : v < 0 ? 'text-error' : 'text-secondary'}">${i === 0 ? (v < 0 ? '−' : '') + formatCurrency(Math.abs(v), 'CAD') : money(v)}</span>
      </div>`).join('') + `
      <div class="flex items-start justify-between gap-3 border-t border-outline-variant pt-2 font-bold text-on-surface">
        <span>Saldo en cuentas</span>
        <span class="whitespace-nowrap">${neto < 0 ? '−' : ''}${formatCurrency(Math.abs(neto), 'CAD')}</span>
      </div>`;
}

function saveAccountStart(nombre) {
  const key = CSS.escape(nombre);
  const saldoEl = document.querySelector(`[data-account-saldo="${key}"]`);
  const fechaEl = document.querySelector(`[data-account-fecha="${key}"]`);
  const val = Number(saldoEl?.value);
  if (saldoEl?.value.trim() === '' || !Number.isFinite(val)) {
    showToast('Introduce un saldo válido', 'error');
    return;
  }
  state.setAccountStart(nombre, val, fechaEl?.value);
  renderAll();
  showToast(`Saldo inicial de ${accountShortName(nombre)} guardado`);
}

// Registra la diferencia entre el saldo de la app y el real como un ajuste (transferencia
// con la contraparte "Ajuste de saldo"), de modo que el saldo de la cuenta quede igual al real
function adjustAccount(nombre) {
  const acc = state.account(nombre);
  const el = document.querySelector(`[data-account-real="${CSS.escape(nombre)}"]`);
  const real = Number(el?.value);
  if (!acc || !el || el.value.trim() === '' || !Number.isFinite(real)) {
    showToast(`Escribe ${acc?.tipo === 'credito' ? 'la deuda real' : 'el saldo real'}`, 'error');
    return;
  }
  markAccountChecked(acc.nombre);
  const diff = adjustAccountTo(acc, real);
  if (diff === 0) {
    showToast('El saldo ya coincide; no hace falta ajustar', 'info');
    renderAll();
    return;
  }
  renderAll();
  showToast(`Ajuste de ${diff > 0 ? '+' : '-'}${formatCurrency(Math.abs(diff), 'CAD')} en ${accountShortName(acc.nombre)}`);
}

// Registra el ajuste para que el saldo de la app quede en `real`. Devuelve la diferencia (0 si ya coincidía).
function adjustAccountTo(acc, real) {
  const actual = state.accountBalance(acc.nombre);
  const diff = Math.round((real - actual) * 100) / 100;
  if (Math.abs(diff) < 0.005) return 0;
  // Débito/efectivo: subir el saldo = entra dinero. Crédito: subir la deuda = sale de la tarjeta.
  const entra = acc.tipo === 'credito' ? diff < 0 : diff > 0;
  const monto = Math.abs(diff);
  const rate = Math.round(cadRate() * 100) / 100;
  state.addMovement('transferencia', {
    fecha: localISODate(),
    valor: Math.round(monto * rate),
    moneda: 'CAD',
    montoOriginal: monto,
    tasa: rate,
    cuentaOrigen: entra ? AJUSTE_SALDO : acc.nombre,
    cuentaDestino: entra ? acc.nombre : AJUSTE_SALDO,
    nota: `Saldo de la app ${formatCurrency(actual, 'CAD')} → real ${formatCurrency(real, 'CAD')}`
  }).then(() => renderAll());
  return diff;
}

function fillTransferSelects(origen) {
  const opts = state.accounts().map(a => `<option value="${escapeHtml(a.nombre)}">${escapeHtml(a.nombre)}</option>`).join('');
  const from = document.getElementById('trOrigen');
  const to = document.getElementById('trDestino');
  if (!from || !to) return;
  from.innerHTML = opts;
  to.innerHTML = opts;
  const acc = state.account(origen);
  if (acc && acc.tipo === 'credito') {
    // Pagar la tarjeta: el destino es la tarjeta y el origen, una débito del mismo titular
    to.value = acc.nombre;
    const fromAcc = state.accounts().find(a => a.tipo === 'debito' && a.titular === acc.titular) || state.accounts().find(a => a.tipo !== 'credito');
    if (fromAcc) from.value = fromAcc.nombre;
  } else if (acc) {
    from.value = acc.nombre;
    const other = state.accounts().find(a => a.nombre !== acc.nombre && a.tipo === 'credito' && a.titular === acc.titular) || state.accounts().find(a => a.nombre !== acc.nombre);
    if (other) to.value = other.nombre;
  } else {
    // Sin cuenta de partida (botón general): que el destino no sea la misma cuenta que el origen
    const other = state.accounts().find(a => a.nombre !== from.value);
    if (other) to.value = other.nombre;
  }
}

function openTransferModal(origen) {
  ui.convertGasto = null;
  setText('transferTitle', 'Transferir entre cuentas');
  setText('trHint', 'Mueve dinero entre tus cuentas o paga una tarjeta de crédito. No cuenta como gasto ni como ingreso.');
  setText('trSaveBtn', 'Guardar transferencia');
  fillTransferSelects(origen);
  const amt = document.getElementById('trMonto');
  const fecha = document.getElementById('trFecha');
  const nota = document.getElementById('trNota');
  if (amt) amt.value = '';
  if (fecha) fecha.value = localISODate();
  if (nota) nota.value = '';
  openModal('transferModal');
  setTimeout(() => amt?.focus(), 50);
}

function saveTransfer() {
  const from = state.account(document.getElementById('trOrigen')?.value);
  const to = state.account(document.getElementById('trDestino')?.value);
  const val = Math.round(parseFloat(document.getElementById('trMonto')?.value) * 100) / 100;
  const fechaVal = document.getElementById('trFecha')?.value;
  const nota = (document.getElementById('trNota')?.value || '').trim();
  if (!from || !to) return showToast('Elige las dos cuentas', 'error');
  if (from.nombre === to.nombre) return showToast('La cuenta de origen y la de destino deben ser distintas', 'error');
  if (!val || val <= 0) return showToast('Introduce un monto válido', 'error');
  const rate = Math.round(cadRate() * 100) / 100;
  const item = {
    fecha: isIsoDate(fechaVal) ? fechaVal : localISODate(),
    valor: Math.round(val * rate),
    moneda: 'CAD',
    montoOriginal: val,
    tasa: rate,
    cuentaOrigen: from.nombre,
    cuentaDestino: to.nombre,
    nota
  };
  state.addMovement('transferencia', item).then(saved => {
    renderAll();
    if (state.data.googleScriptUrl && saved.synced === false && state.supportsAccounts()) {
      showToast('Transferencia guardada; se enviará a Google Sheets al recuperar la conexión', 'info');
    }
  });
  closeModal('transferModal');
  const convertId = ui.convertGasto;
  ui.convertGasto = null;
  if (convertId && state.find('gasto', convertId)) {
    // Era un pago de tarjeta registrado como gasto: queda la transferencia y se quita el gasto
    const sheetNote = state.data.googleScriptUrl && !state.isFullSync() && state.find('gasto', convertId).synced === true;
    state.deleteMovement('gasto', convertId);
    if (state.isFullSync() && state.data.pendingDeletes.length > 0) state.resendPending().then(() => renderAll());
    renderAll();
    showToast(sheetNote ? 'Convertido en pago de tarjeta (borra el gasto a mano en Google Sheets)' : `Convertido en pago de tarjeta de ${formatCurrency(val, 'CAD')}: ya no cuenta como gasto`);
    return;
  }
  renderAll();
  showToast(`Transferencia de ${formatCurrency(val, 'CAD')} registrada`);
}

// ---- Pagos de tarjeta registrados como gasto --------------------------------
// Un gasto de «Tarjetas de crédito» pagado desde una débito (o sin cuenta) suele ser el pago de
// la tarjeta: las compras ya se contaron como gasto, así que se cuentan dos veces y la deuda de
// la tarjeta no baja. Los intereses que cobra el banco se cargan a la propia tarjeta (cuenta de
// crédito), así que esos no aparecen aquí.
const NOT_PAYMENT_KEY = 'gastosapp_not_card_payment';
function notPaymentIds() {
  try { return new Set(JSON.parse(localStorage.getItem(NOT_PAYMENT_KEY) || '[]')); } catch { return new Set(); }
}
function cardPaymentSuspects() {
  const no = notPaymentIds();
  return state.data.gastos.filter(g => {
    if (no.has(g.id) || !/tarjeta/.test(normalizeText(g.subcategoria))) return false;
    const acc = state.account(g.cuenta);
    return !acc || acc.tipo !== 'credito';
  }).sort(sortMovements);
}
function markNotPayment(id) {
  const no = notPaymentIds();
  no.add(id);
  localStorage.setItem(NOT_PAYMENT_KEY, JSON.stringify([...no]));
  renderAccountsView();
  showToast('Queda como gasto');
}
// La tarjeta que probablemente se pagó: la del banco que nombra el concepto o la nota
function guessPaymentCard(g) {
  const bank = bankOf(`${g.concepto || ''} ${g.nota || ''}`);
  if (!bank) return null;
  const credits = state.accounts().filter(a => a.tipo === 'credito' && bankOf(a.nombre) === bank);
  const owner = state.account(g.cuenta)?.titular;
  return credits.find(a => a.titular === owner) || credits[0] || null;
}
function renderCardPayments() {
  const box = document.getElementById('accPayments');
  const list = document.getElementById('accPaymentsList');
  if (!box || !list) return;
  const items = cardPaymentSuspects();
  box.classList.toggle('hidden', !items.length);
  if (!items.length) { list.innerHTML = ''; return; }
  setText('accPaymentsTitle', `¿${items.length === 1 ? 'Un pago' : `${items.length} pagos`} de tarjeta registrado${items.length === 1 ? '' : 's'} como gasto?`);
  list.innerHTML = items.map(g => {
    const card = guessPaymentCard(g);
    return `
      <div class="rounded-lg bg-surface-container-lowest p-2.5 space-y-2 shadow-xs">
        <div class="flex items-start justify-between gap-2">
          <div class="min-w-0">
            <p class="text-body-sm font-semibold text-on-surface truncate">${escapeHtml(shortConcept(g.concepto) || g.subcategoria)}</p>
            <p class="text-[11px] text-on-surface-variant flex items-center gap-1 min-w-0">${escapeHtml(dayLabel(g.fecha))} · ${g.cuenta ? accountChip(g.cuenta) : 'sin cuenta'}${g.nota ? ` · <span class="truncate">${escapeHtml(g.nota)}</span>` : ''}</p>
          </div>
          <span class="text-body-sm font-bold text-on-surface whitespace-nowrap">${formatCurrency(itemCAD(g), 'CAD')}</span>
        </div>
        <div class="flex gap-2">
          <button type="button" data-action="convert-payment" data-id="${escapeHtml(g.id)}" class="flex-1 h-9 rounded-lg bg-primary text-on-primary text-label-md font-semibold">Fue un pago${card ? ` a ${escapeHtml(accountChipText(card.nombre))}` : ''}</button>
          <button type="button" data-action="not-payment" data-id="${escapeHtml(g.id)}" class="h-9 px-3 rounded-lg border border-outline-variant text-label-md font-semibold text-on-surface-variant">Es un gasto</button>
        </div>
      </div>`;
  }).join('');
}
// Abre la transferencia con los datos del gasto; al guardarla, el gasto se quita
function openPaymentConversion(id) {
  const g = state.find('gasto', id);
  if (!g) return;
  const from = state.account(g.cuenta);
  const debit = from && from.tipo !== 'credito' ? from : null;
  // Sin banco en el concepto: una tarjeta de crédito del mismo titular, o la primera que haya
  const credits = state.accounts().filter(a => a.tipo === 'credito');
  const card = guessPaymentCard(g) || credits.find(a => a.titular === debit?.titular) || credits[0] || null;
  openTransferModal(card ? card.nombre : undefined);
  const set = (elId, v) => { const el = document.getElementById(elId); if (el && v !== undefined) el.value = v; };
  if (debit) set('trOrigen', debit.nombre);
  if (card) set('trDestino', card.nombre);
  set('trMonto', Math.round(itemCAD(g) * 100) / 100);
  set('trFecha', isIsoDate(g.fecha) ? g.fecha : localISODate());
  set('trNota', [`Pago de tarjeta (antes gasto «${shortConcept(g.concepto)}»)`, g.moneda === 'COP' ? `${formatCurrency(g.valor, 'COP')} COP` : '', g.nota].filter(Boolean).join(' · ').slice(0, 200));
  ui.convertGasto = id;
  setText('transferTitle', 'Convertir en pago de tarjeta');
  setText('trHint', `Revisa de qué cuenta salió y qué tarjeta pagaste. Al guardar, el gasto de ${formatCurrency(itemCAD(g), 'CAD')} se quita (también de Google Sheets) y queda como transferencia: la deuda de la tarjeta baja y no cuenta como gasto.`);
  setText('trSaveBtn', 'Convertir en pago');
}

// Pagar una tarjeta: la transferencia con la tarjeta como destino y su deuda como monto
function openCardPayment(nombre) {
  const acc = state.account(nombre);
  if (!acc) return;
  openTransferModal(acc.nombre);
  const debt = state.accountBalance(acc.nombre);
  const amt = document.getElementById('trMonto');
  if (amt && debt > 0.004) amt.value = Math.round(debt * 100) / 100;
  const nota = document.getElementById('trNota');
  if (nota) nota.value = 'Pago de la tarjeta';
  setText('transferTitle', `Pagar ${accountChipText(acc.nombre)}`);
  setText('trHint', 'El pago no es un gasto (las compras ya se contaron): baja la deuda de la tarjeta y el saldo de la cuenta de origen. El monto sugerido es toda la deuda; cámbialo si pagas menos.');
  setText('trSaveBtn', 'Registrar pago');
}

// ---- Revisión con el banco ---------------------------------------------------
const ACC_CHECKED_KEY = 'gastosapp_acc_checked';
function accountsChecked() {
  try { return JSON.parse(localStorage.getItem(ACC_CHECKED_KEY) || '{}') || {}; } catch { return {}; }
}
function markAccountChecked(nombre) {
  const m = accountsChecked();
  m[normalizeText(nombre).trim()] = localISODate();
  localStorage.setItem(ACC_CHECKED_KEY, JSON.stringify(m));
}
// Última vez que el saldo de la cuenta se comparó con el banco: saldo inicial, ajuste o revisión
function accountLastCheck(acc, movs) {
  const dates = [isIsoDate(acc.fecha) ? acc.fecha : '', accountsChecked()[normalizeText(acc.nombre).trim()] || ''];
  movs.forEach(m => { if (m.item.cuentaOrigen === AJUSTE_SALDO || m.item.cuentaDestino === AJUSTE_SALDO) dates.push(m.item.fecha || ''); });
  return dates.filter(isIsoDate).sort().pop() || '';
}
function checkAgeHtml(last) {
  if (!last) return '<span class="text-amber-700">Sin revisar con el banco</span>';
  const days = Math.max(0, Math.round((parseISODate(localISODate()) - parseISODate(last)) / 864e5));
  const txt = days === 0 ? 'Revisada con el banco hoy' : `Revisada con el banco hace ${days} día${days === 1 ? '' : 's'}`;
  return `<span class="${days > 30 ? 'text-amber-700 font-semibold' : ''}">${txt}</span>`;
}
function openBankCheck() {
  const list = document.getElementById('bankCheckList');
  if (!list) return;
  list.innerHTML = accountsByOwner(state.accounts()).map(([owner, accs]) => `
    <div class="space-y-1.5">
      <p class="text-[11px] font-semibold text-on-surface-variant">${escapeHtml(owner)}</p>
      ${accs.map(a => {
        const bal = state.accountBalance(a.nombre);
        const credit = a.tipo === 'credito';
        return `<label class="flex items-center justify-between gap-2 p-2 rounded-lg bg-surface-container-low">
          <span class="min-w-0">
            <span class="block text-body-sm font-semibold text-on-surface truncate">${accountChip(a.nombre)}</span>
            <span class="block text-[11px] text-on-surface-variant">${credit ? 'Deuda en la app' : 'En la app'}: ${formatCurrency(credit ? bal : bal, 'CAD')}</span>
          </span>
          <input type="number" inputmode="decimal" step="any" data-bank-real="${escapeHtml(a.nombre)}" placeholder="${credit ? 'Deuda' : 'Saldo'} banco" aria-label="${credit ? 'Deuda' : 'Saldo'} según el banco: ${escapeHtml(a.nombre)}" class="w-28 h-9 px-2 rounded-lg bg-surface-container-lowest border border-slate-200 text-body-sm text-right"/>
        </label>`;
      }).join('')}
    </div>`).join('');
  openModal('bankCheckModal');
}
function saveBankCheck() {
  let checked = 0, adjusted = 0;
  document.querySelectorAll('#bankCheckList [data-bank-real]').forEach(el => {
    if (el.value.trim() === '') return;
    const real = Number(el.value);
    const acc = state.account(el.dataset.bankReal);
    if (!acc || !Number.isFinite(real)) return;
    checked++;
    markAccountChecked(acc.nombre);
    if (adjustAccountTo(acc, real) !== 0) adjusted++;
  });
  if (!checked) return showToast('Escribe el saldo de al menos una cuenta', 'error');
  closeModal('bankCheckModal');
  renderAll();
  showToast(adjusted ? `${checked} cuenta${checked === 1 ? '' : 's'} revisada${checked === 1 ? '' : 's'}; ${adjusted} ajustada${adjusted === 1 ? '' : 's'}` : `Todo cuadra: ${checked} cuenta${checked === 1 ? '' : 's'} revisada${checked === 1 ? '' : 's'}`);
}

// --------------------------------------------------------
// Catálogo de conceptos (dentro de Presupuesto)
// --------------------------------------------------------
function initCategorySearch() {
  const input = document.getElementById('categorySearch');
  const clear = document.getElementById('clearSearch');
  if (!input) return;
  input.addEventListener('input', () => {
    ui.categorySearch = input.value;
    if (clear) clear.classList.toggle('hidden', !input.value);
    renderBudgetsView();
  });
  if (clear) {
    clear.addEventListener('click', () => {
      input.value = '';
      ui.categorySearch = '';
      clear.classList.add('hidden');
      renderBudgetsView();
      input.focus();
    });
  }
}

// Subcategorías de una macro que coinciden con la búsqueda (null si nada coincide)
function filteredSubcategories(macro, conf, q) {
  let subs = Object.entries(conf.subcategorias);
  if (!q || normalizeText(macro).includes(q)) return subs;
  subs = subs
    .map(([sub, list]) => [sub, normalizeText(sub).includes(q) ? list : list.filter(c => normalizeText(c).includes(q) || normalizeText(shortConcept(c)).includes(q))])
    .filter(([, list]) => list.length > 0);
  return subs.length ? subs : null;
}

// Botones de renombrar y eliminar (Ajustes → Categorías)
function catalogEditButtons(attrs, label) {
  return `<span class="flex items-center shrink-0">
      <button type="button" data-action="cat-rename" ${attrs} class="p-1 rounded-full text-on-surface-variant hover:text-primary hover:bg-surface-container" aria-label="Renombrar ${escapeHtml(label)}"><span class="material-symbols-outlined text-[16px] align-middle">edit</span></button>
      <button type="button" data-action="cat-delete" ${attrs} class="p-1 rounded-full text-on-surface-variant hover:text-error hover:bg-error-container/40" aria-label="Eliminar ${escapeHtml(label)}"><span class="material-symbols-outlined text-[16px] align-middle">delete</span></button>
    </span>`;
}

function conceptsBlock(macro, subs, conceptSpent = {}, trend = null, forceOpen = false) {
  const m = escapeHtml(macro);
  const cur = displayCurrency() === 'CAD' ? 'CA$' : '$';
  return subs.map(([sub, list]) => {
    const subLimit = state.conceptBudgetsOf(macro, sub).reduce((a, c) => a + state.budgetToCOP(c.limite), 0);
    // Todo lo gastado en la subcategoría (también conceptos que ya no están en el catálogo)
    const prefix = budgetKey(macro, sub, '').slice(0, -3); // '["macro","sub",' sin el concepto
    const allKeys = Object.keys(conceptSpent).filter(k => k.startsWith(prefix));
    const subTotal = allKeys.reduce((a, k) => a + conceptSpent[k], 0);
    const subSpent = allKeys.filter(k => state.data.presupuestosConcepto[k] > 0).reduce((a, k) => a + conceptSpent[k], 0);
    const subFuera = subTotal - subSpent;
    const subLevel = budgetLevel(subSpent, subLimit);
    // Mes anterior, con la misma cuenta que se muestra (lo que tiene límite, o todo si no hay límites)
    const open = forceOpen || ui.openSubs.has(subKey(macro, sub));
    const head = `<span class="text-[11px] text-on-surface-variant shrink-0 text-right">Gastaste <b class="text-on-surface">${state.formatMoney(subTotal)}</b></span>`;
    return `
    <div class="p-2.5 bg-surface-container-lowest rounded-lg shadow-xs space-y-1.5">
      <button type="button" data-action="toggle-sub" data-macro="${m}" data-sub="${escapeHtml(sub)}" aria-expanded="${open}" class="w-full flex items-center justify-between gap-2 text-left">
        <span class="flex items-center gap-0.5 min-w-0">
          <span class="material-symbols-outlined text-[18px] text-on-surface-variant shrink-0 transition-transform duration-200 ${open ? 'rotate-90' : ''}">chevron_right</span>
          <span class="text-body-md font-semibold text-on-surface truncate">${escapeHtml(sub)}</span>
        </span>
        ${head}
      </button>
      ${subLimit > 0 ? `
        <div title="Con límite: ${escapeHtml(state.formatMoney(subSpent))} de ${escapeHtml(state.formatMoney(subLimit))} · ${escapeHtml(budgetRemainShort(subLevel, subSpent, subLimit))}${subFuera > 0 ? ` · sin límite: ${escapeHtml(state.formatMoney(subFuera))}` : ''}">${budgetBarHtml(subSpent, subLimit, subLevel)}</div>` : ''}
      <div class="${open ? '' : 'hidden'} space-y-1.5">
      ${list.map(c => {
        const attrs = `data-macro="${m}" data-sub="${escapeHtml(sub)}" data-concepto="${escapeHtml(c)}"`;
        const custom = isCustomConcept(macro, sub, c);
        const k = budgetKey(macro, sub, c);
        const limit = state.conceptBudgetCOP(macro, sub, c);
        const spent = conceptSpent[k] || 0;
        const pct = limit > 0 ? (spent / limit) * 100 : 0;
        const level = budgetLevel(spent, limit);
        const cTrend = trend ? budgetTrendHtml(spent, trend.prevConcept[k] || 0, trend) : '';
        return `
          <div class="border-t border-slate-100 pt-1.5">
            <div class="flex items-center justify-between gap-2">
              <span class="flex items-center gap-0.5 min-w-0 ${custom ? 'text-on-secondary-container' : 'text-on-surface'}">
                <button type="button" data-action="use-concept" ${attrs} class="text-body-sm text-left truncate hover:text-primary" title="${escapeHtml(c)} · tocar para registrar">${escapeHtml(shortConcept(c))}</button>
              </span>
              <span class="relative shrink-0">
                <span class="absolute left-2 top-1/2 -translate-y-1/2 text-outline text-[11px]">${cur}</span>
                <input type="number" inputmode="decimal" min="0" step="any" data-budget-concept ${attrs} value="${conceptBudgetInputValue(macro, sub, c)}" placeholder="Sin límite" class="w-28 h-8 pl-8 pr-2 rounded-lg bg-surface-container-low border border-slate-200 text-right text-body-sm text-on-surface font-semibold outline-none focus:ring-2 focus:ring-secondary placeholder:font-normal placeholder:text-outline" aria-label="Límite mensual de ${escapeHtml(c)}"/>
              </span>
            </div>
            <div class="flex items-center gap-2 mt-0.5">
              <span class="text-[11px] ${BUDGET_TEXT[level]} whitespace-nowrap">Gastado ${state.formatMoney(spent)}${limit > 0 ? ` · ${level === 'full' ? '✓ completo' : level === 'over' ? `+${state.formatMoney(spent - limit)}` : `${Math.round(pct)}%`}` : ''}</span>
              ${limit > 0 ? `<div class="flex-1">${budgetBarHtml(spent, limit, level, 'h-1.5')}</div>` : ''}
            </div>
            ${cTrend ? `<p class="text-[11px] text-right leading-tight">${cTrend}</p>` : ''}
          </div>`;
      }).join('')}
      </div>
    </div>`;
  }).join('');
}

// Límite de un concepto en la moneda mostrada, para el campo editable ('' si no tiene)
function conceptBudgetInputValue(macro, sub, concepto) {
  const cop = state.conceptBudgetCOP(macro, sub, concepto);
  if (!(cop > 0)) return '';
  const v = toDisplay(cop);
  return displayCurrency() === 'CAD' ? Math.round(v * 100) / 100 : Math.round(v);
}

function useConcept(macro, sub, concepto) {
  resetForm();
  form.type = 'gasto';
  form.macro = macro;
  form.sub = sub;
  form.concepto = concepto;
  switchView('registrar');
  renderFormSelectors();
  document.getElementById('expenseAmountInput')?.focus();
}

function removeCustomConcept(macro, sub, concepto) {
  if (!confirm(`¿Quitar el concepto "${concepto}" de ${sub}?\nLos registros existentes no se modifican.`)) return;
  removeLocalConcept(macro, sub, concepto);
  renderAll();
  renderFormSelectors();
  showToast('Concepto eliminado');
}

function openCategoryModal() {
  const macroSel = document.getElementById('newCatMacro');
  if (macroSel) {
    macroSel.innerHTML = macroList().map(m => `<option value="${escapeHtml(m)}">${escapeHtml(m)}</option>`).join('')
      + (state.canEditCatalog() ? '<option value="__new__">+ Nueva macro-categoría…</option>' : '');
    macroSel.value = macroList().includes(form.macro) ? form.macro : macroList()[0];
  }
  const macroName = document.getElementById('newCatMacroName');
  if (macroName) macroName.value = '';
  updateCategorySubOptions();
  const subInput = document.getElementById('newCatSub');
  const conceptInput = document.getElementById('newCatConcept');
  if (subInput) subInput.value = '';
  if (conceptInput) conceptInput.value = '';
  openModal('categoryModal');
  setTimeout(() => subInput?.focus(), 200);
}

function updateCategorySubOptions() {
  const macro = document.getElementById('newCatMacro')?.value;
  document.getElementById('newCatMacroNameBox')?.classList.toggle('hidden', macro !== '__new__');
  const list = document.getElementById('newCatSubList');
  if (!list || !macro) return;
  list.innerHTML = Object.keys(getCategorias()[macro]?.subcategorias || {}).map(s => `<option value="${escapeHtml(s)}"></option>`).join('');
}

function saveNewCategory() {
  const sel = document.getElementById('newCatMacro')?.value;
  const isNewMacro = sel === '__new__';
  let macro = isNewMacro ? (document.getElementById('newCatMacroName')?.value || '').trim().slice(0, 60) : sel;
  let sub = (document.getElementById('newCatSub')?.value || '').trim().slice(0, 60);
  const concepto = (document.getElementById('newCatConcept')?.value || '').trim().slice(0, 80);
  if (isNewMacro && !macro) return showToast('Escribe el nombre de la macro-categoría', 'error');
  // Si ya existe con otras mayúsculas, se usa la existente
  macro = macroList().find(m => sameName(m, macro)) ?? macro;
  if ((!isNewMacro && !getCategorias()[macro]) || !sub || !concepto) {
    showToast('Completa la subcategoría y el concepto', 'error');
    return;
  }
  sub = Object.keys(getCategorias()[macro]?.subcategorias || {}).find(x => sameName(x, sub)) ?? sub;
  const existing = getCategorias()[macro]?.subcategorias[sub] || [];
  if (existing.some(c => normalizeText(c) === normalizeText(concepto))) {
    showToast('Ese concepto ya existe en esa subcategoría', 'error');
    return;
  }
  if (state.supportsCatalogEdit()) {
    // Script v10: queda en el catálogo de inmediato y se envía a BDGastos (o queda en cola sin conexión)
    const cat = editableCatalog();
    ((cat[macro] = cat[macro] || {})[sub] = cat[macro][sub] || []).push(concepto);
    form.macro = macro;
    form.sub = sub;
    form.concepto = concepto;
    ui.openAcc.add(macro);
    ui.openSubs.add(subKey(macro, sub));
    ui.catalogOpen.add(macro);
    state.queueCatalogOp('addCatalog', { type: 'gasto', macro, sub, concepto });
    closeModal('categoryModal');
    renderAll();
    renderFormSelectors();
    showToast(`Concepto "${concepto}" añadido a ${sub}${isNewMacro ? ` (nueva macro-categoría ${macro})` : ''}`);
    return;
  }
  // Se guarda en la app de inmediato; con el script v6 también se agrega a BDGastos
  const subs = state.data.customCategorias[macro] || (state.data.customCategorias[macro] = {});
  (subs[sub] || (subs[sub] = [])).push(concepto);
  state.save();

  form.macro = macro;
  form.sub = sub;
  form.concepto = concepto;
  ui.openAcc.add(macro);
  ui.openSubs.add(subKey(macro, sub));
  ui.catalogOpen.add(macro);
  closeModal('categoryModal');
  renderAll();
  renderFormSelectors();

  if (state.isFullSync() && state.data.sheetsVersion >= 6) {
    state.callSheets({ action: 'addCatalog', type: 'gasto', macro, sub, concepto }).then(r => {
      if (r.ok) {
        // Ya está en la hoja: pasa al catálogo de la hoja y deja de ser un concepto local
        const cat = state.data.catalogoSheets && state.data.catalogoSheets.gasto;
        if (cat) {
          cat[macro] = cat[macro] || {};
          cat[macro][sub] = cat[macro][sub] || [];
          if (!cat[macro][sub].includes(concepto)) cat[macro][sub].push(concepto);
        }
        removeLocalConcept(macro, sub, concepto);
        renderAll();
        showToast(`Concepto "${concepto}" añadido a ${sub} y a BDGastos`);
      } else {
        showToast(`"${concepto}" quedó solo en la app: ${r.error || 'no se pudo agregar a BDGastos'}`, 'error');
      }
    });
  } else {
    showToast(`Concepto "${concepto}" añadido a ${sub}`);
  }
}

function removeLocalConcept(macro, sub, concepto) {
  const subs = state.data.customCategorias[macro];
  if (!subs || !subs[sub]) return;
  subs[sub] = subs[sub].filter(c => c !== concepto);
  if (subs[sub].length === 0) delete subs[sub];
  if (Object.keys(subs).length === 0) delete state.data.customCategorias[macro];
  state.save();
}

// --------------------------------------------------------
// Editar el catálogo de gastos (script v10; sin Sheets, solo en este dispositivo)
// Una ruta es [macro], [macro, sub] o [macro, sub, concepto]. Renombrar a un nombre que ya
// existe combina los dos; así "eliminar moviendo los gastos a otro" es renombrar al destino.
// --------------------------------------------------------
const CATALOG_LEVELS = ['macro-categoría', 'subcategoría', 'concepto'];

function sameName(a, b) {
  return String(a ?? '').trim().toLowerCase() === String(b ?? '').trim().toLowerCase();
}

// ¿La ruta [m, s, c] empieza por `path`? (sin distinguir mayúsculas, como el script)
function pathMatches(vals, path) {
  return path.every((p, i) => sameName(vals[i], p));
}

function pathLabel(path) {
  return path.map((p, i) => (i === 2 ? shortConcept(p) : p)).join(' › ');
}

// Catálogo base editable: el de la hoja, o (sin hoja) una copia del de la app
function editableCatalog() {
  const sc = state.data.catalogoSheets || (state.data.catalogoSheets = { gasto: null, ingreso: null });
  if (!sc.gasto || !Object.keys(sc.gasto).length) sc.gasto = JSON.parse(JSON.stringify(baseGastoCatalog()));
  return sc.gasto;
}

// { macro: { sub: [conceptos] } } → misma forma con el prefijo `from` cambiado por `to` (sin repetidos).
// Con to = null quita lo que empiece por `from`.
function mapCatalog(map, from, to) {
  const out = {};
  Object.entries(map || {}).forEach(([m, subs]) => Object.entries(subs || {}).forEach(([sb, list]) => {
    (list || []).forEach(c => {
      let t = [m, sb, c];
      if (pathMatches(t, from)) {
        if (!to) return;
        t = [...to, ...t.slice(from.length)];
      }
      // Si ya existe con otras mayúsculas, se usa el nombre existente
      const mk = Object.keys(out).find(k => sameName(k, t[0])) ?? t[0];
      const subsOut = out[mk] || (out[mk] = {});
      const sk = Object.keys(subsOut).find(k => sameName(k, t[1])) ?? t[1];
      const target = subsOut[sk] || (subsOut[sk] = []);
      if (!target.some(x => sameName(x, t[2]))) target.push(t[2]);
    });
  }));
  return out;
}

// Gastos y recurrentes que usan la ruta
function catalogUsage(path) {
  const gastos = state.data.gastos.filter(g => pathMatches([g.macroCategoria, g.subcategoria, g.concepto], path)).length;
  const recurrentes = state.data.recurrentes.filter(t => t.type === 'gasto' && pathMatches([t.datos.macroCategoria, t.datos.subcategoria, t.datos.concepto], path)).length;
  return { gastos, recurrentes, total: gastos + recurrentes };
}

// Límites (generales y por concepto) con el prefijo cambiado; al combinar, se suman. to = null los quita.
function mapBudgets(from, to) {
  const round = v => (state.data.presupuestoMoneda === 'CAD' ? Math.round(v * 100) / 100 : Math.round(v));
  let changed = false;
  if (from.length === 1) {
    const p = state.data.presupuestos;
    Object.keys(p).filter(k => sameName(k, from[0])).forEach(k => {
      const v = Number(p[k]) || 0;
      delete p[k];
      changed = true;
      if (!to) return;
      const nk = Object.keys(p).find(x => sameName(x, to[0])) ?? to[0];
      p[nk] = round((Number(p[nk]) || 0) + v);
    });
  }
  const pc = {};
  Object.entries(state.data.presupuestosConcepto).forEach(([k, v]) => {
    let t = JSON.parse(k);
    if (pathMatches(t, from)) {
      changed = true;
      if (!to) return;
      t = [...to, ...t.slice(from.length)];
    }
    const nk = budgetKey(...t);
    pc[nk] = pc[nk] === undefined ? Number(v) : round(Number(pc[nk]) + Number(v));
  });
  state.data.presupuestosConcepto = pc;
  return changed;
}

function renameGastosPath(from, to) {
  state.data.gastos.forEach(g => {
    const vals = [g.macroCategoria, g.subcategoria, g.concepto];
    if (!pathMatches(vals, from)) return;
    const t = [...to, ...vals.slice(from.length)];
    [g.macroCategoria, g.subcategoria, g.concepto] = t;
  });
}

function renameCatalogPath(from, to) {
  const re = vals => (pathMatches(vals, from) ? [...to, ...vals.slice(from.length)] : null);
  const sc = editableCatalog();
  state.data.catalogoSheets.gasto = mapCatalog(sc, from, to);
  state.data.customCategorias = mapCatalog(state.data.customCategorias, from, to);
  // Gastos: en la hoja los cambia el script; aquí se cambian igual (los pendientes se envían con el nombre nuevo)
  renameGastosPath(from, to);
  state.data.recurrentes.filter(t => t.type === 'gasto').forEach(tpl => {
    const d = tpl.datos;
    const t = re([d.macroCategoria, d.subcategoria, d.concepto]);
    if (!t) return;
    [d.macroCategoria, d.subcategoria, d.concepto] = [t[0], t[1] ?? d.subcategoria, t[2] ?? d.concepto];
    state.markRecurringDirty(tpl);
  });
  const budgetsChanged = mapBudgets(from, to);
  if (from.length === 1) {
    if (ui.openAcc.delete(from[0])) ui.openAcc.add(to[0]);
    if (ui.catalogOpen.delete(from[0])) ui.catalogOpen.add(to[0]);
    if (sameName(conceptTrend.macro, from[0])) conceptTrend.macro = to[0];
  }
  state.queueCatalogOp('renameCatalog', { from, to });
  if (budgetsChanged) state.markBudgetsDirty();
  else state.save();
}

function deleteCatalogPath(from) {
  state.data.catalogoSheets.gasto = mapCatalog(editableCatalog(), from, null);
  state.data.customCategorias = mapCatalog(state.data.customCategorias, from, null);
  const budgetsChanged = mapBudgets(from, null);
  if (from.length === 1) ui.openAcc.delete(from[0]);
  state.queueCatalogOp('deleteCatalog', { from });
  if (budgetsChanged) state.markBudgetsDirty();
  else state.save();
}

// Ajustes → Categorías de gastos: árbol con renombrar y eliminar
function renderCatalogModal() {
  const list = document.getElementById('catalogList');
  if (!list) return;
  const editable = state.canEditCatalog();
  setText('catalogHint', editable
    ? 'Renombrar también cambia los gastos ya registrados. Si eliminas algo con gastos, eliges a dónde moverlos.'
    : 'Para renombrar o eliminar desde aquí, actualiza el Apps Script a la v10. Mientras tanto se cambian en la hoja (BDGastos).');
  const cats = getCategorias();
  list.innerHTML = Object.entries(cats).map(([macro, conf]) => {
    const m = escapeHtml(macro);
    const open = ui.catalogOpen.has(macro);
    const subsEntries = Object.entries(conf.subcategorias);
    const nConceptos = subsEntries.reduce((a, [, l]) => a + l.length, 0);
    const subs = subsEntries.map(([sub, conceptos]) => {
      const sa = `data-macro="${m}" data-sub="${escapeHtml(sub)}"`;
      return `
        <div class="bg-surface-container-lowest rounded-lg p-2 space-y-1">
          <div class="flex items-center justify-between gap-2">
            <span class="text-body-sm font-semibold text-on-surface truncate">${escapeHtml(sub)}</span>
            ${editable ? catalogEditButtons(`data-level="2" ${sa}`, sub) : ''}
          </div>
          ${conceptos.map(c => {
            const ca = `${sa} data-concepto="${escapeHtml(c)}"`;
            const action = editable ? catalogEditButtons(`data-level="3" ${ca}`, c)
              : isCustomConcept(macro, sub, c) ? `<button type="button" data-action="remove-concept" ${ca} class="p-1 text-on-surface-variant hover:text-error shrink-0" aria-label="Quitar concepto"><span class="material-symbols-outlined text-[16px] align-middle">close</span></button>` : '';
            return `<div class="flex items-center justify-between gap-2 border-t border-slate-100 pt-1">
              <span class="text-body-sm text-on-surface-variant truncate" title="${escapeHtml(c)}">${escapeHtml(shortConcept(c))}</span>${action}
            </div>`;
          }).join('')}
        </div>`;
    }).join('');
    return `
      <div class="rounded-xl bg-surface-container-low">
        <div class="flex items-center gap-1 p-2">
          <button type="button" data-action="toggle-catalog-macro" data-macro="${m}" class="flex-1 flex items-center gap-2 text-left min-w-0" aria-expanded="${open}">
            <span class="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 text-white" style="background-color: ${conf.color}"><span class="material-symbols-outlined text-[18px]">${conf.icon}</span></span>
            <span class="flex flex-col min-w-0">
              <span class="text-body-md font-bold text-on-surface truncate">${m}</span>
              <span class="text-[11px] text-on-surface-variant">${subsEntries.length} subcategoría${subsEntries.length === 1 ? '' : 's'} · ${nConceptos} concepto${nConceptos === 1 ? '' : 's'}</span>
            </span>
            <span class="material-symbols-outlined text-[20px] text-outline ml-auto transition-transform ${open ? 'rotate-180' : ''}">expand_more</span>
          </button>
          ${editable ? catalogEditButtons(`data-level="1" data-macro="${m}"`, macro) : ''}
        </div>
        ${open ? `<div class="px-2 pb-2 space-y-1.5">${subs}</div>` : ''}
      </div>`;
  }).join('');
}

function catalogNotEditable() {
  if (state.canEditCatalog()) return false;
  showToast(state.data.sheetsProtocol === 2
    ? 'Actualiza el Apps Script a la v10 (apps-script/Code.gs) para editar el catálogo desde la app'
    : 'Con este script el catálogo solo se edita en la hoja (BDGastos)', 'error');
  return true;
}

function pathFromDataset(d) {
  return [d.macro, d.sub, d.concepto].slice(0, Number(d.level));
}

// Hermanos (mismo nivel y mismo padre) de una ruta
function catalogSiblings(path) {
  const cats = getCategorias();
  if (path.length === 1) return Object.keys(cats);
  if (path.length === 2) return Object.keys(cats[path[0]]?.subcategorias || {});
  return cats[path[0]]?.subcategorias[path[1]] || [];
}

// Destinos posibles al eliminar moviendo: rutas del mismo nivel, salvo la propia
function catalogTargets(path) {
  const cats = getCategorias();
  const out = [];
  Object.entries(cats).forEach(([m, conf]) => {
    if (path.length === 1) { out.push({ group: '', path: [m] }); return; }
    Object.entries(conf.subcategorias).forEach(([sb, list]) => {
      if (path.length === 2) out.push({ group: m, path: [m, sb] });
      else list.forEach(c => out.push({ group: `${m} › ${sb}`, path: [m, sb, c] }));
    });
  });
  return out.filter(t => !pathMatches(t.path, path) || t.path.length !== path.length);
}

function openCatalogEdit(mode, path) {
  if (catalogNotEditable()) return;
  const level = CATALOG_LEVELS[path.length - 1];
  const name = path[path.length - 1];
  ui.catEditing = { mode, path };
  const nameInput = document.getElementById('catEditName');
  const target = document.getElementById('catEditTarget');
  setText('catEditTitle', mode === 'rename' ? `Renombrar ${level}` : `Eliminar ${level}`);
  document.getElementById('catEditNameBox')?.classList.toggle('hidden', mode !== 'rename');
  document.getElementById('catEditTargetBox')?.classList.toggle('hidden', mode !== 'move');
  if (mode === 'rename') {
    if (nameInput) nameInput.value = name;
    setText('catEditText', `«${pathLabel(path)}». También cambian los gastos ya registrados, sus límites y los recurrentes${state.supportsCatalogEdit() ? ', en la app y en la hoja' : ''}. Si escribes un nombre que ya existe, se combinan.`);
  } else {
    const u = catalogUsage(path);
    const parts = [];
    if (u.gastos) parts.push(`${u.gastos} gasto${u.gastos === 1 ? '' : 's'}`);
    if (u.recurrentes) parts.push(`${u.recurrentes} recurrente${u.recurrentes === 1 ? '' : 's'}`);
    setText('catEditText', `«${pathLabel(path)}» tiene ${parts.join(' y ')}. Elige a dónde moverlos${path.length < 3 ? ` (sus ${path.length === 1 ? 'subcategorías y conceptos' : 'conceptos'} pasan al destino)` : ''}; después se elimina.`);
    if (target) {
      const groups = {};
      catalogTargets(path).forEach(t => (groups[t.group] = groups[t.group] || []).push(t));
      target.innerHTML = Object.entries(groups).map(([g, list]) => {
        const opts = list.map(t => `<option value="${escapeHtml(JSON.stringify(t.path))}">${escapeHtml(path.length === 3 ? shortConcept(t.path[2]) : t.path[t.path.length - 1])}</option>`).join('');
        return g ? `<optgroup label="${escapeHtml(g)}">${opts}</optgroup>` : opts;
      }).join('');
    }
  }
  setText('catEditSaveText', mode === 'rename' ? 'Renombrar' : 'Mover y eliminar');
  openModal('catalogEditModal');
  if (mode === 'rename') setTimeout(() => { nameInput?.focus(); nameInput?.select(); }, 100);
}

function startCatalogDelete(path) {
  if (catalogNotEditable()) return;
  if (path.length === 1 && macroList().length <= 1) return showToast('Debe quedar al menos una macro-categoría', 'error');
  if (catalogUsage(path).total > 0) {
    if (!catalogTargets(path).length) return showToast('No hay otro destino al cual mover sus gastos', 'error');
    openCatalogEdit('move', path);
    return;
  }
  const children = path.length === 1 ? ' con todas sus subcategorías y conceptos' : path.length === 2 ? ' con todos sus conceptos' : '';
  if (!confirm(`¿Eliminar ${CATALOG_LEVELS[path.length - 1]} «${pathLabel(path)}»${children}? No tiene gastos registrados. Sus límites de presupuesto también se quitan.`)) return;
  deleteCatalogPath(path);
  renderAll();
  renderFormSelectors();
  showToast(`«${pathLabel(path)}» eliminado`);
}

function saveCatalogEdit() {
  const ed = ui.catEditing;
  if (!ed) return;
  const { mode, path } = ed;
  let to;
  if (mode === 'rename') {
    const name = (document.getElementById('catEditName')?.value || '').trim().slice(0, path.length === 3 ? 80 : 60);
    if (!name) return showToast('Escribe el nombre', 'error');
    if (name === path[path.length - 1]) { closeModal('catalogEditModal'); return; }
    const existing = catalogSiblings(path).find(x => sameName(x, name) && !sameName(x, path[path.length - 1]));
    if (existing && !confirm(`Ya existe «${existing}». ¿Combinar «${path[path.length - 1]}» con «${existing}»?`)) return;
    to = [...path.slice(0, -1), existing ?? name];
  } else {
    try { to = JSON.parse(document.getElementById('catEditTarget')?.value || 'null'); } catch (e) { to = null; }
    if (!Array.isArray(to) || to.length !== path.length) return showToast('Elige el destino', 'error');
  }
  renameCatalogPath(path, to);
  ui.catEditing = null;
  closeModal('catalogEditModal');
  renderAll();
  renderFormSelectors();
  showToast(mode === 'rename' ? `Renombrado a «${pathLabel(to)}»` : `Movido a «${pathLabel(to)}» y eliminado «${pathLabel(path)}»`);
}

// --------------------------------------------------------
// Presupuestos
// --------------------------------------------------------
function renderBudgetsView() {
  const container = document.getElementById('budgetList');
  if (!container) return;

  const key = ui.viewMonth;
  const b = budgetSummary(key);
  const dim = daysInMonth(key);
  const day = b.isCurrent ? new Date().getDate() : dim;

  setText('budgetHeroTotal', state.formatMoney(b.budget));
  setText('budgetHeroSpent', state.formatMoney(b.spent));
  const heroLevel = heroBudgetBar('budgetHeroTrack', b.spent, b.budget);
  const over = heroLevel === 'over';
  setText('budgetHeroRemainingLabel', over ? 'Te pasaste' : 'Disponible');
  const remEl = document.getElementById('budgetHeroRemaining');
  if (remEl) {
    remEl.textContent = over ? state.formatMoney(-b.rem) : heroLevel === 'full' ? '✓ Justo el límite' : state.formatMoney(b.rem);
    remEl.className = `text-label-lg font-bold ${over ? 'text-red-300' : heroLevel === 'near' ? 'text-amber-300' : 'text-secondary-fixed'}`;
  }

  const monthGastos = state.gastosEntre(...state.monthBounds(key));
  const { spent: macroTotals, fuera: macroFuera } = state.budgetSpent(monthGastos);
  const conceptSpent = conceptSpentOf(monthGastos);
  // Mes anterior, para comparar
  const prevKey = shiftMonth(key, -1);
  const prevGastos = state.gastosEntre(...state.monthBounds(prevKey));
  const trend = { label: monthLabel(prevKey).toLowerCase(), isCurrent: b.isCurrent, prevConcept: conceptSpentOf(prevGastos) };

  // Proyección: solo se extiende al resto del mes lo variable. Los gastos fijos (recurrentes y
  // conceptos que ya llegaron justo a su límite, como un alquiler) no se repiten.
  const isFixed = g => !!g.recurrenteId || budgetLevel(conceptSpent[budgetKey(g.macroCategoria, g.subcategoria, g.concepto)] || 0,
    state.conceptBudgetCOP(g.macroCategoria, g.subcategoria, g.concepto)) === 'full';
  const { spent: variableMacro } = state.budgetSpent(monthGastos.filter(g => !isFixed(g)));
  const factor = b.isCurrent && day > 0 ? dim / day - 1 : 0;
  const projectedTotal = b.spent + Object.values(variableMacro).reduce((a, v) => a + v, 0) * factor;
  const proj = document.getElementById('budgetHeroProjection');
  if (proj) {
    const pctProj = b.budget > 0 ? Math.round((projectedTotal / b.budget) * 100) : 0;
    proj.innerHTML = b.isCurrent
      ? `A este ritmo: <b class="${pctProj > 100 ? 'text-red-300' : 'text-on-primary'}">${state.formatMoney(projectedTotal)}</b>${b.budget > 0 ? ` (${pctProj}%)` : ''} al cerrar el mes`
      : `Cerraste el mes en ${state.formatMoney(b.spent)}`;
    proj.title = b.isCurrent ? 'Proyección: lo variable se extiende al resto del mes; los gastos fijos (recurrentes y conceptos ya completos) no se repiten.' : '';
  }
  const categorias = getCategorias();
  const q = normalizeText(ui.categorySearch.trim());

  // Expandir / contraer todo
  const allOpen = budgetsAllOpen(categorias);
  const expandBtn = document.getElementById('budgetExpandAll');
  if (expandBtn) {
    expandBtn.innerHTML = `<span class="material-symbols-outlined text-[18px]">${allOpen ? 'unfold_less' : 'unfold_more'}</span>${allOpen ? 'Contraer' : 'Expandir'}`;
    expandBtn.title = allOpen ? 'Contraer todas las categorías' : 'Abrir todas las categorías y subcategorías';
    expandBtn.setAttribute('aria-pressed', allOpen);
  }
  saveBudgetOpen();

  const cards = Object.keys(categorias).map(macro => {
    const conf = categorias[macro];
    const subs = filteredSubcategories(macro, conf, q);
    if (!subs) return '';
    const isOpen = q ? true : ui.openAcc.has(macro);
    const limit = state.budgetCOP(macro);
    const spent = macroTotals[macro] || 0;
    const pctRaw = limit > 0 ? (spent / limit) * 100 : 0;
    const projected = spent + (variableMacro[macro] || 0) * factor;

    const level = budgetLevel(spent, limit);
    const fueraM = macroFuera[macro] || 0;
    let status, statusClass;
    if (limit <= 0) { status = 'Sin límite asignado'; statusClass = 'text-outline'; }
    else if (level === 'over') { status = `Excedido por ${state.formatMoney(spent - limit)}`; statusClass = 'text-error'; }
    else if (level === 'full') { status = '✓ Completo: gastaste justo el límite'; statusClass = 'text-primary'; }
    else if (level === 'near') { status = `Cerca del tope: quedan ${state.formatMoney(limit - spent)}`; statusClass = 'text-amber-700'; }
    else if (b.isCurrent && projected > limit) { status = `Ojo: a este ritmo llegarás a ${state.formatMoney(projected)}`; statusClass = 'text-on-surface-variant'; }
    else { status = `Vas bien: quedan ${state.formatMoney(limit - spent)}`; statusClass = 'text-secondary'; }

    const m = escapeHtml(macro);
    const byConcepts = state.conceptBudgetsOf(macro).length > 0;
    const limitField = byConcepts
      ? `<span class="text-body-sm text-on-surface-variant text-right">Límite <b class="text-on-surface">${state.formatMoney(limit)}</b></span>`
      : `<label class="flex items-center gap-1.5 text-body-sm text-on-surface-variant">
            Límite
            <span class="relative">
              <span class="absolute left-2 top-1/2 -translate-y-1/2 text-outline text-[12px]">${displayCurrency() === 'CAD' ? 'CA$' : '$'}</span>
              <input type="number" inputmode="decimal" min="0" step="any" data-budget="${m}" value="${budgetInputValue(macro)}" class="w-28 h-9 pl-9 pr-2 rounded-lg bg-surface-container-low border border-slate-200 text-right text-on-surface font-semibold outline-none focus:ring-2 focus:ring-secondary" aria-label="Presupuesto mensual de ${m}"/>
            </span>
          </label>`;
    return `
      <div class="bg-surface-container-lowest rounded-xl shadow-xs p-space-md space-y-2.5">
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-2.5 min-w-0">
            <div class="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 text-white" style="background-color: ${conf.color}">
              <span class="material-symbols-outlined text-[22px]">${conf.icon}</span>
            </div>
            <div class="min-w-0">
              <p class="text-body-md font-bold text-on-surface truncate">${m}</p>
              <p class="text-body-sm ${statusClass} truncate">${escapeHtml(status)}</p>
            </div>
          </div>
          <span class="text-label-md font-semibold text-on-surface-variant shrink-0">${limit > 0 ? `${Math.round(pctRaw)}%` : '—'}</span>
        </div>
        ${budgetBarHtml(spent, limit, level)}
        <div class="flex items-center justify-between gap-3">
          <span class="text-body-sm text-on-surface-variant"${fueraM > 0 ? ` title="Además gastaste ${escapeHtml(state.formatMoney(fueraM))} en conceptos sin límite, que no cuentan en la barra"` : ''}>Gastaste <b class="text-on-surface">${state.formatMoney(spent)}</b></span>
          ${limitField}
        </div>
        <button type="button" class="w-full pt-1 flex items-center justify-between text-body-sm text-secondary font-semibold" data-action="toggle-acc" data-macro="${m}" aria-expanded="${isOpen}">
          <span class="flex items-center gap-1">
            <span class="material-symbols-outlined text-[18px]">account_tree</span>
            ${isOpen ? 'Ocultar subcategorías' : `Ver subcategorías (${subs.length})`}
          </span>
          <span class="material-symbols-outlined text-[20px] transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}">expand_more</span>
        </button>
        <div class="${isOpen ? '' : 'hidden'} -mx-space-md -mb-space-md px-space-md pb-space-md pt-2 bg-surface-container-low rounded-b-xl space-y-2">
          ${conceptsBlock(macro, subs, conceptSpent, trend, !!q)}
        </div>
      </div>
    `;
  }).join('');

  container.innerHTML = cards.trim() || `
    <div class="p-6 text-center text-on-surface-variant bg-surface-container-lowest rounded-xl">
      <p class="text-body-md">No hay categorías ni conceptos que coincidan.</p>
    </div>
  `;
}

// Estado de un gasto frente a su límite. "Completo" es llegar justo al límite (p. ej. un
// alquiler fijo): no es pasarse, así que no se pinta de rojo. Rojo solo si se excede.
function budgetLevel(spent, limit) {
  if (!(limit > 0)) return 'none';
  const diff = toDisplay(spent - limit); // en la moneda mostrada, con tolerancia de medio centavo
  if (diff > 0.005) return 'over';
  if (diff >= -0.005) return 'full';
  return spent / limit >= 0.85 ? 'near' : 'ok';
}
const BUDGET_BAR = { ok: 'bg-secondary', near: 'bg-amber-500', full: 'bg-emerald-400', over: 'bg-error', none: 'bg-secondary' };
const BUDGET_TEXT = { ok: 'text-on-surface-variant', near: 'text-amber-700 font-semibold', full: 'text-primary font-semibold', over: 'text-error font-semibold', none: 'text-on-surface-variant' };
function budgetRemainShort(level, spent, limit) {
  if (level === 'over') return `te pasaste ${state.formatMoney(spent - limit)}`;
  if (level === 'full') return '✓ justo el límite';
  return `quedan ${state.formatMoney(limit - spent)}`;
}

// Barra de presupuesto. Si se excede, la barra se llena y se ve dónde estaba el límite:
// la parte hasta el límite en gris y solo lo que se pasó en rojo.
function budgetBarHtml(spent, limit, level, h = 'h-2') {
  const track = `w-full ${h} rounded-full bg-surface-container-high overflow-hidden`;
  if (level === 'over') {
    const at = Math.max(0, Math.min(100, (limit / spent) * 100));
    return `<div class="${track} flex" title="Límite ${state.formatMoney(limit)} · te pasaste ${state.formatMoney(spent - limit)}"><div class="h-full bg-outline-variant" style="width: ${at}%"></div><div class="h-full flex-1 bg-error border-l-2 border-white"></div></div>`;
  }
  const pct = limit > 0 ? Math.min((spent / limit) * 100, 100) : 0;
  return `<div class="${track}"><div class="h-full rounded-full transition-all duration-500 ${BUDGET_BAR[level]}" style="width: ${pct}%"></div></div>`;
}

// Comparación con el mes anterior, siempre con la misma frase («En noviembre: CA$X»). La flecha
// solo aparece en meses ya cerrados: en el mes en curso aún falta gastar, y «↓» engañaría.
function budgetTrendHtml(cur, prev, t) {
  if (!(cur > 0) && !(prev > 0)) return '';
  const base = `En ${escapeHtml(t.label)}: ${prev > 0 ? state.formatMoney(prev) : 'nada'}`;
  if (t.isCurrent || !(prev > 0)) return `<span class="text-on-surface-variant">${base}</span>`;
  const diff = toDisplay(cur - prev);
  if (Math.abs(diff) < 0.005) return `<span class="text-on-surface-variant">${base} (igual)</span>`;
  const up = diff > 0;
  return `<span class="text-on-surface-variant">${base}</span> <span class="${up ? 'text-amber-700' : 'text-secondary'}">(${up ? '↑' : '↓'} ${state.formatMoney(Math.abs(cur - prev))} ${up ? 'más' : 'menos'})</span>`;
}

// Monto sin «.00» cuando es redondo (CA$117 en vez de CA$117.00)
function moneyShort(cop) {
  return state.formatMoney(cop).replace(/[.,]00(?!\d)/, '');
}

// Gastado por concepto (clave = budgetKey)
function conceptSpentOf(gastos) {
  const out = {};
  gastos.forEach(g => {
    const k = budgetKey(g.macroCategoria, g.subcategoria, g.concepto);
    out[k] = (out[k] || 0) + itemCOP(g);
  });
  return out;
}

function budgetsAllOpen(categorias) {
  return Object.entries(categorias).every(([macro, conf]) => ui.openAcc.has(macro)
    && Object.keys(conf.subcategorias).every(sub => ui.openSubs.has(subKey(macro, sub))));
}

function toggleAllBudgets() {
  const categorias = getCategorias();
  if (budgetsAllOpen(categorias)) {
    ui.openAcc.clear();
    ui.openSubs.clear();
  } else {
    Object.entries(categorias).forEach(([macro, conf]) => {
      ui.openAcc.add(macro);
      Object.keys(conf.subcategorias).forEach(sub => ui.openSubs.add(subKey(macro, sub)));
    });
  }
  renderBudgetsView();
}

// Límite en la moneda que se está mostrando, para el campo editable
function budgetInputValue(macro) {
  const v = toDisplay(state.budgetCOP(macro));
  return displayCurrency() === 'CAD' ? Math.round(v * 100) / 100 : Math.round(v);
}

function resetBudgets() {
  if (!confirm('¿Restablecer los presupuestos sugeridos para todas las categorías? También se borran los límites por concepto.')) return;
  state.data.presupuestos = { ...PRESUPUESTOS_DEFAULT };
  state.data.presupuestosConcepto = {};
  state.data.presupuestoMoneda = 'COP';
  state.ensureBudgetCurrency('CAD'); // los sugeridos están en COP: se pasan a CAD con la tasa de hoy
  state.markBudgetsDirty();
  renderAll();
  showToast('Presupuestos restablecidos');
}

// --------------------------------------------------------
// Estadísticas
// --------------------------------------------------------
function renderStatisticsView() {
  const period = ui.statsPeriod;
  const r = periodRange(period, ui.viewMonth);
  const gastos = state.gastosEntre(r.start, r.end);
  const totalGastos = sumValor(gastos);
  const totalIngresos = sumValor(state.ingresosEntre(r.start, r.end));
  const macroTotals = state.macroTotals(gastos);

  document.querySelectorAll('#statPeriodPills [data-period]').forEach(btn => {
    const active = btn.dataset.period === period;
    btn.classList.toggle('bg-primary-container', active);
    btn.classList.toggle('text-on-primary', active);
    btn.classList.toggle('shadow-xs', active);
    btn.classList.toggle('font-semibold', active);
    btn.classList.toggle('text-on-surface-variant', !active);
    btn.setAttribute('aria-pressed', active);
  });

  // Navegación ‹ periodo ›
  setText('statPeriodLabel', period === 'mes' ? `${capitalize(monthLabel(ui.viewMonth))} ${ui.viewMonth.slice(0, 4)}` : period === 'anio' ? ui.viewMonth.slice(0, 4) : r.label);
  const prevBtn = document.getElementById('statPrev');
  const nextBtn = document.getElementById('statNext');
  [prevBtn, nextBtn].forEach(b => b?.classList.toggle('invisible', period === 'total'));
  if (nextBtn) {
    nextBtn.disabled = !!r.isLatest;
    nextBtn.classList.toggle('opacity-30', !!r.isLatest);
  }
  // ‹ se detiene en el primer registro
  const first = firstDataMonth();
  const atFirst = period === 'mes' ? ui.viewMonth <= first
    : period === 'anio' ? ui.viewMonth.slice(0, 4) <= first.slice(0, 4)
    : period === 'semana' ? r.start.slice(0, 7) < first : true;
  if (prevBtn) {
    prevBtn.disabled = atFirst;
    prevBtn.classList.toggle('opacity-30', atFirst);
  }

  setText('statTotalExpense', state.formatMoney(totalGastos));
  setText('statIncome', state.formatMoney(totalIngresos));
  const net = totalIngresos - totalGastos;
  const netEl = document.getElementById('statNet');
  if (netEl) {
    netEl.textContent = state.formatMoney(net);
    netEl.classList.toggle('text-error-container', net < 0);
    netEl.classList.toggle('text-secondary-fixed', net >= 0);
  }
  setText('statDailyPace', state.formatMoney(r.days > 0 ? totalGastos / r.days : 0));

  // Comparación con el periodo anterior equivalente
  const cmp = document.getElementById('statComparison');
  if (cmp) {
    if (period === 'total' || r.prevStart === undefined) {
      cmp.classList.add('hidden');
    } else {
      const prev = sumValor(state.gastosEntre(r.prevStart, r.prevEnd));
      cmp.classList.remove('hidden');
      if (prev <= 0) {
        cmp.innerHTML = `<span class="font-semibold">Sin gastos en ${escapeHtml(r.prevLabel)} para comparar</span>`;
        cmp.className = 'inline-flex items-center gap-1 py-0.5 px-2 rounded-md text-[12px] bg-surface-container-high text-on-surface';
      } else {
        const diff = totalGastos - prev;
        const pct = Math.round(Math.abs(diff / prev) * 100);
        const less = diff <= 0;
        cmp.className = `inline-flex items-center py-0.5 px-2 rounded-md text-[12px] ${less ? 'bg-secondary-container text-on-secondary-container' : 'bg-amber-100 text-amber-900'}`;
        cmp.title = `${less ? 'Menos' : 'Más'} que ${r.prevLabel}: ${state.formatMoney(Math.abs(diff))}`;
        cmp.innerHTML = `<span class="font-semibold">${less ? '↓' : '↑'} ${pct}% vs. ${escapeHtml(r.prevLabel)}</span>`;
      }
    }
  }

  renderDonut(gastos, totalGastos, macroTotals);
  renderStoreStats(gastos, totalGastos, r);
  renderBudgetVsSpent(period, r);
  renderMonthlyBars();
  renderConceptTrend();
}

// Gasto por tienda en el periodo: total, compras, ticket promedio y cambio vs. el periodo anterior
function storeTotalsOf(gastos) {
  const by = new Map();
  gastos.forEach(g => {
    const nombre = String(g.tienda || '').trim();
    const key = storeKey(nombre);
    if (!key) return;
    const s = by.get(key) || { key, nombre, n: 0, total: 0, last: '' };
    const fecha = isIsoDate(g.fecha) ? g.fecha : '';
    s.n++;
    s.total += itemCOP(g);
    if (fecha >= s.last) { s.last = fecha; s.nombre = nombre; }
    by.set(key, s);
  });
  return by;
}

function renderStoreStats(gastos, totalGastos, r) {
  const box = document.getElementById('statStoreList');
  if (!box) return;
  const rows = [...storeTotalsOf(gastos).values()].sort((a, b) => b.total - a.total);
  // Solo se compara si el periodo anterior también tiene compras con tienda
  const prevAll = r.prevStart !== undefined ? storeTotalsOf(state.gastosEntre(r.prevStart, r.prevEnd)) : null;
  const prev = prevAll && prevAll.size ? prevAll : null;
  const tagged = rows.reduce((sum, s) => sum + s.total, 0);
  const moreBtn = document.getElementById('statStoreMore');
  if (!rows.length) {
    setText('statStoreSummary', '');
    box.innerHTML = `<p class="text-body-sm text-on-surface-variant">Ninguna compra de este periodo tiene tienda. Escríbela al registrar un gasto.</p>`;
    moreBtn?.classList.add('hidden');
    return;
  }
  const pct = totalGastos > 0 ? Math.round(tagged / totalGastos * 100) : 0;
  setText('statStoreSummary', `${state.formatMoney(tagged)} en ${rows.length} ${rows.length === 1 ? 'tienda' : 'tiendas'} · ${pct}% de lo gastado tiene tienda`);
  const LIMIT = 6;
  const shown = ui.statStoresAll ? rows : rows.slice(0, LIMIT);
  ui.statStoreRows = shown;
  const max = rows[0].total || 1;
  box.innerHTML = shown.map((s, i) => {
    const p = prev && prev.get(s.key);
    let delta = '';
    if (prev) {
      if (!p) delta = `<span class="text-[11px] font-semibold text-secondary">nueva</span>`;
      else {
        const d = Math.round((s.total - p.total) / p.total * 100);
        if (d) delta = `<span class="text-[11px] font-semibold ${d > 0 ? 'text-amber-700' : 'text-secondary'}" title="vs. ${escapeHtml(r.prevLabel || '')}: ${state.formatMoney(p.total)}">${d > 0 ? '↑' : '↓'} ${Math.abs(d)}%</span>`;
      }
    }
    return `
      <button type="button" data-action="stats-store" data-i="${i}" class="w-full text-left flex flex-col gap-1 group" title="Ver sus compras en Movimientos">
        <span class="flex items-baseline justify-between gap-2 w-full">
          <span class="flex items-center gap-1.5 min-w-0">
            <span class="material-symbols-outlined text-[16px] text-outline">storefront</span>
            <span class="text-body-md font-semibold text-on-surface truncate group-hover:underline">${escapeHtml(s.nombre)}</span>
          </span>
          <span class="flex items-baseline gap-2 shrink-0">${delta}<span class="text-body-md font-bold text-on-surface whitespace-nowrap">${state.formatMoney(s.total)}</span></span>
        </span>
        <span class="w-full h-2 rounded-full bg-surface-container-high overflow-hidden"><span class="block h-full rounded-full bg-secondary" style="width:${Math.max(2, s.total / max * 100).toFixed(1)}%"></span></span>
        <span class="text-[11px] text-on-surface-variant">${s.n} ${s.n === 1 ? 'compra' : 'compras'}${s.n > 1 ? ` · promedio ${state.formatMoney(s.total / s.n)}` : ''} · ${Math.round(s.total / tagged * 100)}% del total con tienda</span>
      </button>`;
  }).join('');
  if (moreBtn) {
    moreBtn.classList.toggle('hidden', rows.length <= LIMIT);
    moreBtn.textContent = ui.statStoresAll ? 'Ver menos' : `Ver las ${rows.length} tiendas`;
  }
}

// Barras pareadas por concepto con límite: presupuesto (azul) y gasto (verde), una pegada a la otra,
// en columnas verticales con la misma escala. Filtros: macro-categoría, subcategoría y conceptos (varios).
const PAIR_COLORS = { limit: '#4a7fd6', spent: '#006c49' }; // validados para daltonismo sobre blanco
const pairsFilter = { macro: '', sub: '', picked: null, forKey: null, focus: null };
const PAIRS_DEFAULT = 8; // al cambiar de filtro se marcan los 8 de mayor presupuesto

// "CA$1.4k" para el eje
function axisMoney(cop) {
  // Se redondea primero: la conversión deja 999.999… y saldría «CA$1000» en vez de «CA$1k»
  const v = Math.round(toDisplay(cop) * 100) / 100;
  const sym = displayCurrency() === 'CAD' ? 'CA$' : '$';
  if (v >= 999.5) {
    const k = Math.round(v / 100) / 10;
    return sym + (Number.isInteger(k) ? k : k.toFixed(1)) + 'k';
  }
  return sym + Math.round(v);
}

function renderBudgetPairs(rows) {
  const card = document.getElementById('statPairsCard');
  const box = document.getElementById('statPairsChart');
  const filters = document.getElementById('statPairsFilters');
  if (!card || !box) return;
  ui.pairsRows = rows;
  if (rows === null) {
    card.classList.remove('hidden');
    filters?.classList.add('hidden');
    setText('statPairsDetail', '');
    box.innerHTML = `<p class="text-body-sm text-on-surface-variant">Los límites son mensuales: elige <b>Mes</b> o <b>Año</b> para compararlos.</p>`;
    return;
  }
  card.classList.toggle('hidden', !rows.length);
  if (!rows.length) { box.innerHTML = ''; return; }
  filters?.classList.remove('hidden');
  const f = pairsFilter;
  const byLimit = (a, b) => b.limit - a.limit || b.spent - a.spent;

  // Macro-categorías y subcategorías que tienen conceptos con límite
  const macros = [...new Set(rows.map(x => x.macro))];
  if (f.macro && !macros.includes(f.macro)) { f.macro = ''; f.sub = ''; }
  const subs = f.macro ? [...new Set(rows.filter(x => x.macro === f.macro).map(x => x.sub))] : [];
  if (f.sub && !subs.includes(f.sub)) f.sub = '';
  const mSel = document.getElementById('statPairsMacro');
  const sSel = document.getElementById('statPairsSub');
  if (mSel) mSel.innerHTML = `<option value="">Todas</option>` + macros.map(m => `<option value="${escapeHtml(m)}"${m === f.macro ? ' selected' : ''}>${escapeHtml(m)}</option>`).join('');
  if (sSel) {
    sSel.disabled = !f.macro;
    sSel.innerHTML = `<option value="">${f.macro ? 'Todas' : 'Elige una macro-categoría'}</option>` + subs.map(x => `<option value="${escapeHtml(x)}"${x === f.sub ? ' selected' : ''}>${escapeHtml(x)}</option>`).join('');
  }

  // Conceptos del filtro (clave = budgetKey); al cambiar de filtro se marcan los de mayor presupuesto
  const scope = rows.filter(x => (!f.macro || x.macro === f.macro) && (!f.sub || x.sub === f.sub)).sort(byLimit);
  const keyOf = x => budgetKey(x.macro, x.sub, x.concepto);
  const keys = scope.map(keyOf);
  const forKey = f.macro + '|' + f.sub;
  if (f.forKey !== forKey || !f.picked) {
    f.picked = new Set(keys.slice(0, PAIRS_DEFAULT));
    f.forKey = forKey;
    f.focus = null;
  }
  f.picked = new Set([...f.picked].filter(k => keys.includes(k)));
  const chips = document.getElementById('statPairsChips');
  if (chips) {
    const listKey = forKey + '|' + keys.join('|');
    if (chips.dataset.key !== listKey) {
      chips.dataset.key = listKey;
      chips.innerHTML = scope.map(x => `
        <label class="flex items-center gap-2 px-3 py-2 cursor-pointer hover:bg-surface-container-low text-body-sm text-on-surface">
          <input type="checkbox" data-pair="${escapeHtml(keyOf(x))}" class="shrink-0 w-4 h-4">
          <span class="min-w-0 break-words">${escapeHtml(shortConcept(x.concepto))}${f.sub ? '' : ` <span class="text-[11px] text-on-surface-variant">· ${escapeHtml(x.sub)}</span>`}</span>
        </label>`).join('');
    }
    chips.querySelectorAll('input[data-pair]').forEach(i => { i.checked = f.picked.has(i.dataset.pair); });
  }
  const n = f.picked.size;
  const first = scope.find(x => f.picked.has(keyOf(x)));
  setText('statPairsSummary', n === 0 ? 'Elige conceptos' : n === keys.length ? `Todos (${n})` : n === 1 ? shortConcept(first.concepto) : `${n} de ${keys.length} conceptos`);
  setText('statPairsAll', n === keys.length ? 'Ninguno' : 'Todos');

  const list = scope.filter(x => f.picked.has(keyOf(x)));
  ui.pairsList = list;
  if (!list.length) {
    box.innerHTML = `<p class="text-body-sm text-on-surface-variant text-center py-6">Elige al menos un concepto.</p>`;
    setText('statPairsDetail', '');
    return;
  }

  // Escala común con 3 líneas guía redondeadas
  const top = Math.max(...list.map(x => Math.max(x.limit, x.spent)), 1);
  const rawStep = top / 3;
  const mag = Math.pow(10, Math.floor(Math.log10(toDisplay(rawStep) || 1)));
  const stepDisp = [1, 2, 2.5, 5, 10].map(m => m * mag).find(v => v >= toDisplay(rawStep)) || toDisplay(rawStep);
  const step = fromDisplay(stepDisp);
  const max = step * 3;
  const H = 190;
  const LBL = 48; // espacio arriba de las barras para los valores
  // Valor sobre cada barra, en diagonal (45°) desde la punta de la barra ("1,400")
  const num = v => Math.round(toDisplay(v)).toLocaleString('en-US');
  const barWithValue = (v, color, cls = 'text-on-surface-variant') => `
    <span class="relative w-6 rounded-t" style="height:${h(v)}px;background:${color}">
      <span class="absolute z-10 text-[13px] leading-none whitespace-nowrap ${cls}" style="left:11px;bottom:calc(100% + 2px);text-shadow:0 0 2px #fff,0 0 2px #fff,0 0 3px #fff;transform-origin:left bottom;transform:rotate(-45deg)">${num(v)}</span>
    </span>`;
  const h = v => (v > 0 ? Math.max(2, v / max * H) : 0).toFixed(1);
  const grid = [3, 2, 1, 0].map(i => `
    <div class="absolute left-0 right-0 flex items-center gap-1" style="bottom:${(i * step / max * H).toFixed(1)}px">
      <span class="w-12 shrink-0 pr-1 text-right text-[11px] leading-none whitespace-nowrap text-outline -translate-y-1/2">${i ? axisMoney(i * step) : ''}</span>
      <span class="flex-1 border-t ${i ? 'border-slate-100' : 'border-slate-300'}"></span>
    </div>`).join('');
  const cols = list.map((x, i) => {
    const over = x.spent > x.limit;
    const on = f.focus === i;
    return `
      <button type="button" data-action="pair-focus" data-i="${i}" aria-pressed="${on}"
        aria-label="${escapeHtml(shortConcept(x.concepto))}: presupuesto ${moneyShort(x.limit)}, gasto ${moneyShort(x.spent)}"
        class="relative flex flex-col items-center flex-1 min-w-[84px] max-w-[120px] rounded-lg ${on ? 'bg-surface-container-low' : ''}">
        <span class="h-4 flex items-end">${over ? '<span class="material-symbols-outlined text-[14px] text-error leading-none">warning</span>' : ''}</span>
        <span class="flex items-end gap-[2px]" style="height:${H + LBL}px">
          ${barWithValue(x.limit, PAIR_COLORS.limit)}
          ${barWithValue(x.spent, PAIR_COLORS.spent, over ? 'text-error font-bold' : 'text-on-surface font-semibold')}
        </span>
        <span class="mt-1 w-full px-0.5 text-[12px] leading-tight text-center text-on-surface-variant line-clamp-2 [overflow-wrap:normal] [hyphens:auto]" lang="es">${escapeHtml(shortConcept(x.concepto))}</span>
      </button>`;
  }).join('');
  box.innerHTML = `
    <div class="relative">
      <div class="absolute inset-x-0 pointer-events-none" style="top:${16 + LBL}px;height:${H}px">${grid}</div>
      <div id="statPairsScroll" class="relative flex items-start gap-1 pl-[52px] pr-8 overflow-x-auto no-scrollbar pb-1">${cols}</div>
    </div>
    <p id="statPairsMore" class="hidden mt-1 text-[11px] text-on-surface-variant text-right">Desliza para ver más →</p>`;
  // Aviso mientras queden columnas fuera de la vista a la derecha
  const scroller = document.getElementById('statPairsScroll');
  const more = document.getElementById('statPairsMore');
  const updateMore = () => {
    if (!scroller || !more) return;
    const left = scroller.scrollWidth - scroller.clientWidth - scroller.scrollLeft;
    more.classList.toggle('hidden', left < 8);
  };
  scroller?.addEventListener('scroll', updateMore, { passive: true });
  requestAnimationFrame(updateMore);

  // Detalle solo al tocar una columna
  const sel = f.focus !== null ? list[f.focus] : null;
  const det = document.getElementById('statPairsDetail');
  if (det) {
    det.classList.toggle('hidden', !sel);
    if (sel) {
      const diff = sel.spent - sel.limit;
      det.innerHTML = `<span class="font-semibold text-on-surface">${escapeHtml(shortConcept(sel.concepto))}:</span>
        presupuesto <b class="text-on-surface">${moneyShort(sel.limit)}</b> · gasto <b class="${diff > 0 ? 'text-error' : 'text-on-surface'}">${moneyShort(sel.spent)}</b>
        ${sel.limit > 0 ? `(${Math.round(sel.spent / sel.limit * 100)}%)` : ''} · ${diff > 0 ? `<span class="text-error font-semibold">te pasaste ${moneyShort(diff)}</span>` : `quedan ${moneyShort(-diff)}`}`;
    }
  }
}

function initBudgetPairs() {
  document.getElementById('statPairsMacro')?.addEventListener('change', e => { pairsFilter.macro = e.target.value; pairsFilter.sub = ''; renderBudgetPairs(ui.pairsRows); });
  document.getElementById('statPairsSub')?.addEventListener('change', e => { pairsFilter.sub = e.target.value; renderBudgetPairs(ui.pairsRows); });
  document.getElementById('statPairsChips')?.addEventListener('change', e => {
    const box = e.target.closest('input[data-pair]');
    if (!box) return;
    box.checked ? pairsFilter.picked.add(box.dataset.pair) : pairsFilter.picked.delete(box.dataset.pair);
    pairsFilter.focus = null;
    renderBudgetPairs(ui.pairsRows);
  });
  document.getElementById('statPairsAll')?.addEventListener('click', () => {
    const all = [...document.querySelectorAll('#statPairsChips [data-pair]')].map(b => b.dataset.pair);
    pairsFilter.picked = all.every(k => pairsFilter.picked.has(k)) ? new Set() : new Set(all);
    pairsFilter.focus = null;
    renderBudgetPairs(ui.pairsRows);
  });
}

// Presupuesto vs. gasto de los conceptos con límite. Los límites son mensuales: en Año se
// comparan con el límite × los meses del año que van (con los límites de hoy).
function renderBudgetVsSpent(period, r) {
  const box = document.getElementById('statBudgetBars');
  if (!box) return;
  const sumEl = document.getElementById('statBudgetSummary');
  const concepts = state.conceptBudgetsOf();
  const setSummary = html => { if (sumEl) sumEl.innerHTML = html; };
  if (period !== 'mes' && period !== 'anio') {
    setText('statBudgetMonth', '');
    setSummary('Los límites son mensuales: elige <b>Mes</b> o <b>Año</b> para compararlos.');
    box.innerHTML = '';
    renderBudgetPairs(null);
    return;
  }
  let months = 1;
  let gastos;
  if (period === 'mes') {
    gastos = state.gastosEntre(...state.monthBounds(ui.viewMonth));
    setText('statBudgetMonth', `${capitalize(monthLabel(ui.viewMonth))}`);
  } else {
    const year = ui.viewMonth.slice(0, 4);
    const cur = currentMonthKey();
    const lastMonth = year === cur.slice(0, 4) ? Number(cur.slice(5, 7)) : 12;
    const firstMonth = year === firstDataMonth().slice(0, 4) ? Number(firstDataMonth().slice(5, 7)) : 1;
    months = Math.max(1, lastMonth - firstMonth + 1);
    gastos = state.gastosEntre(r.start, r.end);
    setText('statBudgetMonth', `${year} · límite × ${months} ${months === 1 ? 'mes' : 'meses'}`);
  }
  const spentBy = conceptSpentOf(gastos);
  const rows = concepts.map(c => {
    const limit = state.budgetToCOP(c.limite) * months;
    const spent = spentBy[budgetKey(c.macro, c.sub, c.concepto)] || 0;
    return { ...c, limit, spent, level: budgetLevel(spent, limit) };
  });
  renderBudgetPairs(rows);

  // Conceptos con gastos pero sin límite, con un límite sugerido: lo gastado en promedio
  // (en Mes, los 3 meses anteriores con datos; en Año, el promedio mensual del año)
  const limited = new Set(concepts.map(c => budgetKey(c.macro, c.sub, c.concepto)));
  const avgBy = {};
  let avgLabel = 'promedio mensual';
  if (period === 'mes') {
    const prevMonths = [1, 2, 3].map(i => shiftMonth(ui.viewMonth, -i)).filter(k => k >= firstDataMonth());
    avgLabel = `promedio ${prevMonths.length === 1 ? 'del mes anterior' : `de ${prevMonths.length} meses`}`;
    if (prevMonths.length) {
      const sp = conceptSpentOf(state.gastosEntre(state.monthBounds(prevMonths[prevMonths.length - 1])[0], state.monthBounds(prevMonths[0])[1]));
      Object.entries(sp).forEach(([k, v]) => { avgBy[k] = v / prevMonths.length; });
    }
  } else {
    Object.entries(spentBy).forEach(([k, v]) => { avgBy[k] = v / months; });
  }
  const free = Object.entries(spentBy).filter(([k, v]) => v > 0 && !limited.has(k)).map(([k, spent]) => {
    const [macro, sub, concepto] = JSON.parse(k);
    const general = state.conceptBudgetsOf(macro).length === 0 && state.budgetCOP(macro) > 0;
    return { macro, sub, concepto, spent, avg: avgBy[k] || 0, general };
  }).sort((a, b) => b.spent - a.spent);

  const totalLimit = rows.reduce((a, x) => a + x.limit, 0);
  const totalSpent = rows.reduce((a, x) => a + x.spent, 0);
  const freeSpent = free.reduce((a, x) => a + x.spent, 0);
  setSummary(rows.length
    ? `Gastaste <b class="text-on-surface">${moneyShort(totalSpent + freeSpent)}</b>: ${moneyShort(totalSpent)} de ${moneyShort(totalLimit)} en ${rows.length} ${rows.length === 1 ? 'concepto' : 'conceptos'} con límite${freeSpent > 0 ? ` y ${moneyShort(freeSpent)} en conceptos sin límite` : ''}.`
    : `Aún no hay conceptos con límite. Abajo están tus gastos con un límite sugerido: tócalo para ponerlo.`);

  // Acordeones por estado: Excedidos (abierto al inicio), Les falta (van bien o cerca del tope) y Completos
  const row = x => {
    const pct = Math.round((x.spent / x.limit) * 100);
    const tag = x.level === 'full' ? '✓' : x.level === 'over' ? `+${moneyShort(x.spent - x.limit)}` : `${pct}%`;
    return `
      <div class="flex flex-col gap-1" title="${escapeHtml(`${x.macro} · ${x.sub} · ${x.concepto}`)}">
        <div class="flex items-baseline justify-between gap-2 text-[12px]">
          <span class="truncate text-on-surface">${escapeHtml(shortConcept(x.concepto))}</span>
          <span class="shrink-0 whitespace-nowrap text-on-surface-variant"><b class="${BUDGET_TEXT[x.level]}">${moneyShort(x.spent)}</b> de ${moneyShort(x.limit)}</span>
        </div>
        <div class="flex items-center gap-2">
          <div class="flex-1">${budgetBarHtml(x.spent, x.limit, x.level, 'h-2.5')}</div>
          <span class="w-14 shrink-0 text-right text-[11px] ${BUDGET_TEXT[x.level]}">${tag}</span>
        </div>
      </div>`;
  };
  const sum = (list, f) => list.reduce((a, x) => a + f(x), 0);
  const freeRow = x => {
    const suggest = Math.ceil(toDisplay(x.avg));
    const name = x.concepto ? shortConcept(x.concepto) : 'Sin concepto';
    return `
      <div class="flex flex-col gap-0.5 border-t border-slate-100 pt-1.5 first:border-0 first:pt-0" title="${escapeHtml(`${x.macro} · ${x.sub} · ${x.concepto}`)}">
        <div class="flex items-baseline justify-between gap-2 text-[12px]">
          <span class="truncate text-on-surface">${escapeHtml(name)}</span>
          <b class="shrink-0 text-on-surface">${moneyShort(x.spent)}</b>
        </div>
        <div class="flex items-center justify-between gap-2 text-[11px] text-on-surface-variant">
          <span class="min-w-0 truncate">${x.general ? `Cuenta en el límite general de ${escapeHtml(x.macro)}` : x.avg > 0 ? `${avgLabel}: ${moneyShort(x.avg)}` : 'sin gastos antes'}</span>
          ${x.concepto ? `<button type="button" data-action="set-concept-limit" data-macro="${escapeHtml(x.macro)}" data-sub="${escapeHtml(x.sub)}" data-concepto="${escapeHtml(x.concepto)}" data-suggest="${suggest > 0 ? suggest : ''}" class="shrink-0 font-semibold text-secondary hover:underline">Poner límite</button>` : ''}
        </div>
      </div>`;
  };
  const byPct = (a, b) => (b.spent / b.limit) - (a.spent / a.limit);
  const groupsByState = [
    { id: 'over', label: 'Excedidos', dot: BUDGET_BAR.over, list: rows.filter(x => x.level === 'over'),
      note: l => `te pasaste ${moneyShort(sum(l, x => x.spent - x.limit))}`, noteClass: 'text-error' },
    { id: 'left', label: 'Les falta', dot: BUDGET_BAR.ok, list: rows.filter(x => x.level === 'ok' || x.level === 'near'),
      note: l => `quedan ${moneyShort(sum(l, x => x.limit - x.spent))}`, noteClass: 'text-secondary' },
    { id: 'full', label: 'Completos', dot: BUDGET_BAR.full, list: rows.filter(x => x.level === 'full'),
      note: () => 'justo el límite', noteClass: 'text-on-surface-variant' },
    { id: 'free', label: 'Sin límite', dot: 'bg-outline', list: free, render: freeRow, sorted: true,
      note: l => `${moneyShort(sum(l, x => x.spent))} ${period === 'mes' ? 'este mes' : 'en el año'}`, noteClass: 'text-on-surface-variant' }
  ].filter(g => g.list.length > 0);
  // Si no hay excedidos y aún no se ha tocado ningún acordeón, se abre «Les falta»
  // Si no hay conceptos con límite, se abre «Sin límite»
  const isOpen = id => ui.statsBudgetOpen.has(id)
    || (!ui.statsBudgetTouched && id === 'left' && !groupsByState.some(g => g.id === 'over'))
    || (!ui.statsBudgetTouched && id === 'free' && rows.length === 0);
  box.innerHTML = groupsByState.map(g => {
    const open = isOpen(g.id);
    const nearCount = g.id === 'left' ? g.list.filter(x => x.level === 'near').length : 0;
    return `
      <div class="rounded-lg border border-slate-100">
        <button type="button" data-action="stats-budget-group" data-group="${g.id}" aria-expanded="${open}" class="w-full flex items-center justify-between gap-2 px-2.5 py-2 text-left">
          <span class="flex items-center gap-1.5 min-w-0">
            <span class="material-symbols-outlined text-[18px] text-on-surface-variant shrink-0 transition-transform duration-200 ${open ? 'rotate-90' : ''}">chevron_right</span>
            <span class="w-2.5 h-2.5 rounded-full shrink-0 ${g.dot}"></span>
            <span class="text-body-sm font-bold text-on-surface">${g.label}</span>
            <span class="text-[11px] text-outline">· ${g.list.length}${nearCount ? ` (${nearCount} cerca del tope)` : ''}</span>
          </span>
          <span class="text-[11px] shrink-0 ${g.noteClass}">${g.note(g.list)}</span>
        </button>
        <div class="${open ? '' : 'hidden'} flex flex-col gap-2.5 px-2.5 pb-2.5">
          ${(g.sorted ? g.list : g.list.sort(byPct)).map(g.render || row).join('')}
        </div>
      </div>`;
  }).join('') || `<p class="text-body-sm text-on-surface-variant">Sin gastos en este periodo.</p>`;
}

// Poner límite a un concepto desde Estadísticas, con el promedio como sugerencia
function promptConceptLimit(macro, sub, concepto, suggest) {
  const name = shortConcept(concepto);
  let msg = `Límite mensual para ${name} (${sub}), en CAD.`;
  if (suggest) msg += `\nSugerido: ${suggest}, lo que gastas en promedio.`;
  if (state.conceptBudgetsOf(macro).length === 0 && state.budgetCOP(macro) > 0) {
    msg += `\n\nOjo: ${macro} tiene hoy un límite general de ${moneyShort(state.budgetCOP(macro))}. Al poner límites por concepto, el límite de ${macro} pasa a ser la suma de los límites de sus conceptos.`;
  }
  const raw = prompt(msg, suggest || '');
  if (raw === null) return;
  let txt = String(raw).replace(/[^\d.,]/g, '');
  txt = txt.includes('.') ? txt.replace(/,/g, '') : txt.replace(',', '.');
  const num = Number(txt);
  if (!txt || !Number.isFinite(num) || num <= 0) { showToast('Introduce un monto válido para el límite', 'error'); return; }
  state.setConceptBudget(macro, sub, concepto, num);
  renderAll();
  showToast(`Límite de ${name}: ${formatCurrency(num, 'CAD')}`);
}

// ‹ › de Estadísticas: mueve el mes, el año o la semana mostrados (nunca más allá de hoy)
function shiftStatsPeriod(dir) {
  const p = ui.statsPeriod;
  if (dir < 0 && document.getElementById('statPrev')?.disabled) return;
  if (p === 'semana') {
    ui.statsWeek = Math.max(0, (ui.statsWeek || 0) - dir);
    renderStatisticsView();
  } else if (p === 'anio') {
    const cur = currentMonthKey();
    const next = shiftMonth(ui.viewMonth, 12 * dir);
    if (next.slice(0, 4) > cur.slice(0, 4)) return;
    ui.viewMonth = next > cur ? cur : next;
    renderAll();
  } else if (p === 'mes') {
    changeViewMonth(dir);
  }
}

// Donut del periodo en tres niveles: macro-categorías → subcategorías de la que se toque →
// conceptos de la subcategoría que se toque
const SIN_SUB = 'Sin subcategoría';
function renderDonut(gastos, totalGastos, macroTotals) {
  const svg = document.getElementById('donutSvgContainer');
  const legend = document.getElementById('donutLegendContainer');
  const subOf = g => g.subcategoria || SIN_SUB;
  // Si lo abierto ya no tiene gastos en el periodo, se vuelve al nivel de arriba
  let inMacro = ui.statsDonutMacro ? gastos.filter(g => g.macroCategoria === ui.statsDonutMacro) : [];
  if (inMacro.length === 0) ui.statsDonutMacro = '';
  let inSub = ui.statsDonutMacro && ui.statsDonutSub ? inMacro.filter(g => subOf(g) === ui.statsDonutSub) : [];
  if (inSub.length === 0) ui.statsDonutSub = '';
  const level = !ui.statsDonutMacro ? 0 : !ui.statsDonutSub ? 1 : 2;

  const groupBy = (items, keyOf) => {
    const sums = {};
    items.forEach(g => { const k = keyOf(g); sums[k] = (sums[k] || 0) + itemCOP(g); });
    return Object.keys(sums).sort((a, b) => sums[b] - sums[a])
      .map((k, i) => ({ name: k, amt: sums[k], color: CONCEPT_COLORS[i % CONCEPT_COLORS.length] }));
  };
  const parts = level === 0
    ? macroList().filter(m => (macroTotals[m] || 0) > 0).sort((a, b) => macroTotals[b] - macroTotals[a])
      .map(m => ({ name: m, amt: macroTotals[m], color: macroConf(m).color }))
    : level === 1 ? groupBy(inMacro, subOf) : groupBy(inSub, conceptOf);
  const total = level === 0 ? totalGastos : parts.reduce((a, x) => a + x.amt, 0);
  const base = total || 1;
  const drill = level === 2; // en conceptos ya no se abre nada más

  setText('donutTitle', level === 0 ? 'En qué se va el dinero' : level === 1 ? ui.statsDonutMacro : ui.statsDonutSub);
  const back = document.getElementById('donutBack');
  if (back) {
    back.classList.toggle('hidden', level === 0);
    // Desde conceptos se vuelve a las subcategorías de la macro; desde subcategorías, a todas
    back.dataset.macro = level === 2 ? ui.statsDonutMacro : '';
    back.dataset.sub = '';
    back.innerHTML = `<span class="material-symbols-outlined text-[18px]">arrow_back</span>${escapeHtml(level === 2 ? ui.statsDonutMacro : 'Todas')}`;
  }
  const hint = document.getElementById('donutHint');
  if (hint) {
    hint.textContent = level === 0 ? 'Toca una categoría para ver sus subcategorías.' : 'Toca una subcategoría para ver sus conceptos.';
    hint.classList.toggle('hidden', level === 2 || parts.length === 0);
  }
  setText('donutCenterTotal', state.formatMoney(total));

  if (svg) {
    const circumference = 2 * Math.PI * 62;
    let acc = 0;
    svg.innerHTML = `<circle cx="80" cy="80" fill="none" r="62" stroke="#eff4ff" stroke-width="20"></circle>` + parts.map(x => {
      const len = (x.amt / base) * circumference;
      const c = `<circle cx="80" cy="80" fill="none" r="62" stroke="${x.color}" stroke-dasharray="${len.toFixed(1)} ${(circumference - len).toFixed(1)}" stroke-dashoffset="-${acc.toFixed(1)}" stroke-width="20"><title>${escapeHtml(x.name)}: ${state.formatMoney(x.amt)}</title></circle>`;
      acc += len;
      return c;
    }).join('');
  }

  if (legend) {
    legend.innerHTML = parts.length === 0
      ? `<p class="text-body-sm text-on-surface-variant text-center py-2">No hay gastos en este periodo.</p>`
      : parts.map(x => {
        const name = level === 2 ? shortConcept(x.name) : x.name;
        const inner = `
            <div class="flex items-center gap-space-sm min-w-0">
              <div class="w-3.5 h-3.5 rounded-full shrink-0" style="background-color: ${x.color}"></div>
              <span class="font-body-md text-on-surface font-medium ${level === 2 ? 'break-words' : 'truncate'}" title="${escapeHtml(x.name)}">${escapeHtml(name)}</span>
            </div>
            <div class="flex items-center gap-3 shrink-0">
              <span class="text-label-md text-on-surface-variant">${Math.round((x.amt / base) * 100)}%</span>
              <span class="text-data-sm text-on-surface font-semibold">${state.formatMoney(x.amt)}</span>
              ${drill ? '' : '<span class="material-symbols-outlined text-[18px] text-outline -ml-1">chevron_right</span>'}
            </div>`;
        return drill
          ? `<div class="flex items-center justify-between gap-2 p-2 rounded-lg">${inner}</div>`
          : `<button type="button" data-action="stats-donut" data-macro="${escapeHtml(level === 0 ? x.name : ui.statsDonutMacro)}" data-sub="${level === 1 ? escapeHtml(x.name) : ''}" class="w-full text-left flex items-center justify-between gap-2 p-2 rounded-lg hover:bg-surface-container-low transition-colors">${inner}</button>`;
      }).join('');
  }
}

// Primer mes con algún registro (gasto o ingreso); si no hay datos, el mes que se está viendo
function firstDataMonth() {
  const fechas = [...state.data.gastos, ...state.data.ingresos].map(x => (x.fecha || '').slice(0, 7)).filter(k => /^\d{4}-\d{2}$/.test(k));
  return fechas.length ? fechas.reduce((a, b) => (a < b ? a : b)) : ui.viewMonth;
}

// Un mes no está completo si es el mes en curso, o si es el primero con datos y empezó a registrarse
// después del día 3, o no tiene gastos (p. ej. se empezó a usar la app el 30 de octubre). Sirve para no sacar
// conclusiones (ni promedios) de meses a medias.
function monthStatus(k) {
  if (k === currentMonthKey()) return 'current';
  if (k === firstDataMonth()) {
    // Se mira el primer gasto: los ingresos (p. ej. un sueldo del día 1) no dicen si ya se registraba todo
    const first = state.data.gastos.map(x => x.fecha || '').filter(f => f.startsWith(k)).sort()[0];
    if (!first || Number(first.slice(8, 10)) > 3) return 'partial';
  }
  return '';
}
const MONTH_STATUS_LABEL = { current: 'en curso', partial: 'parcial' };
// Promedio mensual solo de los meses completos de la lista
function completeMonthsAvg(keys, totalOf) {
  const full = keys.filter(k => !monthStatus(k));
  return full.length ? { avg: full.reduce((a, k) => a + totalOf(k), 0) / full.length, n: full.length } : null;
}
function avgLabel(a) {
  return a ? `Prom. ${state.formatMoney(a.avg, { compact: true })}/mes · ${a.n} ${a.n === 1 ? 'mes completo' : 'meses completos'}` : 'Aún no hay un mes completo para promediar';
}

// Hasta `n` meses que terminan en el mes visto, sin pasar de atrás del primer registro
function monthsWindow(n) {
  const first = firstDataMonth();
  const all = Array.from({ length: n }, (_, i) => shiftMonth(ui.viewMonth, i - (n - 1)));
  const list = all.filter(k => k >= first);
  return list.length ? list : [ui.viewMonth];
}

// Número corto (ya en la moneda mostrada) para etiquetas de gráficas: 64.8, 648, 1.3k, 2.4M
function shortNum(v) {
  const a = Math.abs(v);
  const f = (x, u) => `${(Math.round(x * 10) / 10).toString().replace(/\.0$/, '')}${u}`;
  return a >= 1e6 ? f(v / 1e6, 'M') : a >= 1e3 ? f(v / 1e3, 'k') : a >= 100 ? String(Math.round(v)) : f(v, '');
}

// Gráfica de líneas con eje Y, valores sobre los puntos y leyenda. series: [{ m: nombre, color, vals[] }]
function lineChartHtml(keys, series, aria) {
  // Los montos internos están en COP: la gráfica (eje y etiquetas) se dibuja en la moneda que se muestra, igual que el resto de la app
  series = series.map(x => ({ ...x, cop: x.vals, vals: x.vals.map(toDisplay) }));
  // Eje Y con marcas "redondas" (1, 2, 5 × 10^n)
  const rawMax = Math.max(1, ...series.flatMap(x => x.vals));
  const mag = Math.pow(10, Math.floor(Math.log10(rawMax / 4)));
  const step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(st => rawMax / st <= 4) || mag * 10;
  const max = Math.ceil(rawMax / step) * step;
  const ticks = Array.from({ length: Math.round(max / step) + 1 }, (_, i) => i * step);

  const n = keys.length;
  const left = 38, right = 14, top = 30, bottom = 40;
  const slot = 46, W = left + right + Math.max(n * slot, 230), H = 210;
  const pw = W - left - right, base = H - bottom, ph = base - top;
  const xs = keys.map((_, i) => left + (i + 0.5) * (pw / n));
  const yOf = v => base - (v / max) * ph;

  // Líneas rectas: con pocos meses, una curva sugeriría montos que no existen entre un mes y otro.
  // El tramo que llega a un mes incompleto (en curso o parcial) va punteado.
  const status = keys.map(monthStatus);
  const segs = vals => vals.slice(0, -1).map((v, i) => {
    const dashed = status[i] || status[i + 1];
    return `<line x1="${xs[i].toFixed(1)}" y1="${yOf(v).toFixed(1)}" x2="${xs[i + 1].toFixed(1)}" y2="${yOf(vals[i + 1]).toFixed(1)}" stroke-width="3" stroke-linecap="round"${dashed ? ' stroke-dasharray="2 6" stroke-opacity="0.75"' : ''}/>`;
  }).join('');

  const grid = ticks.map(t => {
    const y = yOf(t);
    return `<line x1="${left}" y1="${y.toFixed(1)}" x2="${W - right}" y2="${y.toFixed(1)}" stroke="${t === 0 ? '#c4c6d0' : '#e8ecf4'}"/>
      <text x="${left - 6}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-size="11" fill="#6b7280">${escapeHtml(shortNum(t))}</text>`;
  }).join('');
  const xLabels = keys.map((k, i) => {
    const cur = k === ui.viewMonth;
    const yr = i === 0 || k.endsWith('-01') ? ` ${k.slice(2, 4)}` : '';
    const st = status[i] ? `<text x="${xs[i].toFixed(1)}" y="${base + 30}" text-anchor="middle" font-size="11" fill="#6b7280">${MONTH_STATUS_LABEL[status[i]]}</text>` : '';
    return `<text x="${xs[i].toFixed(1)}" y="${base + 17}" text-anchor="middle" font-size="11" ${cur ? 'font-weight="700" fill="#1b6d24"' : 'fill="#6b7280"'}>${escapeHtml(shortMonthLabel(k))}${yr}</text>${st}`;
  }).join('');
  const lines = series.map(x => {
    const dots = x.vals.map((v, i) => `<g><title>${escapeHtml(x.m)} · ${escapeHtml(monthLabel(keys[i], true))}${status[i] ? ` (${MONTH_STATUS_LABEL[status[i]]})` : ''}: ${escapeHtml(state.formatMoney(x.cop[i]))}</title>
      <circle cx="${xs[i].toFixed(1)}" cy="${yOf(v).toFixed(1)}" r="4.5" fill="${status[i] ? '#fff' : x.color}" stroke="${x.color}" stroke-width="2"/></g>`).join('');
    return `<g stroke="${x.color}">${segs(x.vals)}</g>${dots}`;
  }).join('');
  // Valores encima de los puntos; si dos quedan muy juntos en el mismo mes, el de abajo pasa debajo de su punto
  const labelPos = series.map(x => x.vals.map(v => yOf(v) - 9));
  keys.forEach((_, i) => {
    const order = series.map((x, si) => si).filter(si => series[si].vals[i] > 0).sort((a, b) => labelPos[a][i] - labelPos[b][i]);
    for (let t = 1; t < order.length; t++) {
      const prev = order[t - 1], cur = order[t];
      if (labelPos[cur][i] - labelPos[prev][i] < 13) labelPos[cur][i] = Math.min(base - 2, yOf(series[cur].vals[i]) + 17);
    }
  });
  const labels = series.map((x, si) => x.vals.map((v, i) => v > 0
    ? `<text x="${xs[i].toFixed(1)}" y="${labelPos[si][i].toFixed(1)}" text-anchor="middle" font-size="11" font-weight="700" fill="${x.color}" stroke="#fff" stroke-width="3" paint-order="stroke">${escapeHtml(shortNum(v))}</text>` : '').join('')).join('');

  const legend = series.map(x => `
    <span class="flex items-center gap-1.5 text-[12px] text-on-surface-variant">
      <span class="w-5 h-2.5 rounded-sm shrink-0" style="background:${x.color}"></span>${escapeHtml(x.m)}
    </span>`).join('');
  return `<div class="overflow-x-auto"><svg viewBox="0 0 ${W} ${H}" class="w-full h-auto" style="min-width: ${Math.min(W, 300)}px" role="img" aria-label="${escapeHtml(aria)}">
    ${grid}${lines}${labels}${xLabels}</svg></div>
    <div class="flex flex-wrap justify-center gap-x-4 gap-y-1 pt-1">${legend}</div>
    ${status.some(Boolean) ? `<p class="text-[11px] text-outline text-center pt-1">Línea punteada y punto hueco: mes incompleto (${[...new Set(status.filter(Boolean))].map(x => MONTH_STATUS_LABEL[x]).join(' o ')}); no se compara ni entra en el promedio.</p>` : ''}`;
}

// Evolución por concepto: se elige la macro-categoría y qué conceptos dibujar
// Evolución en tres niveles: todas las macro-categorías → subcategorías de una macro → conceptos de una subcategoría
const conceptTrend = { macro: '', sub: '', picked: null, forKey: null, touched: false }; // '' = todas
const CONCEPT_COLORS = ['#00342b', '#e07b00', '#2563eb', '#b91c1c', '#7c3aed', '#0f766e', '#c026d3', '#65a30d', '#0891b2', '#a16207'];
const conceptOf = g => g.concepto || g.subcategoria || 'Sin concepto';

function renderConceptTrend() {
  const card = document.getElementById('statConceptCard');
  if (!card) return;
  const keys = monthsWindow(12);
  const [from] = state.monthBounds(keys[0]);
  const [, to] = state.monthBounds(keys[keys.length - 1]);
  const gastos = state.gastosEntre(from, to);

  // Macro-categorías con gasto en la ventana, de mayor a menor
  const macroSum = {};
  gastos.forEach(g => { macroSum[g.macroCategoria] = (macroSum[g.macroCategoria] || 0) + itemCOP(g); });
  const macros = Object.keys(macroSum).filter(m => macroSum[m] > 0).sort((a, b) => macroSum[b] - macroSum[a]);
  const select = document.getElementById('statConceptMacro');
  const chips = document.getElementById('statConceptChips');
  const chart = document.getElementById('statConceptLine');
  const picker = document.getElementById('statConceptPicker');
  if (macros.length === 0) {
    select.innerHTML = '';
    chips.innerHTML = '';
    chips.dataset.key = '';
    picker?.classList.add('hidden');
    setText('statSpendAvg', '');
    chart.innerHTML = `<p class="text-body-sm text-on-surface-variant text-center py-4">Aún no hay gastos registrados.</p>`;
    return;
  }
  const subSelect = document.getElementById('statConceptSub');
  const subBox = document.getElementById('statSubBox');
  if (conceptTrend.macro && !macros.includes(conceptTrend.macro)) conceptTrend.macro = '';
  select.innerHTML = `<option value=""${conceptTrend.macro ? '' : ' selected'}>Todas las categorías</option>` +
    macros.map(m => `<option value="${escapeHtml(m)}"${m === conceptTrend.macro ? ' selected' : ''}>${escapeHtml(m)}</option>`).join('');
  picker?.classList.toggle('hidden', !conceptTrend.macro);
  subBox?.classList.toggle('hidden', !conceptTrend.macro);

  // Todas: una línea por macro-categoría con su gasto de cada mes
  if (!conceptTrend.macro) {
    const series = macros.map(m => ({
      m, color: macroConf(m).color,
      vals: keys.map(k => sumValor(gastos.filter(g => g.macroCategoria === m && g.fecha && g.fecha.slice(0, 7) === k)))
    }));
    setText('statSpendAvg', avgLabel(completeMonthsAvg(keys, k => sumValor(gastos.filter(g => (g.fecha || '').startsWith(k))))));
    chart.innerHTML = lineChartHtml(keys, series, 'Evolución de gastos por mes y categoría');
    return;
  }

  // Subcategorías de esa macro, de mayor a menor gasto
  const subOf = g => g.subcategoria || SIN_SUB;
  const byKey = (items, keyOf) => {
    const sums = {};
    items.forEach(g => { const k = keyOf(g); sums[k] = (sums[k] || 0) + itemCOP(g); });
    return Object.keys(sums).sort((a, b) => sums[b] - sums[a]);
  };
  const inMacro = gastos.filter(g => g.macroCategoria === conceptTrend.macro);
  const subs = byKey(inMacro, subOf);
  if (conceptTrend.sub && !subs.includes(conceptTrend.sub)) conceptTrend.sub = '';
  if (subSelect) {
    subSelect.innerHTML = `<option value=""${conceptTrend.sub ? '' : ' selected'}>Todas (por subcategoría)</option>` +
      subs.map(x => `<option value="${escapeHtml(x)}"${x === conceptTrend.sub ? ' selected' : ''}>${escapeHtml(x)}</option>`).join('');
  }

  // Líneas: subcategorías de la macro o, con una subcategoría elegida, sus conceptos
  const bySub = !conceptTrend.sub;
  const scope = bySub ? inMacro : inMacro.filter(g => subOf(g) === conceptTrend.sub);
  const keyOf = bySub ? subOf : conceptOf;
  const concepts = byKey(scope, keyOf);
  const noun = bySub ? 'subcategorías' : 'conceptos';
  setText('statPickerLabel', bySub ? 'Subcategorías' : 'Conceptos');
  // Al cambiar de categoría o subcategoría se vuelven a marcar los 3 que más gasto tienen
  const forKey = conceptTrend.macro + '|' + conceptTrend.sub;
  if (conceptTrend.forKey !== forKey || !conceptTrend.picked) {
    conceptTrend.picked = new Set(concepts.slice(0, 3));
    conceptTrend.forKey = forKey;
  }
  conceptTrend.picked = new Set([...conceptTrend.picked].filter(c => concepts.includes(c)));
  // Si los datos cambiaron y ya no queda nada marcado (sin que el usuario lo haya vaciado), se vuelven a marcar los 3 principales
  if (conceptTrend.picked.size === 0 && !conceptTrend.touched) conceptTrend.picked = new Set(concepts.slice(0, 3));
  const colorOf = c => CONCEPT_COLORS[concepts.indexOf(c) % CONCEPT_COLORS.length];

  // Lista desplegable con casillas; solo se reconstruye si cambió la categoría o sus conceptos (así no pierde el scroll ni se cierra)
  const listKey = forKey + '|' + concepts.join('|');
  if (chips.dataset.key !== listKey) {
    chips.dataset.key = listKey;
    chips.innerHTML = concepts.map(c => `
      <label class="flex items-center gap-2 px-3 py-2 cursor-pointer hover:bg-surface-container-low text-body-sm text-on-surface">
        <input type="checkbox" data-concept="${escapeHtml(c)}" class="shrink-0 w-4 h-4">
        <span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:${colorOf(c)}"></span>
        <span class="min-w-0 break-words">${escapeHtml(c)}</span>
      </label>`).join('');
  }
  chips.querySelectorAll('input[data-concept]').forEach(i => { i.checked = conceptTrend.picked.has(i.dataset.concept); });
  const nPicked = conceptTrend.picked.size;
  setText('statConceptSummary', nPicked === 0 ? `Elige ${noun}` : nPicked === concepts.length ? `${bySub ? 'Todas' : 'Todos'} (${nPicked})` : nPicked === 1 ? [...conceptTrend.picked][0] : `${nPicked} de ${concepts.length} ${noun}`);
  const allBtn = document.getElementById('statConceptAll');
  if (allBtn) allBtn.textContent = nPicked === concepts.length ? (bySub ? 'Ninguna' : 'Ninguno') : (bySub ? 'Todas' : 'Todos');

  setText('statSpendAvg', avgLabel(completeMonthsAvg(keys, k => sumValor(scope.filter(g => (g.fecha || '').startsWith(k))))));
  const series = concepts.filter(c => conceptTrend.picked.has(c)).map(c => ({
    m: bySub ? c : shortConcept(c),
    color: colorOf(c),
    vals: keys.map(k => sumValor(scope.filter(g => keyOf(g) === c && g.fecha && g.fecha.slice(0, 7) === k)))
  }));
  chart.innerHTML = series.length
    ? lineChartHtml(keys, series, `Evolución de ${bySub ? conceptTrend.macro + ' por subcategoría' : conceptTrend.sub + ' por concepto'}`)
    : `<p class="text-body-sm text-on-surface-variant text-center py-4">Elige al menos una opción.</p>`;
}

function initConceptTrend() {
  document.getElementById('statConceptMacro')?.addEventListener('change', e => {
    conceptTrend.macro = e.target.value;
    conceptTrend.sub = '';
    conceptTrend.touched = false;
    renderConceptTrend();
  });
  document.getElementById('statConceptSub')?.addEventListener('change', e => {
    conceptTrend.sub = e.target.value;
    conceptTrend.touched = false;
    renderConceptTrend();
  });
  document.getElementById('statConceptChips')?.addEventListener('change', e => {
    const box = e.target.closest('input[data-concept]');
    if (!box) return;
    conceptTrend.touched = true;
    box.checked ? conceptTrend.picked.add(box.dataset.concept) : conceptTrend.picked.delete(box.dataset.concept);
    renderConceptTrend();
  });
  document.getElementById('statConceptAll')?.addEventListener('click', () => {
    const all = [...document.querySelectorAll('#statConceptChips [data-concept]')].map(b => b.dataset.concept);
    conceptTrend.touched = true;
    conceptTrend.picked = all.every(c => conceptTrend.picked.has(c)) ? new Set() : new Set(all);
    renderConceptTrend();
  });
}

// Ingresos vs gastos de hasta 6 meses que terminan en el mes seleccionado (desde el primer registro),
// con lo que quedó (o faltó) cada mes
function renderMonthlyBars() {
  const container = document.getElementById('statMonthlyBars');
  if (!container) return;
  const months = monthsWindow(6);
  setText('statBarsTitle', months.length >= 6 ? 'Últimos 6 meses' : `Desde ${monthLabel(months[0]).toLowerCase()}`);
  const data = months.map(k => ({ k, inc: state.getIngresosMes(k), exp: state.getGastosMes(k), st: monthStatus(k) }));
  const max = Math.max(1, ...data.map(d => Math.max(d.inc, d.exp)));

  const val = cop => shortNum(toDisplay(cop));
  container.innerHTML = data.map(d => {
    const net = d.inc - d.exp;
    const netTxt = (d.inc > 0 || d.exp > 0) ? `${net < 0 ? '−' : '+'}${val(Math.abs(net))}` : '';
    return `
    <div class="flex-1 flex flex-col items-center gap-0.5 min-w-0" title="${escapeHtml(monthLabel(d.k, true))}${d.st ? ` (${MONTH_STATUS_LABEL[d.st]})` : ''}: ingresos ${state.formatMoney(d.inc)}, gastos ${state.formatMoney(d.exp)}, ${net < 0 ? 'faltaron' : 'quedaron'} ${state.formatMoney(Math.abs(net))}">
      <div class="w-full h-32 flex items-end justify-center gap-1">
        <div class="flex flex-col items-center justify-end h-full min-w-0" style="width: 46%">
          <span class="text-[11px] font-semibold text-secondary whitespace-nowrap">${d.inc > 0 ? escapeHtml(val(d.inc)) : ''}</span>
          <div class="w-full max-w-[14px] rounded-t bg-secondary-fixed-dim transition-all duration-500" style="height: ${(d.inc / max) * 80}%"></div>
        </div>
        <div class="flex flex-col items-center justify-end h-full min-w-0" style="width: 46%">
          <span class="text-[11px] font-semibold text-slate-600 whitespace-nowrap">${d.exp > 0 ? escapeHtml(val(d.exp)) : ''}</span>
          <div class="w-full max-w-[14px] rounded-t bg-slate-500 transition-all duration-500" style="height: ${(d.exp / max) * 80}%"></div>
        </div>
      </div>
      <span class="text-[11px] ${d.k === ui.viewMonth ? 'text-secondary font-bold' : 'text-on-surface-variant'}">${escapeHtml(shortMonthLabel(d.k))}</span>
      <span class="text-[11px] font-bold ${net < 0 ? 'text-error' : 'text-secondary'}">${escapeHtml(netTxt)}</span>
      <span class="text-[11px] text-outline leading-none h-2.5">${d.st ? MONTH_STATUS_LABEL[d.st] : ''}</span>
    </div>`;
  }).join('');
}


// --------------------------------------------------------
// Notificaciones (calculadas sobre el mes en curso)
// --------------------------------------------------------
function computeAlerts() {
  const key = currentMonthKey();
  const { spent: macroTotals } = state.budgetSpent(state.gastosEntre(...state.monthBounds(key)));
  const alerts = [];

  macroList().forEach(macro => {
    const limit = state.budgetCOP(macro);
    if (limit <= 0) return;
    const spent = macroTotals[macro] || 0;
    const pct = (spent / limit) * 100;
    const level = budgetLevel(spent, limit);
    if (level === 'over') {
      alerts.push({ level: 'error', icon: 'error', title: `${macro}: presupuesto excedido`, text: `Llevas ${state.formatMoney(spent)} de ${state.formatMoney(limit)}: te pasaste por ${state.formatMoney(spent - limit)}.` });
    } else if (level === 'full') {
      alerts.push({ level: 'info', icon: 'check_circle', title: `${macro}: llegaste justo al límite`, text: `Gastaste ${state.formatMoney(spent)} de ${state.formatMoney(limit)}. Cualquier gasto más lo excede.` });
    } else if (level === 'near') {
      alerts.push({ level: 'warning', icon: 'warning', title: `${macro}: casi al tope`, text: `Has consumido el ${Math.round(pct)}% (${state.formatMoney(spent)} de ${state.formatMoney(limit)}).` });
    }
  });

  // Solo lo que pide acción sobre tu dinero o tus registros; lo técnico va en Ajustes (technicalNotices)
  const rejected = state.getPending().filter(p => p.item.syncError);
  if (rejected.length > 0 && state.data.googleScriptUrl) {
    const first = rejected[0].item;
    alerts.push({ level: 'error', icon: 'sync_problem', title: `Google Sheets rechazó ${rejected.length} registro(s)`, text: `${shortConcept(first.concepto)} (${formatDisplayDate(first.fecha)}): ${first.syncError} Edítalo para corregirlo.` });
  }
  const ingresos = state.getIngresosMes(key);
  const gastos = state.getGastosMes(key);
  if (ingresos > 0 && gastos > ingresos) {
    alerts.push({ level: 'warning', icon: 'account_balance_wallet', title: 'Gastas más de lo que ingresa', text: `Este mes los gastos superan a los ingresos por ${state.formatMoney(gastos - ingresos)}.` });
  }
  return alerts;
}

// Avisos de sincronización y del Apps Script: se muestran en Ajustes, no en la campana
function technicalNotices() {
  const notices = [];
  if (state.authError && state.data.googleScriptUrl) {
    notices.push({ level: 'error', icon: 'key_off', title: 'Google Sheets no aceptó la clave', text: `${state.authError} Mientras tanto, lo que registres se guarda en el teléfono y se envía después.` });
  } else if (state.isFullSync() && !state.data.sheetsToken) {
    notices.push({ level: 'warning', icon: 'lock_open', title: 'Tu hoja no tiene clave', text: 'Quien conozca la URL del script puede leer y cambiar tus datos. Publica la v11 de apps-script/Code.gs con una clave en CONFIG.TOKEN y escribe la misma abajo, en Clave del script.' });
  }
  const pending = state.pendingCount();
  const rejected = state.getPending().filter(p => p.item.syncError);
  if (pending - rejected.length > 0 && state.data.googleScriptUrl) {
    notices.push({ level: 'info', icon: 'cloud_off', title: 'Cambios sin sincronizar', text: `${pending - rejected.length} cambio(s) se enviarán a Google Sheets al recuperar la conexión.` });
  }
  if (state.isFullSync() && (state.data.sheetsVersion === 8 || state.data.sheetsVersion === 9)) {
    notices.push({ level: 'info', icon: 'system_update', title: 'Actualiza tu Apps Script (v10)', text: state.data.sheetsVersion === 8
      ? 'Publica la nueva versión de apps-script/Code.gs para guardar en la hoja los límites por concepto y editar las categorías desde la app.'
      : 'Publica la nueva versión de apps-script/Code.gs para renombrar y eliminar categorías y conceptos desde la app.' });
  }
  if (state.isFullSync() && state.data.sheetsVersion > 0 && state.data.sheetsVersion < 8) {
    notices.push({ level: 'info', icon: 'system_update', title: 'Actualiza tu Apps Script (v10)', text: state.data.sheetsVersion < 6
      ? 'La nueva versión de apps-script/Code.gs funciona con Tablas de Google Sheets, lee tus categorías de BDGastos/BDIngresos, comparte presupuestos y recurrentes, y guarda tus cuentas, saldos y transferencias en la hoja.'
      : state.data.sheetsVersion < 7
        ? 'Con la nueva versión de apps-script/Code.gs, tus presupuestos, recurrentes, cuentas y transferencias se guardan en la hoja y son los mismos en todos tus dispositivos.'
        : 'Con la nueva versión de apps-script/Code.gs, la cuenta de cada movimiento, los saldos iniciales y las transferencias se guardan en la hoja. Hoy las transferencias y los saldos solo están en este dispositivo.' });
  }
  if (state.data.googleScriptUrl && state.data.sheetsProtocol === 1) {
    notices.push({ level: 'info', icon: 'system_update', title: 'Actualiza tu Apps Script', text: 'Con el script antiguo, editar o borrar no llega a Google Sheets. Reemplázalo por apps-script/Code.gs para sincronizar en ambos sentidos.' });
  }

  return notices;
}

function renderSettingsNotices() {
  const notices = technicalNotices();
  document.getElementById('settingsDot')?.classList.toggle('hidden', notices.length === 0);
  const box = document.getElementById('settingsNotices');
  if (!box) return;
  box.classList.toggle('hidden', notices.length === 0);
  box.innerHTML = notices.map(n => `
    <div class="p-2.5 rounded-xl bg-surface-container flex items-start gap-2">
      <span class="material-symbols-outlined ${n.level === 'info' ? 'text-secondary' : 'text-error'} text-[18px] mt-0.5">${n.icon}</span>
      <div>
        <p class="text-body-sm font-semibold text-on-surface">${escapeHtml(n.title)}</p>
        <p class="text-[12px] text-on-surface-variant">${escapeHtml(n.text)}</p>
      </div>
    </div>`).join('');
}

function renderNotifications() {
  const alerts = computeAlerts();
  const dot = document.getElementById('notifDot');
  if (dot) dot.classList.toggle('hidden', alerts.length === 0);

  const list = document.getElementById('notificationsList');
  if (!list) return;
  const styles = {
    error: 'bg-error-container/60 text-error',
    warning: 'bg-error-container/30 text-error',
    info: 'bg-surface-container text-secondary'
  };
  list.innerHTML = alerts.length === 0
    ? `
      <div class="p-3 bg-secondary-container/40 rounded-xl flex items-start gap-3">
        <span class="material-symbols-outlined text-secondary text-[20px] mt-0.5">task_alt</span>
        <div>
          <p class="text-body-sm font-semibold text-on-surface">Todo en orden</p>
          <p class="text-body-sm text-on-surface-variant">Ninguna categoría está cerca de su límite este mes.</p>
        </div>
      </div>`
    : alerts.map(a => `
      <div class="p-3 rounded-xl flex items-start gap-3 ${styles[a.level].split(' ')[0]}">
        <span class="material-symbols-outlined ${styles[a.level].split(' ')[1]} text-[20px] mt-0.5">${a.icon}</span>
        <div>
          <p class="text-body-sm font-semibold text-on-surface">${escapeHtml(a.title)}</p>
          <p class="text-body-sm text-on-surface-variant">${escapeHtml(a.text)}</p>
        </div>
      </div>`).join('');
}

// --------------------------------------------------------
// Movimientos recurrentes (arriendo, nómina, suscripciones...)
// Cada plantilla genera como máximo un movimiento por mes, con id fijo
// rec_<plantilla>_<YYYY-MM>: así nunca se duplica, ni entre dispositivos ni en Sheets.
// --------------------------------------------------------
function addRecurring(type, item, modo) {
  const tpl = {
    id: 'rc' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    type,
    modo: modo === 'auto' ? 'auto' : 'proponer',
    activo: true,
    dia: Number(String(item.fecha).slice(8)) || 1,
    ultimo: String(item.fecha).slice(0, 7), // último mes ya registrado u omitido
    datos: {
      macroCategoria: item.macroCategoria,
      subcategoria: item.subcategoria,
      tipoIngreso: item.tipoIngreso,
      concepto: item.concepto,
      nota: item.nota,
      moneda: item.moneda === 'CAD' ? 'CAD' : 'COP',
      medioPago: item.medioPago,
      cuenta: item.cuenta,
      tienda: item.tienda,
      montoOriginal: item.montoOriginal,
      valor: item.valor
    },
    creado: Date.now()
  };
  state.data.recurrentes.push(tpl);
  state.markRecurringDirty(tpl);
  return tpl;
}

function recurringDueDate(tpl, monthKey) {
  return `${monthKey}-${String(Math.min(tpl.dia, daysInMonth(monthKey))).padStart(2, '0')}`;
}

function recurringMovementId(tpl, monthKey) {
  return `rec_${tpl.id}_${monthKey}`;
}

// Meses posteriores al último registrado cuya fecha ya llegó (máximo 12 hacia atrás)
function recurringDuePeriods(tpl) {
  const today = localISODate();
  const out = [];
  let k = shiftMonth(tpl.ultimo, 1);
  const oldest = shiftMonth(today.slice(0, 7), -11);
  if (k < oldest) k = oldest;
  while (k <= today.slice(0, 7)) {
    if (recurringDueDate(tpl, k) <= today) out.push(k);
    k = shiftMonth(k, 1);
  }
  return out;
}

function recurringFields(tpl, monthKey) {
  const d = tpl.datos;
  const rate = Math.round(cadRate() * 100) / 100;
  const money = d.moneda === 'CAD'
    ? { valor: Math.round(Number(d.montoOriginal) * rate), moneda: 'CAD', montoOriginal: Number(d.montoOriginal), tasa: rate }
    : { valor: Math.round(Number(d.valor)), moneda: 'COP' };
  const base = { ...money, fecha: recurringDueDate(tpl, monthKey), concepto: d.concepto, nota: d.nota || '', recurrenteId: tpl.id, ...(d.cuenta ? { cuenta: d.cuenta } : {}) };
  return tpl.type === 'gasto'
    ? { ...base, macroCategoria: d.macroCategoria, subcategoria: d.subcategoria, medioPago: d.medioPago }
    : { ...base, tipoIngreso: d.tipoIngreso };
}

function markRecurringDone(tpl, monthKey) {
  if (monthKey > tpl.ultimo) {
    tpl.ultimo = monthKey;
    state.markRecurringDirty(tpl);
  } else {
    state.save();
  }
}

// Crea el movimiento de un mes si aún no existe
function createRecurring(tpl, monthKey) {
  const id = recurringMovementId(tpl, monthKey);
  if (!state.find(tpl.type, id)) {
    state.addMovement(tpl.type, { ...recurringFields(tpl, monthKey), id }).then(renderAll);
  }
  markRecurringDone(tpl, monthKey);
}

// Registra solos los recurrentes automáticos que ya vencieron; devuelve cuántos creó
function processRecurring() {
  let created = 0;
  state.data.recurrentes.filter(t => t.activo && t.modo === 'auto').forEach(tpl => {
    recurringDuePeriods(tpl).forEach(k => {
      if (!state.find(tpl.type, recurringMovementId(tpl, k))) created++;
      createRecurring(tpl, k);
    });
  });
  if (created > 0) {
    renderAll();
    showToast(`Se registraron ${created} movimiento(s) recurrente(s)`);
  }
  return created;
}

// Recurrentes "proponer" pendientes: el mes más antiguo de cada uno
function recurringProposals() {
  return state.data.recurrentes
    .filter(t => t.activo && t.modo === 'proponer')
    .map(tpl => {
      const periods = recurringDuePeriods(tpl).filter(k => !state.find(tpl.type, recurringMovementId(tpl, k)));
      return periods.length ? { tpl, monthKey: periods[0], count: periods.length } : null;
    })
    .filter(Boolean);
}

function recurringAmountText(tpl) {
  const d = tpl.datos;
  return d.moneda === 'CAD' ? formatCurrency(d.montoOriginal, 'CAD') : formatCurrency(d.valor, 'COP');
}

function recurringIcon(tpl) {
  return tpl.type === 'gasto' ? macroConf(tpl.datos.macroCategoria).icon : (ingresoCatalog()[tpl.datos.tipoIngreso]?.icon || 'event_repeat');
}

function renderRecurringCard() {
  const card = document.getElementById('recurringCard');
  const list = document.getElementById('recurringProposals');
  if (!card || !list) return;
  const proposals = recurringProposals();
  card.classList.toggle('hidden', proposals.length === 0);
  setText('recurringCount', String(proposals.reduce((a, p) => a + p.count, 0)));

  list.innerHTML = proposals.map(({ tpl, monthKey, count }) => `
    <div class="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-surface-container-lowest">
      <div class="flex items-center gap-2.5 min-w-0">
        <div class="w-9 h-9 rounded-full ${tpl.type === 'gasto' ? 'bg-secondary-container/40 text-secondary' : 'bg-secondary text-on-secondary'} flex items-center justify-center shrink-0">
          <span class="material-symbols-outlined text-[18px]">${recurringIcon(tpl)}</span>
        </div>
        <div class="min-w-0">
          <p class="text-body-sm font-semibold text-on-surface truncate">${escapeHtml(shortConcept(tpl.datos.concepto))}</p>
          <p class="text-[11px] text-on-surface-variant truncate">${tpl.type === 'gasto' ? '-' : '+'}${recurringAmountText(tpl)} · ${escapeHtml(formatDisplayDate(recurringDueDate(tpl, monthKey)))}${count > 1 ? ` · ${count} meses pendientes` : ''}</p>
        </div>
      </div>
      <div class="flex items-center gap-1 shrink-0">
        <button type="button" data-action="rec-skip" data-tpl="${tpl.id}" data-month="${monthKey}" class="px-2 py-1 rounded-lg text-[11px] font-semibold text-on-surface-variant hover:bg-surface-container" title="Omitir este mes">Omitir</button>
        <button type="button" data-action="rec-edit" data-tpl="${tpl.id}" data-month="${monthKey}" class="p-1 rounded-lg text-on-surface-variant hover:bg-surface-container" aria-label="Revisar antes de registrar"><span class="material-symbols-outlined text-[18px]">edit</span></button>
        <button type="button" data-action="rec-register" data-tpl="${tpl.id}" data-month="${monthKey}" class="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-primary text-on-primary hover:bg-tertiary">Registrar</button>
      </div>
    </div>
  `).join('');
}

function renderRecurringModal() {
  const list = document.getElementById('recurringList');
  if (!list) return;
  const items = [...state.data.recurrentes].sort((a, b) => a.dia - b.dia);
  list.innerHTML = items.length === 0
    ? `<div class="p-4 text-center text-body-sm text-on-surface-variant bg-surface-container-low rounded-xl">
         Aún no tienes recurrentes. Al registrar un gasto o ingreso marca <b>“Repetir cada mes”</b>.
       </div>`
    : items.map(tpl => {
      const cur = tpl.datos.moneda === 'CAD' ? 'CAD' : 'COP';
      const amount = cur === 'CAD' ? tpl.datos.montoOriginal : tpl.datos.valor;
      return `
        <div class="p-3 rounded-xl bg-surface-container-low space-y-2 ${tpl.activo ? '' : 'opacity-60'}">
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-2 min-w-0">
              <span class="material-symbols-outlined text-[20px] text-secondary">${recurringIcon(tpl)}</span>
              <div class="min-w-0">
                <p class="text-body-sm font-semibold text-on-surface truncate">${escapeHtml(shortConcept(tpl.datos.concepto))}</p>
                <p class="text-[11px] text-on-surface-variant">${tpl.type === 'gasto' ? 'Gasto' : 'Ingreso'} · día ${tpl.dia} de cada mes${tpl.activo ? '' : ' · en pausa'}</p>
              </div>
            </div>
            <button type="button" data-action="rec-delete" data-tpl="${tpl.id}" class="p-1 rounded-full text-on-surface-variant hover:text-error" aria-label="Eliminar recurrente"><span class="material-symbols-outlined text-[18px]">delete</span></button>
          </div>
          <div class="flex items-center justify-between gap-2 flex-wrap">
            <label class="flex items-center gap-1 text-[12px] text-on-surface-variant">
              Monto
              <span class="relative">
                <span class="absolute left-2 top-1/2 -translate-y-1/2 text-outline text-[11px]">${cur === 'CAD' ? 'CA$' : '$'}</span>
                <input type="number" inputmode="decimal" min="0" step="any" data-rec-amount="${tpl.id}" value="${amount}" class="w-28 h-8 pl-8 pr-2 rounded-lg bg-surface-container-lowest border border-slate-200 text-right text-on-surface font-semibold outline-none focus:ring-2 focus:ring-secondary" aria-label="Monto del recurrente"/>
              </span>
            </label>
            <div class="flex items-center gap-1">
              <button type="button" data-action="rec-toggle-mode" data-tpl="${tpl.id}" class="px-2 py-1 rounded-lg text-[11px] font-semibold bg-surface-container-lowest hover:bg-surface-container" title="Cambiar modo">
                ${tpl.modo === 'auto' ? '⚡ Automático' : '🔔 Proponer'}
              </button>
              <button type="button" data-action="rec-toggle-active" data-tpl="${tpl.id}" class="px-2 py-1 rounded-lg text-[11px] font-semibold bg-surface-container-lowest hover:bg-surface-container">
                ${tpl.activo ? 'Pausar' : 'Reanudar'}
              </button>
            </div>
          </div>
        </div>
      `;
    }).join('');
}

function handleRecurringAction(action, tplId, monthKey) {
  const tpl = state.data.recurrentes.find(t => t.id === tplId);
  if (!tpl) return;
  switch (action) {
    case 'rec-register':
      createRecurring(tpl, monthKey);
      showToast(`${shortConcept(tpl.datos.concepto)}: ${recurringAmountText(tpl)} registrado`);
      break;
    case 'rec-edit':
      startFromTemplate(tplId, monthKey);
      return;
    case 'rec-skip':
      markRecurringDone(tpl, monthKey);
      showToast(`${shortConcept(tpl.datos.concepto)} omitido en ${monthLabel(monthKey).toLowerCase()}`, 'info');
      break;
    case 'rec-toggle-mode':
      tpl.modo = tpl.modo === 'auto' ? 'proponer' : 'auto';
      state.markRecurringDirty(tpl);
      if (tpl.modo === 'auto') processRecurring();
      break;
    case 'rec-toggle-active':
      tpl.activo = !tpl.activo;
      // Al reanudar no se recuperan los meses en pausa
      if (tpl.activo) {
        const prev = shiftMonth(currentMonthKey(), -1);
        if (tpl.ultimo < prev) tpl.ultimo = prev;
      }
      state.markRecurringDirty(tpl);
      if (tpl.activo) processRecurring();
      break;
    case 'rec-delete':
      if (!confirm(`¿Eliminar el recurrente "${tpl.datos.concepto}"?\nLos movimientos ya registrados no se borran.`)) return;
      state.deleteRecurring(tplId);
      break;
  }
  renderAll();
}

function updateRecurringAmount(tplId, value) {
  const tpl = state.data.recurrentes.find(t => t.id === tplId);
  const num = Number(value);
  if (!tpl) return;
  if (!Number.isFinite(num) || num <= 0) {
    showToast('Introduce un monto válido', 'error');
    renderRecurringModal();
    return;
  }
  if (tpl.datos.moneda === 'CAD') tpl.datos.montoOriginal = Math.round(num * 100) / 100;
  else tpl.datos.valor = Math.round(num);
  state.markRecurringDirty(tpl);
  renderAll();
  showToast('Monto del recurrente actualizado (aplica desde el próximo mes)');
}

// ========================================================
// FORMULARIO DE REGISTRO
// (Gasto: Macro -> Sub -> Concepto | Ingreso: Tipo -> Concepto)
// ========================================================
function initForm() {
  document.getElementById('regConceptoSelect')?.addEventListener('change', e => { form.concepto = e.target.value; renderFormBudget(); renderFormQuick(); });
  document.getElementById('regConceptoIngresoSelect')?.addEventListener('change', e => { form.conceptoIngreso = e.target.value; renderFormQuick(); });
  const tiendaInput = document.getElementById('regTienda');
  tiendaInput?.addEventListener('input', () => { form.storeHint = ''; renderFormStores(); });
  // Al salir del campo se usa la forma ya conocida ("costco" → "Costco")
  tiendaInput?.addEventListener('change', () => {
    const canon = canonicalStore(tiendaInput.value);
    if (canon !== tiendaInput.value) { tiendaInput.value = canon; renderFormStores(); }
  });
  // Tocar una sugerencia no quita el foco del campo (si no, se redibuja antes del clic)
  document.getElementById('regTiendaList')?.addEventListener('mousedown', e => { if (e.target.closest('[data-action="store-pick"]')) e.preventDefault(); });
  document.getElementById('storeEditSave')?.addEventListener('click', saveStoreEdit);
  document.getElementById('storeEditInput')?.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); saveStoreEdit(); } });
  document.getElementById('saveExpenseBtn')?.addEventListener('click', saveForm);
  document.getElementById('expenseAmountInput')?.addEventListener('keydown', e => { if (e.key === 'Enter') saveForm(); });
  document.getElementById('expenseAmountInput')?.addEventListener('input', renderFormCurrency);
  document.getElementById('regDateInput')?.addEventListener('change', () => { renderFormRecurrence(); renderFormBudget(); });
  document.getElementById('regRecurrente')?.addEventListener('change', renderFormRecurrence);
  resetForm();
}

function resetForm() {
  form.editing = null;
  form.returnTo = null;
  form.fromTemplate = null;
  form.keep = null; // categoría del registro que se edita (aunque ya no esté en el catálogo)
  form.moneda = state.data.registroMoneda;
  form.medio = state.data.registroMedio;
  form.cuenta = state.account(state.data.registroCuenta) ? state.account(state.data.registroCuenta).nombre : '';
  const amt = document.getElementById('expenseAmountInput');
  const nota = document.getElementById('expenseNote');
  const date = document.getElementById('regDateInput');
  const rec = document.getElementById('regRecurrente');
  const modo = document.getElementById('regRecurrenteModo');
  if (amt) amt.value = '';
  if (nota) nota.value = '';
  const tienda = document.getElementById('regTienda');
  if (tienda) tienda.value = '';
  form.storeHint = '';
  if (date) date.value = localISODate();
  if (rec) rec.checked = false;
  if (modo) modo.value = 'proponer';
  document.getElementById('editBanner')?.classList.add('hidden');
  renderFormSelectors();
}

function setFormCurrency(currency) {
  form.moneda = currency === 'COP' ? 'COP' : 'CAD';
  // Se recuerda para el próximo registro
  state.data.registroMoneda = form.moneda;
  state.save();
  renderFormCurrency();
}

// Selector de moneda del monto y equivalencia en la otra moneda
function setFormMedio(medio) {
  if (!MEDIOS_PAGO[medio]) return;
  form.medio = medio;
  // Se recuerda para el próximo gasto
  state.data.registroMedio = medio;
  state.save();
  renderFormMedio();
}

// Botón de una cuenta: sigla y color del banco + Débito/Crédito (o el nombre corto si se repite
// en el grupo). Se usa al registrar y en el filtro de Movimientos.
function accountButtonHtml(a, list, sel, attrs) {
  const bank = bankOf(a.nombre);
  const credit = (a.tipo || accountTypeFromName(a.nombre)) === 'credito';
  const clash = list.filter(b => bankOf(b.nombre) === bank && ((b.tipo || accountTypeFromName(b.nombre)) === 'credito') === credit).length > 1;
  const label = bank && !clash ? (credit ? 'Crédito' : 'Débito') : accountShortName(a.nombre);
  const tag = bank ? `<span class="inline-flex items-center px-1 rounded text-[11px] font-bold leading-[16px] shrink-0" style="background:${bank.bg};color:${bank.fg}">${escapeHtml(bank.sigla)}</span>` : '';
  return `<button type="button" ${attrs} aria-pressed="${sel}" title="${escapeHtml(a.nombre)}" class="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-label-md transition-all ${sel ? 'bg-secondary/15 ring-2 ring-secondary font-bold text-primary' : 'bg-surface-container text-on-surface'}">${tag}${credit ? '<span class="material-symbols-outlined text-[14px] text-outline">credit_card</span>' : ''}<span class="truncate">${escapeHtml(label)}</span></button>`;
}

// Cuentas agrupadas por titular: [[titular, [cuentas]], …]
function accountsByOwner(accounts) {
  const groups = {};
  accounts.forEach(a => { (groups[a.titular || 'Compartidas'] = groups[a.titular || 'Compartidas'] || []).push(a); });
  return Object.entries(groups);
}

// Texto corto de una cuenta para etiquetas: «WS Santiago», «CT crédito Santiago»
function accountChipText(nombre) {
  const acc = state.account(nombre);
  const bank = bankOf(nombre);
  const credit = (acc?.tipo || accountTypeFromName(nombre)) === 'credito';
  const owner = acc?.titular || (String(nombre).match(/\s-\s(.+)$/) || [])[1] || '';
  return [bank ? bank.sigla + (credit ? ' crédito' : '') : accountShortName(nombre), owner].filter(Boolean).join(' ');
}

// Filtro de cuentas de Movimientos (varias a la vez)
function renderMovAccounts() {
  const box = document.getElementById('movAccList');
  if (!box) return;
  const chosen = new Set(ui.mov.accs.map(a => normalizeText(a).trim()));
  const accounts = state.accounts();
  // Una cuenta elegida que ya no está activa sigue a la vista para poder quitarla
  ui.mov.accs.forEach(n => { const a = n && state.account(n); if (a && !accounts.includes(a)) accounts.push(a); });
  const entries = accountsByOwner(accounts);
  const sinCuenta = state.movementsOutsideAccounts().sinCuenta;
  box.innerHTML = entries.map(([owner, list]) => `
    <div class="space-y-1">
      ${entries.length > 1 ? `<p class="text-[11px] font-semibold text-on-surface-variant">${escapeHtml(owner)}</p>` : ''}
      <div class="flex flex-wrap gap-1.5">${list.map(a => accountButtonHtml(a, list, chosen.has(normalizeText(a.nombre).trim()), `data-action="mov-acc" data-acc="${escapeHtml(a.nombre)}"`)).join('')}</div>
    </div>`).join('')
    + (sinCuenta || chosen.has('') ? `<div class="flex flex-wrap gap-1.5"><button type="button" data-action="mov-acc" data-acc="" aria-pressed="${chosen.has('')}" class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-label-md transition-all ${chosen.has('') ? 'bg-secondary/15 ring-2 ring-secondary font-bold text-primary' : 'bg-surface-container text-on-surface'}"><span class="material-symbols-outlined text-[15px] text-outline">help</span>Sin cuenta (${sinCuenta})</button></div>` : '');
}

// Cuenta (gastos e ingresos): botones con el color del banco, agrupados por titular
function renderFormAccount() {
  const box = document.getElementById('regCuentaList');
  if (!box) return;
  const accounts = state.accounts();
  // Un registro antiguo con una cuenta que ya no está activa la sigue mostrando
  if (form.cuenta && !accounts.some(a => a.nombre === form.cuenta) && state.account(form.cuenta)) accounts.push(state.account(form.cuenta));
  const groups = {};
  accounts.forEach(a => { (groups[a.titular || 'Compartidas'] = groups[a.titular || 'Compartidas'] || []).push(a); });
  const chip = (a, list) => accountButtonHtml(a, list, a.nombre === form.cuenta, `data-action="select-cuenta" data-cuenta="${escapeHtml(a.nombre)}"`);
  const entries = Object.entries(groups);
  box.innerHTML = entries.length ? entries.map(([owner, list]) => `
    <div class="space-y-1">
      ${entries.length > 1 ? `<p class="text-[11px] font-semibold text-on-surface-variant">${escapeHtml(owner)}</p>` : ''}
      <div class="flex flex-wrap gap-1.5">${list.map(a => chip(a, list)).join('')}</div>
    </div>`).join('')
    : `<p class="text-body-sm text-on-surface-variant">No hay cuentas. Agrégalas en la pestaña Cuentas.</p>`;
  const acc = state.account(form.cuenta);
  setText('regCuentaHint', !acc ? 'Elige de qué cuenta sale el gasto o a cuál entra el ingreso.'
    : acc.tipo === 'credito'
      ? (form.type === 'gasto' ? 'Suma a la deuda de la tarjeta. Para pagarla usa Transferir en Cuentas (no lo registres como gasto).' : 'Un ingreso a una tarjeta de crédito reduce su deuda (p. ej. un reembolso).')
      : `Saldo actual: ${formatCurrency(state.accountBalance(acc.nombre), 'CAD')}`);
}

// Frecuentes: las combinaciones concepto + cuenta más usadas en los últimos 4 meses (pesan más
// las recientes). Un toque llena categoría, concepto y cuenta; solo falta el monto.
function quickCombos(type) {
  const today = localISODate();
  const cutoff = addDays(today, -120);
  const cats = getCategorias();
  const ing = ingresoCatalog();
  const map = new Map();
  state.list(type).forEach(m => {
    if (!isIsoDate(m.fecha) || m.fecha < cutoff || m.recurrenteId) return; // los recurrentes ya se proponen solos
    if (type === 'gasto' ? !(cats[m.macroCategoria]?.subcategorias[m.subcategoria] || []).includes(m.concepto)
      : !(ing[m.tipoIngreso]?.conceptos || []).includes(m.concepto)) return;
    const acc = state.account(m.cuenta);
    const cuenta = acc && acc.activa !== false ? acc.nombre : '';
    const c = type === 'gasto'
      ? { macro: m.macroCategoria, sub: m.subcategoria, concepto: m.concepto, cuenta }
      : { tipo: m.tipoIngreso, concepto: m.concepto, cuenta };
    const key = JSON.stringify(Object.values(c));
    const age = Math.max(0, (parseISODate(today) - parseISODate(m.fecha)) / 864e5);
    const prev = map.get(key) || { ...c, n: 0, score: 0 };
    prev.n++;
    prev.score += 1 / (1 + age / 30);
    map.set(key, prev);
  });
  return [...map.values()].filter(c => c.n >= 2).sort((a, b) => b.score - a.score).slice(0, 6);
}

function renderFormQuick() {
  const box = document.getElementById('regQuickBox');
  const list = document.getElementById('regQuickList');
  if (!box || !list) return;
  const combos = form.editing || form.fromTemplate ? [] : quickCombos(form.type);
  ui.quickCombos = combos;
  box.classList.toggle('hidden', !combos.length);
  if (!combos.length) { list.innerHTML = ''; return; }
  const isGasto = form.type === 'gasto';
  const curConcept = isGasto ? (document.getElementById('regConceptoSelect')?.value || form.concepto) : (document.getElementById('regConceptoIngresoSelect')?.value || form.conceptoIngreso);
  list.innerHTML = combos.map((c, i) => {
    const active = (isGasto ? c.macro === form.macro && c.sub === form.sub : c.tipo === form.tipoIngreso) && c.concepto === curConcept && (!c.cuenta || c.cuenta === form.cuenta);
    const icon = movementIcon(isGasto ? { type: 'gasto', concepto: c.concepto, subcategoria: c.sub, macroCategoria: c.macro } : { type: 'ingreso', tipoIngreso: c.tipo });
    const color = isGasto ? macroConf(c.macro).color : '#006c49';
    const bank = c.cuenta ? bankOf(c.cuenta) : null;
    const owner = c.cuenta ? (state.account(c.cuenta)?.titular || '') : '';
    const tag = bank ? `<span class="inline-flex items-center px-1 rounded text-[10px] font-bold leading-[15px]" style="background:${bank.bg};color:${bank.fg}">${escapeHtml(bank.sigla)}</span>` : '';
    return `<button type="button" data-action="quick-fill" data-i="${i}" aria-pressed="${active}" title="${escapeHtml(shortConcept(c.concepto))}${c.cuenta ? ' · ' + escapeHtml(c.cuenta) : ''}"
      class="shrink-0 inline-flex items-center gap-1.5 pl-2 pr-2.5 py-1.5 rounded-full border transition-all ${active ? 'bg-secondary/15 border-secondary text-primary' : 'bg-surface-container-lowest border-slate-200 text-on-surface shadow-xs'}">
      <span class="material-symbols-outlined text-[17px]" style="color:${color}">${icon}</span>
      <span class="text-label-md font-semibold whitespace-nowrap">${escapeHtml(shortConcept(c.concepto))}</span>
      ${tag}${owner && !bank ? `<span class="text-[11px] text-on-surface-variant whitespace-nowrap">${escapeHtml(owner)}</span>` : ''}
    </button>`;
  }).join('');
}

function applyQuickCombo(c) {
  if (!c) return;
  if (form.type === 'gasto') {
    form.macro = c.macro;
    form.sub = c.sub;
    form.concepto = c.concepto;
  } else {
    form.tipoIngreso = c.tipo;
    form.conceptoIngreso = c.concepto;
  }
  if (c.cuenta) form.cuenta = c.cuenta;
  renderFormSelectors();
  const amt = document.getElementById('expenseAmountInput');
  if (amt) {
    amt.focus({ preventScroll: true });
    amt.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
}

// Presupuesto del concepto elegido en el mes de la fecha del registro, y cómo queda con este gasto
function renderFormBudget() {
  const el = document.getElementById('regBudgetHint');
  if (!el) return;
  const hide = () => { el.classList.add('hidden'); el.innerHTML = ''; };
  if (form.type !== 'gasto') return hide();
  const { macro, sub } = form;
  const concepto = document.getElementById('regConceptoSelect')?.value || form.concepto;
  const dv = document.getElementById('regDateInput')?.value;
  const mk = isIsoDate(dv) ? dv.slice(0, 7) : currentMonthKey();
  const editId = form.editing && form.editing.type === 'gasto' ? form.editing.id : null;
  const gastos = state.list('gasto').filter(g => String(g.fecha || '').slice(0, 7) === mk && g.id !== editId);
  let limit = state.conceptBudgetCOP(macro, sub, concepto);
  let name, spent;
  if (limit > 0) {
    const k = budgetKey(macro, sub, concepto);
    name = shortConcept(concepto);
    spent = gastos.filter(g => budgetKey(g.macroCategoria, g.subcategoria, g.concepto) === k).reduce((a, g) => a + itemCOP(g), 0);
  } else if (!state.conceptBudgetsOf(macro).length && state.budgetCOP(macro) > 0) {
    // Sin límites por concepto: cuenta el límite general de la macro-categoría
    limit = state.budgetCOP(macro);
    name = macro;
    spent = gastos.filter(g => g.macroCategoria === macro).reduce((a, g) => a + itemCOP(g), 0);
  } else {
    const anyBudget = state.conceptBudgetsOf().length || macroList().some(m => state.budgetCOP(m) > 0);
    if (!anyBudget) return hide();
    el.innerHTML = `<p class="text-[12px] text-on-surface-variant flex items-center gap-1"><span class="material-symbols-outlined text-[15px]">info</span>Este concepto no tiene límite de presupuesto.</p>`;
    el.classList.remove('hidden');
    return;
  }
  const raw = parseFloat(document.getElementById('expenseAmountInput')?.value) || 0;
  const add = raw > 0 ? (form.moneda === 'CAD' ? raw * formRate() : raw) : 0;
  const after = spent + add;
  const now = budgetLevel(spent, limit);
  const lvl = budgetLevel(after, limit);
  const nowTxt = now === 'over' ? `ya te pasaste ${moneyShort(spent - limit)}`
    : now === 'full' ? 'ya llegaste al límite'
    : `quedan ${moneyShort(limit - spent)}`;
  let withTxt = '';
  if (add > 0) {
    withTxt = lvl === 'over'
      ? `<p class="text-[12px] text-error font-semibold">${now === 'over' ? `Con este gasto el exceso sube a ${moneyShort(after - limit)}` : `Con este gasto te pasarías por ${moneyShort(after - limit)}`}</p>`
      : lvl === 'full'
        ? `<p class="text-[12px] text-primary font-semibold">Con este gasto llegas justo al límite ✓</p>`
        : `<p class="text-[12px] ${lvl === 'near' ? 'text-amber-700 font-semibold' : 'text-on-surface-variant'}">Con este gasto quedarían ${moneyShort(limit - after)}</p>`;
  }
  el.innerHTML = `
    <p class="text-[12px] text-on-surface-variant"><b class="text-on-surface">${escapeHtml(name)}</b> en ${escapeHtml(monthLabel(mk).toLowerCase())}: ${nowTxt} de ${moneyShort(limit)}</p>
    ${budgetBarHtml(after, limit, lvl, 'h-1.5')}
    ${withTxt}`;
  el.classList.remove('hidden');
}

// Un registro igual (mismo día, concepto y monto) suele ser un duplicado: p. ej. los dos lo anotaron
function findDuplicate(type, f) {
  const norm = x => normalizeText(x || '').trim();
  return state.list(type).find(m => m.fecha === f.fecha
    && norm(m.concepto) === norm(f.concepto)
    && (type === 'gasto' ? m.macroCategoria === f.macroCategoria : m.tipoIngreso === f.tipoIngreso)
    && (m.moneda === 'CAD' && f.moneda === 'CAD'
      ? Math.abs(Number(m.montoOriginal) - Number(f.montoOriginal)) < 0.005
      : Math.abs(itemCOP(m) - f.valor) <= Math.max(1, f.valor * 0.01)));
}

function renderFormMedio() {
  renderFormAccount();
  const cur = form.medio || state.data.registroMedio;
  document.querySelectorAll('#medioPagoSegment [data-medio]').forEach(btn => {
    const active = btn.dataset.medio === cur;
    btn.classList.toggle('bg-primary', active);
    btn.classList.toggle('text-on-primary', active);
    btn.classList.toggle('shadow-xs', active);
    btn.classList.toggle('text-on-surface-variant', !active);
    btn.setAttribute('aria-pressed', active);
  });
  setText('medioPagoHint', cur === 'credito'
    ? 'Cuenta como gasto hoy. Al pagar la tarjeta no registres otro gasto: solo los intereses o cargos.'
    : '');
}

function renderFormCurrency() {
  const cur = form.moneda || state.data.registroMoneda;
  document.querySelectorAll('#amountCurrencySegment [data-currency]').forEach(btn => {
    const active = btn.dataset.currency === cur;
    btn.classList.toggle('bg-surface-container-lowest', active);
    btn.classList.toggle('text-primary', active);
    btn.classList.toggle('text-primary-fixed', !active);
    btn.setAttribute('aria-pressed', active);
  });
  setText('amountCurrencyPrefix', cur === 'CAD' ? 'CA$' : '$');
  const val = parseFloat(document.getElementById('expenseAmountInput')?.value) || 0;
  const rate = formRate();
  const rateTxt = `1 CAD = ${formatCurrency(rate, 'COP')} COP`;
  setText('amountEquivalent', val > 0
    ? (cur === 'CAD' ? `≈ ${formatCurrency(val * rate, 'COP')} COP · ${rateTxt}` : `≈ ${formatCurrency(val / rate, 'CAD')} · ${rateTxt}`)
    : rateTxt);
  renderFormBudget();
}

// Tasa a usar: la del registro original si se edita uno en CAD, si no la de hoy
function formRate() {
  if (form.editing) {
    const prev = state.find(form.editing.type, form.editing.id);
    if (prev && prev.moneda === 'CAD' && prev.tasa > 0) return prev.tasa;
  }
  return cadRate();
}

function renderFormRecurrence() {
  // Fecha en palabras junto al selector (el selector la muestra con el formato del teléfono)
  const dv = document.getElementById('regDateInput')?.value;
  setText('regDateFriendly', isIsoDate(dv) ? dayLabel(dv) : '');
  const box = document.getElementById('regRecurrenceBox');
  const linked = document.getElementById('regRecurrenceLinked');
  const options = document.getElementById('regRecurrenteOptions');
  const checkbox = document.getElementById('regRecurrente');
  if (!box) return;

  const item = form.editing ? state.find(form.editing.type, form.editing.id) : null;
  const tpl = item && item.recurrenteId ? state.data.recurrentes.find(t => t.id === item.recurrenteId) : null;
  const isLinked = !!tpl || !!form.fromTemplate;
  box.classList.toggle('hidden', isLinked);
  linked?.classList.toggle('hidden', !isLinked);
  if (isLinked) {
    const t = tpl || state.data.recurrentes.find(r => r.id === form.fromTemplate.tplId);
    setText('regRecurrenceLinkedText', t ? `Movimiento recurrente: el día ${t.dia} de cada mes.` : 'Movimiento recurrente.');
  }

  const fecha = document.getElementById('regDateInput')?.value || localISODate();
  const dia = Number(fecha.slice(8)) || 1;
  setText('regRecurrenteDia', `Se repetirá el día ${dia} de cada mes${dia > 28 ? ' (o el último día en meses más cortos)' : ''}.`);
  options?.classList.toggle('hidden', !checkbox?.checked);
}

function setFormType(type) {
  if (form.editing && form.editing.type !== type) return; // no se cambia el tipo de un registro existente
  form.type = type;
  renderFormSelectors();
}

window.setTransactionType = function(type) {
  if (form.editing) resetForm();
  setFormType(type);
};

function renderFormSelectors() {
  const isGasto = form.type === 'gasto';

  document.querySelectorAll('#typeSegment [data-type]').forEach(btn => {
    const active = btn.dataset.type === form.type;
    btn.classList.toggle('bg-primary', active);
    btn.classList.toggle('text-on-primary', active);
    btn.classList.toggle('shadow-xs', active);
    btn.classList.toggle('text-on-surface-variant', !active);
    btn.classList.toggle('opacity-40', !!form.editing && !active);
    btn.setAttribute('aria-pressed', active);
  });
  document.getElementById('gastoFields')?.classList.toggle('hidden', !isGasto);
  document.getElementById('ingresoFields')?.classList.toggle('hidden', isGasto);

  // Macro-categorías
  const categorias = getCategorias();
  // Al editar, la macro y la subcategoría del registro se ofrecen aunque ya no estén en el
  // catálogo (p. ej. "Varios" en filas antiguas): si no, se cambiarían sin avisar al guardar
  const keep = form.keep || {};
  if (keep.macro) {
    if (!categorias[keep.macro]) categorias[keep.macro] = { ...macroConf(keep.macro), subcategorias: {} };
    if (keep.sub && !categorias[keep.macro].subcategorias[keep.sub]) categorias[keep.macro].subcategorias[keep.sub] = [];
  }
  if (!categorias[form.macro]) form.macro = Object.keys(categorias)[0];
  const macroGrid = document.getElementById('regMacroGrid');
  if (macroGrid) {
    macroGrid.innerHTML = Object.keys(categorias).map(macro => {
      const isSel = macro === form.macro;
      return `
        <button class="p-2.5 rounded-xl flex flex-col items-center justify-center transition-all ${isSel ? 'bg-secondary/15 ring-2 ring-secondary font-bold text-primary' : 'bg-surface-container text-on-surface-variant'}" type="button" data-action="select-macro" data-macro="${escapeHtml(macro)}" aria-pressed="${isSel}">
          <span class="material-symbols-outlined text-[22px] mb-1">${categorias[macro].icon}</span>
          <span class="text-label-md text-center truncate w-full">${escapeHtml(macro)}</span>
        </button>
      `;
    }).join('');
  }

  // Subcategorías
  const subcats = Object.keys(categorias[form.macro].subcategorias);
  if (!subcats.includes(form.sub)) form.sub = subcats[0] || '';
  const subList = document.getElementById('regSubcatList');
  if (subList) {
    subList.innerHTML = subcats.map(sub => {
      const isSel = sub === form.sub;
      return `
        <button class="px-3 py-1.5 rounded-lg text-label-md transition-all ${isSel ? 'bg-primary text-on-primary font-semibold shadow-xs' : 'bg-surface-container text-on-surface'}" type="button" data-action="select-sub" data-sub="${escapeHtml(sub)}" aria-pressed="${isSel}">
          ${escapeHtml(sub)}
        </button>
      `;
    }).join('');
  }

  // Conceptos (incluye el concepto del registro editado aunque ya no exista en el catálogo)
  const conceptos = [...(categorias[form.macro].subcategorias[form.sub] || [])];
  if (form.concepto && !conceptos.includes(form.concepto)) conceptos.unshift(form.concepto);
  if (!form.concepto) form.concepto = conceptos[0] || '';
  const select = document.getElementById('regConceptoSelect');
  if (select) {
    select.innerHTML = conceptos.map(c => `<option value="${escapeHtml(c)}">${escapeHtml(shortConcept(c))}</option>`).join('');
    select.value = form.concepto;
  }

  // Tipos de ingreso
  const ingresos = { ...ingresoCatalog() };
  if (keep.tipo && !ingresos[keep.tipo]) ingresos[keep.tipo] = { icon: INGRESO_ICONS[keep.tipo] || 'payments', conceptos: [] };
  if (!ingresos[form.tipoIngreso]) form.tipoIngreso = Object.keys(ingresos)[0];
  const tipoGrid = document.getElementById('regTipoIngresoGrid');
  if (tipoGrid) {
    tipoGrid.innerHTML = Object.keys(ingresos).map(tipo => {
      const isSel = tipo === form.tipoIngreso;
      return `
        <button class="p-2.5 rounded-xl flex flex-col items-center justify-center transition-all ${isSel ? 'bg-secondary/15 ring-2 ring-secondary font-bold text-primary' : 'bg-surface-container text-on-surface-variant'}" type="button" data-action="select-tipo" data-tipo="${escapeHtml(tipo)}" aria-pressed="${isSel}">
          <span class="material-symbols-outlined text-[22px] mb-1">${ingresos[tipo].icon}</span>
          <span class="text-label-md text-center truncate w-full">${escapeHtml(tipo)}</span>
        </button>
      `;
    }).join('');
  }

  const conceptosIng = [...(ingresos[form.tipoIngreso]?.conceptos || [])];
  if (form.conceptoIngreso && !conceptosIng.includes(form.conceptoIngreso)) conceptosIng.unshift(form.conceptoIngreso);
  if (!form.conceptoIngreso) form.conceptoIngreso = conceptosIng[0] || '';
  const selectIng = document.getElementById('regConceptoIngresoSelect');
  if (selectIng) {
    selectIng.innerHTML = conceptosIng.map(c => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');
    selectIng.value = form.conceptoIngreso;
  }

  renderFormSyncHints();
}

function renderFormSyncHints() {
  const hasSheets = !!state.data.googleScriptUrl;
  const label = form.type === 'gasto' ? 'Gasto' : 'Ingreso';
  setText('saveExpenseText', form.editing ? 'Guardar cambios' : (hasSheets ? `Guardar ${label} en Google Sheets` : `Guardar ${label}`));
  setText('saveHintText', form.editing
    ? (state.isFullSync() ? 'Los cambios también se aplicarán en tu Google Sheet.'
      : form.editing.synced && hasSheets ? 'Los cambios se guardan en la app; en Google Sheets corrígelo a mano.' : 'Los cambios se guardan en este dispositivo.')
    : (hasSheets ? 'Se registrará en la pestaña correspondiente de tu Google Sheet' : 'Se guarda en este dispositivo. Conecta Google Sheets en Ajustes para sincronizar.'));
  setText('syncTargetText', hasSheets ? 'BDGastosApp' : 'este dispositivo');
  renderFormCurrency();
  renderFormMedio();
  renderFormRecurrence();
  renderFormQuick();
  renderFormStores();
}

function startEdit(type, id) {
  const item = state.find(type, id);
  if (!item) return;
  form.editing = { type, id, synced: item.synced === true };
  // Al guardar se vuelve a la lista desde donde se abrió, en el mismo punto (p. ej. al asignar cuentas)
  form.returnTo = { view: state.data.activeTab, y: window.scrollY };
  form.type = type;
  form.keep = type === 'gasto' ? { macro: item.macroCategoria, sub: item.subcategoria } : { tipo: item.tipoIngreso };
  if (type === 'gasto') {
    form.macro = item.macroCategoria;
    form.sub = item.subcategoria;
    form.concepto = item.concepto || '';
  } else {
    form.tipoIngreso = item.tipoIngreso;
    form.conceptoIngreso = item.concepto || '';
  }
  form.moneda = item.moneda === 'CAD' ? 'CAD' : 'COP';
  form.medio = MEDIOS_PAGO[item.medioPago] ? item.medioPago : state.data.registroMedio;
  form.cuenta = state.account(item.cuenta)?.nombre || '';
  switchView('registrar');

  document.getElementById('expenseAmountInput').value = item.moneda === 'CAD' ? item.montoOriginal : item.valor;
  document.getElementById('expenseNote').value = item.nota || '';
  document.getElementById('regTienda').value = type === 'gasto' ? (item.tienda || '') : '';
  form.storeHint = '';
  document.getElementById('regDateInput').value = isIsoDate(item.fecha) ? item.fecha : localISODate();
  document.getElementById('regRecurrente').checked = false;
  document.getElementById('editBanner')?.classList.remove('hidden');
  renderFormSelectors();
}

// Abre el formulario con los datos de un recurrente para revisarlo antes de registrarlo
function startFromTemplate(tplId, monthKey) {
  const tpl = state.data.recurrentes.find(t => t.id === tplId);
  if (!tpl) return;
  resetForm();
  const d = tpl.datos;
  form.type = tpl.type;
  form.fromTemplate = { tplId, monthKey };
  form.keep = tpl.type === 'gasto' ? { macro: d.macroCategoria, sub: d.subcategoria } : { tipo: d.tipoIngreso };
  form.moneda = d.moneda === 'CAD' ? 'CAD' : 'COP';
  form.medio = MEDIOS_PAGO[d.medioPago] ? d.medioPago : state.data.registroMedio;
  form.cuenta = state.account(d.cuenta)?.nombre || form.cuenta;
  if (tpl.type === 'gasto') {
    form.macro = d.macroCategoria;
    form.sub = d.subcategoria;
    form.concepto = d.concepto || '';
  } else {
    form.tipoIngreso = d.tipoIngreso;
    form.conceptoIngreso = d.concepto || '';
  }
  switchView('registrar');
  document.getElementById('expenseAmountInput').value = d.moneda === 'CAD' ? d.montoOriginal : d.valor;
  document.getElementById('expenseNote').value = d.nota || '';
  document.getElementById('regTienda').value = tpl.type === 'gasto' ? (d.tienda || '') : '';
  document.getElementById('regDateInput').value = recurringDueDate(tpl, monthKey);
  renderFormSelectors();
}

async function saveForm() {
  const amtInput = document.getElementById('expenseAmountInput');
  const val = Math.round(parseFloat(amtInput ? amtInput.value : 0) * 100) / 100;

  if (!val || val <= 0) {
    showToast('Introduce un monto válido', 'error');
    if (amtInput) amtInput.focus();
    return;
  }

  const acc = state.account(form.cuenta);
  if (!acc) {
    showToast('Elige la cuenta del movimiento', 'error');
    document.getElementById('regCuentaBox')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    return;
  }

  const nota = (document.getElementById('expenseNote')?.value || '').trim();
  const dateVal = document.getElementById('regDateInput')?.value;
  const fecha = isIsoDate(dateVal) ? dateVal : localISODate();

  // En CAD se guarda el monto original y la tasa; `valor` queda en COP para totales y Sheets
  const rate = Math.round(formRate() * 100) / 100;
  const money = form.moneda === 'CAD'
    ? { valor: Math.round(val * rate), moneda: 'CAD', montoOriginal: val, tasa: rate }
    : { valor: Math.round(val), moneda: 'COP', montoOriginal: undefined, tasa: undefined };

  const fields = form.type === 'gasto'
    ? { ...money, fecha, macroCategoria: form.macro, subcategoria: form.sub, concepto: document.getElementById('regConceptoSelect')?.value || form.concepto, nota, medioPago: acc.tipo, cuenta: acc.nombre, tienda: canonicalStore(document.getElementById('regTienda')?.value) || undefined }
    : { ...money, fecha, tipoIngreso: form.tipoIngreso, concepto: document.getElementById('regConceptoIngresoSelect')?.value || form.conceptoIngreso, nota, cuenta: acc.nombre };

  const label = form.type === 'gasto' ? 'Gasto' : 'Ingreso';
  const wantsRecurring = document.getElementById('regRecurrente')?.checked;
  const recurringMode = document.getElementById('regRecurrenteModo')?.value === 'auto' ? 'auto' : 'proponer';
  const amountText = formatCurrency(val, form.moneda);

  if (!form.editing && !form.fromTemplate) {
    const dup = findDuplicate(form.type, fields);
    const day = fecha === localISODate() ? 'hoy' : fecha === addDays(localISODate(), -1) ? 'ayer' : `el ${dayLabel(fecha)}`;
    if (dup && !confirm(`Ya hay un ${label.toLowerCase()} de ${amountText} en «${shortConcept(fields.concepto)}» ${day}${dup.cuenta ? ` (${dup.cuenta})` : ''}.\n\n¿Seguro que quieres registrar otro igual?`)) return;
  }
  form.cuenta = acc.nombre;
  state.data.registroCuenta = acc.nombre; // se recuerda para el próximo registro

  if (form.fromTemplate) {
    // Registro de un recurrente propuesto (id fijo por mes: no se duplica)
    const { tplId, monthKey } = form.fromTemplate;
    const tpl = state.data.recurrentes.find(t => t.id === tplId);
    const recId = tpl && recurringMovementId(tpl, monthKey);
    if (tpl && state.find(tpl.type, recId)) {
      // Ya se registró (p. ej. desde otro dispositivo mientras se revisaba): no se duplica
      markRecurringDone(tpl, monthKey);
      showToast(`${label} recurrente de ${monthLabel(monthKey).toLowerCase()} ya estaba registrado`, 'info');
    } else {
      if (tpl) {
        state.addMovement(tpl.type, { ...fields, id: recId, recurrenteId: tpl.id }).then(renderAll);
        markRecurringDone(tpl, monthKey);
      }
      showToast(`${label} recurrente de ${amountText} registrado`);
    }
  } else if (form.editing) {
    const { type, id, synced } = form.editing;
    const item = state.updateMovement(type, id, fields);
    if (item && wantsRecurring && !item.recurrenteId) {
      item.recurrenteId = addRecurring(type, item, recurringMode).id;
      state.save();
    }
    if (item && item.synced === false && state.data.googleScriptUrl) {
      state.syncItem(type, item).then(ok => {
        renderAll();
        if (!ok) showToast('Actualizado en la app; se enviará a Sheets al recuperar la conexión', 'info');
      });
    }
    showToast(synced && state.data.googleScriptUrl && !state.isFullSync()
      ? 'Registro actualizado en la app (corrígelo también en Google Sheets)'
      : 'Registro actualizado');
  } else {
    const type = form.type;
    const promise = state.addMovement(type, fields);
    // addMovement agrega el registro de inmediato; el envío a Sheets sigue en segundo plano
    const created = state.list(type)[0];
    if (wantsRecurring && created) {
      created.recurrenteId = addRecurring(type, created, recurringMode).id;
      state.save();
    }
    promise.then(item => {
      if (state.data.googleScriptUrl && item.synced === false) {
        showToast(`${label} guardado; se enviará a Google Sheets al recuperar la conexión`, 'info');
      }
      renderAll();
    });
    showToast(wantsRecurring
      ? `${label} de ${amountText} registrado y programado cada mes`
      : `${label} de ${amountText} registrado`);
  }

  // Ver el mes del registro guardado
  const back = form.editing && form.returnTo;
  resetForm();
  if (back && (back.view === 'movimientos' || back.view === 'cuentas')) {
    switchView(back.view, { scroll: false });
    requestAnimationFrame(() => window.scrollTo(0, back.y));
  } else {
    ui.viewMonth = fecha.slice(0, 7) <= currentMonthKey() ? fecha.slice(0, 7) : currentMonthKey();
    switchView('inicio');
  }
}

// ========================================================
// TIENDAS (dónde se hizo cada compra; la lista sale de los gastos registrados)
// ========================================================

// "Mcdonald's" → "mcdonald s": sin tildes, mayúsculas ni signos (igual que el script v12)
function storeKey(s) {
  return normalizeText(s).replace(/[^a-z0-9]+/g, ' ').trim();
}

// Tiendas con sus compras: nombre (la forma más reciente), número, total en COP y concepto habitual
function storeStats() {
  const map = new Map();
  const today = localISODate();
  state.list('gasto').forEach(g => {
    const nombre = String(g.tienda || '').trim();
    const key = storeKey(nombre);
    if (!key) return;
    let s = map.get(key);
    if (!s) map.set(key, s = { key, nombre, n: 0, total: 0, last: '', score: 0, combos: new Map() });
    const fecha = isIsoDate(g.fecha) ? g.fecha : '';
    s.n++;
    s.total += itemCOP(g);
    if (fecha >= s.last) { s.last = fecha; s.nombre = nombre; }
    const age = fecha ? Math.max(0, (parseISODate(today) - parseISODate(fecha)) / 864e5) : 365;
    s.score += 1 / (1 + age / 30);
    const ck = JSON.stringify([g.macroCategoria, g.subcategoria, g.concepto]);
    const c = s.combos.get(ck) || { macro: g.macroCategoria, sub: g.subcategoria, concepto: g.concepto, n: 0, last: '' };
    c.n++;
    if (fecha >= c.last) c.last = fecha;
    s.combos.set(ck, c);
  });
  // Tiendas creadas a mano: aparecen hasta que tengan su primera compra
  (state.data.tiendasExtra || []).forEach(nombre => {
    const key = storeKey(nombre);
    if (key && !map.has(key)) map.set(key, { key, nombre, n: 0, total: 0, last: '', score: 0, combos: new Map() });
  });
  return [...map.values()].map(s => {
    const combo = [...s.combos.values()].sort((a, b) => b.n - a.n || (b.last > a.last ? 1 : b.last < a.last ? -1 : 0))[0];
    delete s.combos;
    return { ...s, combo };
  });
}

// Si la tienda ya existe (sin importar mayúsculas ni tildes) se usa su nombre ya registrado
function canonicalStore(v) {
  const name = String(v || '').trim().replace(/\s+/g, ' ');
  if (!name) return '';
  const found = storeStats().find(s => s.key === storeKey(name));
  return found ? found.nombre : name;
}

// Concepto habitual de la tienda, solo si sigue en el catálogo
function storeComboValid(c) {
  if (!c) return false;
  return (getCategorias()[c.macro]?.subcategorias[c.sub] || []).includes(c.concepto);
}

function renderFormStores() {
  const box = document.getElementById('regTiendaBox');
  const list = document.getElementById('regTiendaList');
  const hint = document.getElementById('regTiendaHint');
  const input = document.getElementById('regTienda');
  if (!box || !list || !input) return;
  const isGasto = form.type === 'gasto';
  box.classList.toggle('hidden', !isGasto);
  if (!isGasto) { list.innerHTML = ''; return; }
  const q = storeKey(input.value);
  const all = storeStats();
  const choices = q
    ? all.filter(s => s.key.includes(q)).sort((a, b) => (b.key.startsWith(q) - a.key.startsWith(q)) || b.score - a.score).slice(0, 8)
    : all.sort((a, b) => b.score - a.score).slice(0, 8);
  ui.storeChoices = choices;
  list.classList.toggle('hidden', !choices.length);
  list.innerHTML = choices.map((s, i) => {
    const active = s.key === q;
    return `<button type="button" data-action="store-pick" data-i="${i}" aria-pressed="${active}"
      class="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-label-md font-semibold whitespace-nowrap transition-all ${active ? 'bg-secondary/15 border-secondary text-primary' : 'bg-surface-container-lowest border-slate-200 text-on-surface shadow-xs'}">
      <span class="material-symbols-outlined text-[15px] text-outline">storefront</span>${escapeHtml(s.nombre)}</button>`;
  }).join('');
  if (hint) {
    hint.textContent = form.storeHint || (all.length ? '' : 'Escribe dónde compraste; la próxima vez aparecerá aquí.');
    hint.classList.toggle('hidden', !hint.textContent);
  }
}

// Elegir una tienda conocida: en un registro nuevo se propone su concepto habitual
function pickStore(s) {
  const input = document.getElementById('regTienda');
  if (!s || !input) return;
  input.value = s.nombre;
  form.storeHint = '';
  if (!form.editing && storeComboValid(s.combo)) {
    const curConcept = document.getElementById('regConceptoSelect')?.value || form.concepto;
    const same = s.combo.macro === form.macro && s.combo.sub === form.sub && s.combo.concepto === curConcept;
    form.macro = s.combo.macro;
    form.sub = s.combo.sub;
    form.concepto = s.combo.concepto;
    if (!same) form.storeHint = `Concepto habitual en ${s.nombre}: ${shortConcept(s.combo.concepto)}. Puedes cambiarlo arriba.`;
    renderFormSelectors();
  } else {
    renderFormStores();
  }
  const amt = document.getElementById('expenseAmountInput');
  if (amt && !amt.value) amt.focus({ preventScroll: true });
}

// Cambia la tienda en los gastos de la app ('' la quita). Devuelve cuántos cambió.
function renameStoreLocal(from, to) {
  const fk = storeKey(from);
  let n = 0;
  state.data.gastos.forEach(g => {
    if (!g.tienda || storeKey(g.tienda) !== fk || g.tienda === to) return;
    if (to) g.tienda = to;
    else delete g.tienda;
    n++;
  });
  return n;
}

// Tiendas creadas desde Ajustes: renombrar (o quitar, con to vacío) y agregar sin repetir
function renameStoreExtras(from, to) {
  const fk = storeKey(from);
  const list = state.data.tiendasExtra || [];
  const rest = list.filter(x => storeKey(x) !== fk);
  if (to && rest.length !== list.length) rest.push(to);
  state.data.tiendasExtra = rest.filter((x, i, a) => a.findIndex(y => storeKey(y) === storeKey(x)) === i);
}

function addStoreExtra(name) {
  const list = state.data.tiendasExtra || [];
  if (name && !list.some(x => storeKey(x) === storeKey(name))) state.data.tiendasExtra = [...list, name];
}

function applyStoreChange(from, to) {
  const n = renameStoreLocal(from, to);
  renameStoreExtras(from, to);
  state.save();
  // Script v12: la hoja cambia todas las filas de una vez (v13: también la pestaña Tiendas)
  if (state.supportsStores() && (n > 0 || state.supportsStoreList())) state.queueCatalogOp('renameStore', { from, to });
  renderAll();
  renderFormStores();
  return n;
}

function renderStoresModal() {
  const list = document.getElementById('storesList');
  if (!list) return;
  const sort = ui.storeSort === 'nombre' ? 'nombre' : ui.storeSort === 'compras' ? 'compras' : 'total';
  document.querySelectorAll('#storesSort [data-sort]').forEach(b => {
    const on = b.dataset.sort === sort;
    b.setAttribute('aria-pressed', on);
    b.classList.toggle('bg-primary', on);
    b.classList.toggle('text-on-primary', on);
    b.classList.toggle('bg-surface-container', !on);
  });
  const rows = storeStats().sort((a, b) => sort === 'nombre' ? a.nombre.localeCompare(b.nombre, 'es')
    : sort === 'compras' ? b.n - a.n || b.total - a.total : b.total - a.total);
  ui.storeRows = rows;
  const sheetNote = !state.data.googleScriptUrl ? 'Se guardan en este dispositivo.'
    : state.supportsStoreList() ? 'Los cambios también se aplican en la hoja (columna y pestaña Tiendas).'
    : state.supportsStores() ? 'Los cambios también se aplican en la hoja (columna Tienda). Las tiendas sin compras se comparten con el script v13.'
    : 'Para guardar las tiendas en la hoja, instala el script v12 (Ajustes → Google Sheets).';
  setText('storesHint', `${rows.length} ${rows.length === 1 ? 'tienda' : 'tiendas'}. También se agregan solas al escribirlas en un gasto. ${sheetNote}`);
  if (!rows.length) {
    list.innerHTML = `<p class="text-body-sm text-on-surface-variant text-center py-6">Aún no hay tiendas. Escribe la tienda al registrar un gasto y aparecerá aquí.</p>`;
    return;
  }
  list.innerHTML = rows.map((s, i) => `
    <div class="flex items-center gap-2 p-2 rounded-xl bg-surface-container-low">
      <button type="button" data-action="store-movements" data-i="${i}" class="flex-1 min-w-0 text-left flex items-center gap-2" title="Ver sus compras en Movimientos">
        <span class="w-8 h-8 rounded-full bg-secondary/10 text-secondary flex items-center justify-center shrink-0"><span class="material-symbols-outlined text-[18px]">storefront</span></span>
        <span class="min-w-0">
          <span class="block text-body-md font-semibold text-on-surface truncate">${escapeHtml(s.nombre)}</span>
          <span class="block text-[11px] text-on-surface-variant truncate">${s.n ? `${s.n} ${s.n === 1 ? 'compra' : 'compras'} · ${state.formatMoney(s.total)}${s.combo?.concepto ? ' · ' + escapeHtml(shortConcept(s.combo.concepto)) : ''}` : 'Sin compras aún'}</span>
        </span>
      </button>
      <button type="button" data-action="store-rename" data-i="${i}" aria-label="Renombrar ${escapeHtml(s.nombre)}" class="w-8 h-8 rounded-full flex items-center justify-center text-on-surface-variant hover:bg-surface-container shrink-0"><span class="material-symbols-outlined text-[18px]">edit</span></button>
      <button type="button" data-action="store-delete" data-i="${i}" aria-label="Quitar ${escapeHtml(s.nombre)}" class="w-8 h-8 rounded-full flex items-center justify-center text-error hover:bg-error/10 shrink-0"><span class="material-symbols-outlined text-[18px]">delete</span></button>
    </div>`).join('');
}

function openStoreEdit(s) {
  if (!s) return;
  ui.storeEditing = s;
  const input = document.getElementById('storeEditInput');
  setText('storeEditTitle', s.nueva ? 'Nueva tienda' : 'Renombrar tienda');
  setText('storeEditText', s.nueva
    ? (state.supportsStoreList()
      ? 'Aparecerá en las sugerencias al registrar un gasto, en todos los dispositivos (pestaña Tiendas de la hoja).'
      : `Aparecerá en las sugerencias al registrar un gasto. Hasta su primera compra se guarda solo en este dispositivo${state.supportsStores() ? ' (con el script v13 se comparte de inmediato)' : ''}.`)
    : s.n
      ? `«${s.nombre}» está en ${s.n} ${s.n === 1 ? 'gasto' : 'gastos'}; todos cambian${state.supportsStores() ? ', en la app y en la hoja' : ''}. Si escribes una tienda que ya existe, se combinan.`
      : `«${s.nombre}» aún no tiene compras.`);
  if (input) {
    input.value = s.nombre || '';
    input.placeholder = s.nueva ? 'Ej. IKEA' : '';
  }
  openModal('storeEditModal');
  setTimeout(() => { input?.focus(); input?.select(); }, 60);
}

function saveStoreEdit() {
  const s = ui.storeEditing;
  const input = document.getElementById('storeEditInput');
  if (!s || !input) return;
  const raw = input.value.trim().replace(/\s+/g, ' ');
  if (!raw) { showToast('Escribe el nombre de la tienda', 'error'); input.focus(); return; }
  if (s.nueva) {
    const existing = storeStats().find(x => x.key === storeKey(raw));
    if (existing) { showToast(`«${existing.nombre}» ya está en la lista`, 'info'); input.focus(); return; }
    addStoreExtra(raw);
    state.save();
    if (state.supportsStoreList()) state.queueCatalogOp('addStore', { name: raw });
    closeModal('storeEditModal');
    ui.storeEditing = null;
    renderStoresModal();
    renderFormStores();
    showToast(`Tienda «${raw}» agregada`);
    return;
  }
  if (raw === s.nombre) { closeModal('storeEditModal'); return; }
  const other = storeStats().find(x => x.key === storeKey(raw) && x.key !== s.key);
  const to = other ? other.nombre : raw;
  if (other && !confirm(`«${other.nombre}» ya existe con ${other.n} ${other.n === 1 ? 'compra' : 'compras'}. ¿Combinar «${s.nombre}» con «${other.nombre}»?`)) return;
  const n = applyStoreChange(s.nombre, to);
  closeModal('storeEditModal');
  ui.storeEditing = null;
  showToast(other ? `«${s.nombre}» combinada con «${to}»${n ? ` (${n} ${n === 1 ? 'gasto' : 'gastos'})` : ''}`
    : n ? `Tienda renombrada a «${to}» en ${n} ${n === 1 ? 'gasto' : 'gastos'}` : `Tienda renombrada a «${to}»`);
}

function deleteStore(s) {
  if (!s) return;
  if (!s.n) {
    if (!confirm(`¿Eliminar la tienda «${s.nombre}»? Aún no tiene compras.`)) return;
    applyStoreChange(s.nombre, '');
    showToast(`Tienda «${s.nombre}» eliminada`);
    return;
  }
  if (!confirm(`¿Quitar la tienda «${s.nombre}» de ${s.n} ${s.n === 1 ? 'gasto' : 'gastos'}?\n\nLos gastos no se borran: solo quedan sin tienda.`)) return;
  const n = applyStoreChange(s.nombre, '');
  showToast(`Tienda «${s.nombre}» quitada de ${n} ${n === 1 ? 'gasto' : 'gastos'}`);
}

function gotoStoreMovements(s) {
  if (!s) return;
  closeModal('storesModal');
  Object.assign(ui.mov, { type: 'gasto', cat: 'all', concept: 'all', accs: [], period: 'todo', q: s.nombre });
  const q = document.getElementById('movSearch');
  if (q) q.value = s.nombre;
  switchView('movimientos');
}

// ========================================================
// MODALES Y AJUSTES
// ========================================================
function openModal(id) {
  const modal = document.getElementById(id);
  if (!modal) return;
  if (id === 'sheetsConfigModal') {
    const input = document.getElementById('googleScriptUrlInput');
    if (input) input.value = state.data.googleScriptUrl || '';
    const tokenInput = document.getElementById('sheetsTokenInput');
    if (tokenInput) tokenInput.value = state.data.sheetsToken || '';
    renderSettingsStatus();
  }
  modal.classList.add('open');
}

function closeModal(id) {
  document.getElementById(id)?.classList.remove('open');
}

function initModals() {
  document.querySelectorAll('.modal-overlay').forEach(modal => {
    modal.addEventListener('click', (e) => {
      if (e.target === modal) modal.classList.remove('open');
    });
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') document.querySelectorAll('.modal-overlay.open').forEach(m => m.classList.remove('open'));
  });
  document.getElementById('btnNewCategory')?.addEventListener('click', openCategoryModal);
  document.getElementById('newCatMacro')?.addEventListener('change', updateCategorySubOptions);
  document.getElementById('saveCategoryBtn')?.addEventListener('click', saveNewCategory);
  document.getElementById('catEditName')?.addEventListener('keydown', e => { if (e.key === 'Enter') saveCatalogEdit(); });
}

window.openSheetsConfigModal = () => openModal('sheetsConfigModal');
window.closeSheetsConfigModal = () => closeModal('sheetsConfigModal');

function renderSettingsStatus() {
  const pending = state.pendingCount();
  const hasSheets = !!state.data.googleScriptUrl;
  const mode = { 2: state.supportsConfig() ? 'Sincronización completa (movimientos, presupuestos y recurrentes).' : 'Sincronización completa (crear, editar y borrar).', 1: 'Script antiguo: solo se envían registros nuevos. Actualiza el Apps Script para editar y borrar.', 0: 'Conexión sin verificar.' }[state.data.sheetsProtocol];
  const last = state.data.lastPull ? ` Última sincronización: ${new Date(state.data.lastPull).toLocaleString('es-CO', { dateStyle: 'short', timeStyle: 'short' })}` : '';
  setText('syncStatusText', !hasSheets
    ? 'Sin conectar: los datos solo están en este dispositivo.'
    : `${mode} ${pending > 0 ? `${pending} cambio(s) pendientes de enviar.` : 'Todo enviado.'}${state.isFullSync() ? last : ''}`);
  document.getElementById('resendPendingBtn')?.classList.toggle('hidden', !hasSheets || pending === 0);
  setText('reloadFromSheetsText', state.isFullSync() ? 'Sincronizar ahora' : 'Cargar desde Google Sheets');
  setText('dataStatsText', `${state.data.gastos.length} gastos y ${state.data.ingresos.length} ingresos guardados.`);
}

function initSettings() {
  document.getElementById('saveSheetsUrlBtn')?.addEventListener('click', async () => {
    const url = (document.getElementById('googleScriptUrlInput')?.value || '').trim();
    const token = (document.getElementById('sheetsTokenInput')?.value || '').trim();
    if (url && /\/macros\/library\//.test(url)) {
      showToast('Esa es la URL de una Biblioteca. Implementa el script como "Aplicación web" y usa la URL que termina en /exec', 'error');
      return;
    }
    if (url && !/^https:\/\/script\.google\.com\/macros\/(s|u\/\d+\/s)\/[\w-]+\/(exec|dev)(\?.*)?$/.test(url)) {
      showToast('La URL debe ser de una aplicación web de Apps Script: https://script.google.com/macros/s/.../exec', 'error');
      return;
    }
    const urlChanged = url !== state.data.googleScriptUrl;
    const changed = urlChanged || token !== state.data.sheetsToken;
    if (urlChanged) {
      // Otro script: la hoja manda si ya tiene presupuestos o cuentas (si está vacía, se suben los de la app)
      state.data.presupuestosPendientes = 0;
      state.data.cuentasPendientes = 0;
    }
    state.data.googleScriptUrl = url;
    state.data.sheetsToken = token;
    if (changed) state.data.sheetsProtocol = 0;
    state.save();

    if (!url) {
      closeModal('sheetsConfigModal');
      renderAll();
      showToast('Sincronización desconectada');
      return;
    }

    showToast('Verificando conexión con Google Sheets...', 'info');
    const { protocol, error } = await state.detectProtocol();
    renderAll();
    if (protocol === 2) {
      closeModal('sheetsConfigModal');
      showToast('Conectado: sincronización completa activada');
      state.fetchFromGoogleSheets({ silent: true }).then(renderAll);
    } else if (protocol === 1) {
      closeModal('sheetsConfigModal');
      showToast('Conectado con el script antiguo: actualízalo para editar y borrar en Sheets', 'info');
      backgroundSync({ force: true });
    } else {
      showToast(`URL guardada, pero ${error ? error.charAt(0).toLowerCase() + error.slice(1) : 'no se pudo verificar'}`, 'error');
    }
  });

  document.getElementById('reloadFromSheetsBtn')?.addEventListener('click', () => state.fetchFromGoogleSheets());

  document.getElementById('resendPendingBtn')?.addEventListener('click', async () => {
    const left = await state.resendPending();
    renderAll();
    showToast(left === 0 ? 'Pendientes enviados a Google Sheets' : `Aún quedan ${left} pendientes (¿sin conexión?)`, left === 0 ? 'success' : 'error');
  });

  document.getElementById('exportJsonBtn')?.addEventListener('click', () => {
    downloadFile(`gastosapp-respaldo-${localISODate()}.json`, state.exportJSON(), 'application/json');
    showToast('Respaldo JSON descargado');
  });

  document.getElementById('exportCsvBtn')?.addEventListener('click', () => {
    downloadFile(`gastosapp-movimientos-${localISODate()}.csv`, state.exportCSV(), 'text/csv;charset=utf-8');
    showToast('CSV descargado');
  });

  const importInput = document.getElementById('importJsonInput');
  importInput?.addEventListener('change', async () => {
    const file = importInput.files && importInput.files[0];
    importInput.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      if (!confirm('Importar este respaldo reemplazará todos los datos actuales de la app. ¿Continuar?')) return;
      state.importJSON(text);
      ui.viewMonth = currentMonthKey();
      closeModal('sheetsConfigModal');
      resetForm();
      renderAll();
      showToast('Respaldo importado');
    } catch (err) {
      console.error(err);
      showToast(err.message || 'No se pudo leer el archivo', 'error');
    }
  });
}

window.confirmResetAll = function() {
  const note = state.data.googleScriptUrl
    ? '\n\nSolo se vacía este dispositivo: tu Google Sheet no se modifica y los datos volverán al sincronizar.'
    : '\n\nTip: exporta un respaldo antes.';
  if (confirm(`¿Deseas vaciar todos los gastos, ingresos y transferencias registrados en la app? Las cuentas quedarán con su saldo inicial.${note}`)) {
    state.clearAllMovements();
    renderAll();
    closeModal('sheetsConfigModal');
    showToast('Registros vaciados');
  }
};

// Toast
let toastTimer = null;
function showToast(message, type = 'success') {
  const toast = document.getElementById('toast');
  const toastMsg = document.getElementById('toastMessage');
  const toastIcon = document.getElementById('toastIcon');
  if (!toast || !toastMsg) return;

  const icons = { success: 'check_circle', error: 'error', info: 'info' };
  toastMsg.textContent = message;
  if (toastIcon) toastIcon.textContent = icons[type] || icons.success;
  toast.classList.toggle('bg-error', type === 'error');
  toast.classList.toggle('bg-primary', type !== 'error');
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 3500);
}

// ========================================================
// CONVERSOR DE DIVISAS (COP ⇄ CAD) EN TIEMPO REAL
// ========================================================
const CONVERTER_STATE = {
  direction: 'COP_TO_CAD', // 'COP_TO_CAD' | 'CAD_TO_COP'
  rateCadToCop: 3000,      // Aproximada, solo hasta obtener la primera tasa real (igual que FALLBACK_RATE del script)
  lastUpdated: null,
  isLoading: false
};

// Cargar tasa guardada en caché si existe
try {
  const savedRate = localStorage.getItem('gastosapp_cad_cop_rate');
  if (savedRate) {
    const parsed = JSON.parse(savedRate);
    if (parsed.rate > 0) {
      CONVERTER_STATE.rateCadToCop = parsed.rate;
      CONVERTER_STATE.lastUpdated = new Date(parsed.timestamp);
    }
  }
} catch (e) {
  console.warn('Error al leer tasa guardada en caché:', e);
}

function initCurrencyConverter() {
  updateConverterUI();
  calculateConversion();
  // Obtener cotización fresca en vivo al cargar la aplicación
  fetchLiveExchangeRate(false);
}

// Antes de sincronizar con Sheets se usa una tasa del día (se pide si la guardada tiene más de 6 h)
async function ensureFreshRate() {
  const last = CONVERTER_STATE.lastUpdated;
  if (last && Date.now() - last.getTime() < 6 * 60 * 60 * 1000) return;
  await fetchLiveExchangeRate(false);
}

async function fetchLiveExchangeRate(isManualRefresh = false) {
  const refreshIcon = document.getElementById('refreshIcon');
  if (refreshIcon) refreshIcon.classList.add('animate-spin');
  CONVERTER_STATE.isLoading = true;

  // open.er-api.com (sin API key) y, si falla o no trae COP, exchangerate-api.com
  const sources = ['https://open.er-api.com/v6/latest/CAD', 'https://api.exchangerate-api.com/v4/latest/CAD'];
  try {
    for (const url of sources) {
      try {
        const res = await fetch(url);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        const rate = parseFloat(data && data.rates && data.rates.COP);
        if (!(rate > 0)) throw new Error('Respuesta sin tasa COP');

        CONVERTER_STATE.rateCadToCop = rate;
        CONVERTER_STATE.lastUpdated = new Date();
        localStorage.setItem('gastosapp_cad_cop_rate', JSON.stringify({
          rate,
          timestamp: CONVERTER_STATE.lastUpdated.toISOString()
        }));
        updateConverterUI();
        calculateConversion();
        ensureCadBudgets();
        renderAll(); // los montos en CAD dependen de la tasa
        if (isManualRefresh) {
          showToast(`Cotización actualizada: 1 CAD = $${Math.round(rate).toLocaleString('es-CO')} COP`);
        }
        return;
      } catch (err) {
        console.warn(`No se pudo obtener la tasa de ${url}:`, err);
      }
    }
    if (isManualRefresh) showToast('No se pudo actualizar la tasa; usando última tasa guardada.', 'info');
  } finally {
    CONVERTER_STATE.isLoading = false;
    if (refreshIcon) {
      setTimeout(() => refreshIcon.classList.remove('animate-spin'), 600);
    }
  }
}

function updateConverterUI() {
  const isCopToCad = CONVERTER_STATE.direction === 'COP_TO_CAD';
  const modeCopBtn = document.getElementById('modeCopToCad');
  const modeCadBtn = document.getElementById('modeCadToCop');
  const inputLabel = document.getElementById('converterInputLabel');
  const outputLabel = document.getElementById('converterOutputLabel');
  const prefix = document.getElementById('converterCurrencyPrefix');
  const liveRateDisplay = document.getElementById('liveRateDisplay');
  const rateTimestamp = document.getElementById('rateTimestamp');

  // Estilos de botones de dirección
  if (modeCopBtn && modeCadBtn) {
    if (isCopToCad) {
      modeCopBtn.className = "flex-1 py-1.5 px-2 rounded-lg text-label-md font-semibold text-center transition-all bg-primary text-on-primary shadow-xs cursor-pointer flex items-center justify-center gap-1";
      modeCadBtn.className = "flex-1 py-1.5 px-2 rounded-lg text-label-md font-semibold text-center transition-all text-on-surface-variant hover:text-on-surface cursor-pointer flex items-center justify-center gap-1";
    } else {
      modeCadBtn.className = "flex-1 py-1.5 px-2 rounded-lg text-label-md font-semibold text-center transition-all bg-primary text-on-primary shadow-xs cursor-pointer flex items-center justify-center gap-1";
      modeCopBtn.className = "flex-1 py-1.5 px-2 rounded-lg text-label-md font-semibold text-center transition-all text-on-surface-variant hover:text-on-surface cursor-pointer flex items-center justify-center gap-1";
    }
  }

  if (inputLabel) inputLabel.textContent = isCopToCad ? 'Monto en COP ($)' : 'Monto en CAD ($)';
  if (outputLabel) outputLabel.textContent = isCopToCad ? 'Equivalente en CAD' : 'Equivalente en COP';
  if (prefix) prefix.textContent = isCopToCad ? 'COP $' : 'CAD $';

  const rate = CONVERTER_STATE.rateCadToCop;
  if (liveRateDisplay) {
    liveRateDisplay.textContent = `1 CAD = $${Math.round(rate).toLocaleString('es-CO')} COP`;
  }
  setText('converterHeaderRate', `1 CAD = $${Math.round(rate).toLocaleString('es-CO')} COP`);

  if (rateTimestamp) {
    if (CONVERTER_STATE.lastUpdated) {
      const timeStr = CONVERTER_STATE.lastUpdated.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      rateTimestamp.textContent = `Tasa en vivo (${timeStr})`;
    } else {
      rateTimestamp.textContent = `Tasa en vivo al instante`;
    }
  }

}

function calculateConversion() {
  const inputEl = document.getElementById('converterInput');
  const outputEl = document.getElementById('converterOutputValue');
  if (!inputEl || !outputEl) return;

  const rawVal = parseFloat(inputEl.value) || 0;
  const rate = CONVERTER_STATE.rateCadToCop;

  if (CONVERTER_STATE.direction === 'COP_TO_CAD') {
    // COP a CAD
    const cadVal = rawVal > 0 && rate > 0 ? (rawVal / rate) : 0;
    outputEl.textContent = `$${cadVal.toLocaleString('en-CA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} CAD`;
  } else {
    // CAD a COP
    const copVal = rawVal > 0 ? (rawVal * rate) : 0;
    outputEl.textContent = `$${Math.round(copVal).toLocaleString('es-CO')} COP`;
  }
}

window.setConversionDirection = function(dir) {
  CONVERTER_STATE.direction = dir;
  const input = document.getElementById('converterInput');
  if (input) {
    // Valor inicial coherente al cambiar dirección
    input.value = dir === 'COP_TO_CAD' ? '100000' : '50';
  }
  updateConverterUI();
  calculateConversion();
};

window.toggleConversionDirection = function() {
  const newDir = CONVERTER_STATE.direction === 'COP_TO_CAD' ? 'CAD_TO_COP' : 'COP_TO_CAD';
  window.setConversionDirection(newDir);
};

// ========================================================
// CALCULADORA DE IMPUESTOS DE VENTA (QUEBEC)
// Federal: GST/TPS 5 %. Provincial: QST/TVQ 9,975 %. Si cambian, se actualizan aquí.
// ========================================================
const GST_RATE = 5;
const QST_RATE = 9.975;

function computeTaxes(amount) {
  const base = Math.round((Number(amount) || 0) * 100) / 100;
  // +1e-7 evita que 4,4999999 (coma flotante) se redondee hacia abajo
  const federal = Math.round(base * GST_RATE + 1e-7) / 100;
  const provincial = Math.round(base * QST_RATE + 1e-7) / 100;
  return { base, federal, provincial, total: Math.round((base + federal + provincial) * 100) / 100 };
}

function taxAmountValue() {
  return document.getElementById('taxAmount')?.value;
}

function initTaxCalculator() {
  document.getElementById('taxAmount')?.addEventListener('input', renderTaxCalculator);
  renderTaxCalculator();
}

function renderTaxCalculator() {
  const t = computeTaxes(taxAmountValue());
  setText('taxFederalValue', formatCurrency(t.federal, 'CAD'));
  setText('taxProvincialValue', formatCurrency(t.provincial, 'CAD'));
  setText('taxTotalValue', formatCurrency(t.total, 'CAD'));
  document.querySelectorAll('[data-tax-needs-amount]').forEach(b => {
    b.disabled = t.base <= 0;
    b.classList.toggle('opacity-40', t.base <= 0);
  });
}

function copyText(text, label) {
  const done = () => showToast(`Copiado: ${label || text}`);
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(done).catch(() => fallbackCopy(text, done));
  } else {
    fallbackCopy(text, done);
  }
}

// Respaldo para navegadores sin portapapeles asíncrono
function fallbackCopy(text, done) {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  try { document.execCommand('copy'); done(); } catch (e) { showToast('No se pudo copiar', 'error'); }
  ta.remove();
}

// part: 'total' | 'federal' | 'provincial'
function copyTax(part) {
  const t = computeTaxes(taxAmountValue());
  if (t.base <= 0) return;
  copyText(t[part].toFixed(2), formatCurrency(t[part], 'CAD'));
}

window.copyConversionResult = function() {
  const outputEl = document.getElementById('converterOutputValue');
  if (outputEl) {
    const text = outputEl.textContent.trim();
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text);
    }
    showToast(`Copiado: ${text}`);
  }
};




