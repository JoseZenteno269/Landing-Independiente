import { MARCA } from './datos.js';

// Arreglo de tramos del recorrido
const TRAMOS = [
  {
    id: 'inicio',
    forma: 'orbe',
    solidez: 0,
    fondo: 0,
    mesetaIni: 0,
  },
  {
    id: 'formas',
    forma: 'tijera',
    solidez: 0,
    fondo: 0,
    mesetaIni: 0.14,
  },
  {
    id: 'forma-pan',
    forma: 'pan',
    solidez: 0,
    fondo: 0,
    mesetaIni: 0.14,
  },
  {
    id: 'forma-llave',
    forma: 'llave',
    solidez: 0,
    fondo: 0,
    mesetaIni: 0.14,
  },
  {
    id: 'real',
    forma: 'llave',
    solidez: 1,
    fondo: 1,
    mesetaIni: 0.32,
  },
  {
    id: 'prueba',
    forma: 'orbe',
    solidez: 0,
    fondo: 1,
    mesetaIni: 0,
  },
  {
    id: 'contacto',
    forma: 'orbe',
    solidez: 0,
    fondo: 1,
    mesetaIni: 0,
  },
];

const PUNTOS_FORMAS = {
  tijera: './assets/puntos/tijera.bin',
  pan: './assets/puntos/pan.bin',
  llave: './assets/puntos/llave.bin',
};

const MODELOS = {
  tijera: './assets/modelos/tijera.glb',
  pan: './assets/modelos/pan.glb',
  llave: './assets/modelos/llave.glb',
};

const raiz = document.documentElement;
const mqlReducido = window.matchMedia('(prefers-reduced-motion: reduce)');
const mqlTactil = window.matchMedia('(any-pointer: coarse)');
const metaTema = document.querySelector('meta[name="theme-color"]');
const tema = { x: 0, y: 0, progreso: 0, invertido: false };
let sentidoTema = 0;
let fondoActual = 0;

function configurarMarca() {
  document.title = MARCA;
  const marcaEl = document.querySelector('.marca');
  if (marcaEl) {
    marcaEl.textContent = MARCA;
  }
}

function soportaWebGL() {
  try {
    const prueba = document.createElement('canvas');
    return Boolean(
      prueba.getContext('webgl2', { alpha: true }) ||
      prueba.getContext('webgl', { alpha: true })
    );
  } catch {
    return false;
  }
}

function limitar(v, min = 0, max = 1) {
  return Math.min(max, Math.max(min, v));
}

function suavizarPaso(t) {
  const x = limitar(t);
  return x * x * (3 - 2 * x);
}

function mezclar(a, b, t) {
  return a + (b - a) * t;
}

// En vertical el objeto ocupa el espacio libre entre el encabezado y el texto más alto
function obtenerZona(ancho, alto) {
  const apaisado = alto <= 500 && ancho > alto;
  const textos = [...document.querySelectorAll('.tramo:not(#contacto) .tramo-fijo .zona-texto')];
  const estilo = getComputedStyle(textos[0].parentElement);
  const izquierda = parseFloat(estilo.paddingLeft);
  const derecha = parseFloat(estilo.paddingRight);
  const abajo = parseFloat(estilo.paddingBottom);
  if (apaisado || ancho >= 1024) {
    const libre = ancho - izquierda - derecha;
    const centro = izquierda + libre * 0.75 + parseFloat(estilo.columnGap) / 4;
    return { x: centro / ancho, y: apaisado ? 0.52 : 0.5,
      ancho: Math.min(0.44, libre * 0.5 / ancho), alto: apaisado ? 0.78 : 0.8 };
  }
  const arriba = document.querySelector('.cabecera').offsetHeight;
  const libre = Math.max(0, alto - abajo - Math.max(...textos.map((t) => t.offsetHeight)) - arriba - 16);
  return { x: 0.5, y: (arriba + libre / 2) / alto, ancho: ancho >= 640 ? 0.82 : 1.02,
    alto: libre / alto, vertical: true };
}

function prepararLineas(secciones) {
  secciones.forEach((sec) => {
    const lineas = sec.el.querySelectorAll('.linea-texto');
    lineas.forEach((linea, idx) => {
      linea.style.setProperty('--retardo', `${idx * 80}ms`);
    });
  });
}

function actualizarTemaDOM() {
  const invertido = tema.invertido !== (tema.progreso >= 0.5);
  if (invertido !== (raiz.dataset.tema === 'invertido')) {
    if (invertido) raiz.dataset.tema = 'invertido';
    else delete raiz.dataset.tema;
  }
  const claro = (fondoActual >= 0.5) !== invertido;
  const base = claro ? 'claro' : 'oscuro';
  if (raiz.dataset.base === base) return;
  raiz.dataset.base = base;
  const fondo = claro ? '#f4f4f2' : '#050505';
  raiz.style.setProperty('--fondo', fondo);
  raiz.style.setProperty('--tinta', claro ? '#050505' : '#f4f4f2');
  raiz.style.setProperty('--tinta-suave', claro ? '#4a4a47' : '#a6a6a2');
  raiz.style.colorScheme = claro ? 'light' : 'dark';
  metaTema?.setAttribute('content', fondo);
}

function actualizarTramo(id, fondo) {
  fondoActual = fondo;
  actualizarTemaDOM();
  if (raiz.dataset.tramo === id) return;
  raiz.dataset.tramo = id;
  document.dispatchEvent(new CustomEvent('tramo', { detail: { id } }));
}

function activarSin3D(secciones) {
  raiz.classList.remove('con-3d');
  raiz.classList.add('sin-3d');
  if (sentidoTema > 0) tema.invertido = !tema.invertido;
  sentidoTema = 0;
  tema.progreso = 0;

  function detectar() {
    const centro = window.innerHeight / 2;
    const visible = secciones.find((s) => s.el.getBoundingClientRect().bottom > centro);
    if (visible) actualizarTramo(visible.id, visible.fondo);
  }
  let observador;
  function observarCentro() {
    observador?.disconnect();
    const margen = Math.max(0, Math.floor(window.innerHeight / 2) - 1);
    observador = new IntersectionObserver(detectar, { rootMargin: `-${margen}px 0px` });
    secciones.forEach((s) => observador.observe(s.el));
    detectar();
  }
  observarCentro();
  window.addEventListener('resize', observarCentro);
}

async function iniciar() {
  configurarMarca();

  mqlReducido.addEventListener('change', () => {
    window.location.reload();
  });

  const secciones = TRAMOS
    .map((cfg) => {
      const el = document.getElementById(cfg.id);
      return el ? { ...cfg, el, top: 0, alto: 0 } : null;
    })
    .filter(Boolean);

  let nube = null;
  document.addEventListener('cambiar-tema', ({ detail }) => {
    if (!nube || mqlReducido.matches) {
      tema.invertido = !tema.invertido;
      actualizarTemaDOM();
      return;
    }
    if (!sentidoTema) {
      tema.x = detail.x;
      tema.y = detail.y;
    }
    sentidoTema = sentidoTema ? -sentidoTema : 1;
    pedirCuadro();
  });

  const canvas = document.getElementById('escena');
  if (!canvas || mqlReducido.matches || !soportaWebGL() || !secciones.length) {
    activarSin3D(secciones);
    return;
  }

  raiz.classList.add('con-3d');
  actualizarTramo('inicio', 0);
  prepararLineas(secciones);

  let Nube;
  try {
    ({ Nube } = await import('./nube.js'));
  } catch {
    activarSin3D(secciones);
    return;
  }

  let anchoActual = window.innerWidth;
  let altoActual = window.innerHeight;
  let scrollObjetivo = window.scrollY;
  let scrollSuave = window.scrollY;
  let ultimoMs = 0;
  let rafId = 0;
  let orientacionTimer = 0;
  let observadorContacto;
  let ajusteOrbe = 0;
  let opacidadOrbe = 1;

  function limpiarTodo() {
    observadorContacto?.disconnect();
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    if (orientacionTimer) {
      clearTimeout(orientacionTimer);
      orientacionTimer = 0;
    }
    window.removeEventListener('scroll', onScroll);
    window.removeEventListener('resize', onResize);
    window.removeEventListener('orientationchange', onOrientationChange);
    document.removeEventListener('visibilitychange', onVisibilityChange);

    if (nube) {
      nube.destruir();
      nube = null;
    }
    activarSin3D(secciones);
  }

  nube = new Nube(canvas, {
    alPerderContexto: limpiarTodo,
  });

  try {
    nube.iniciar({
      puntos: PUNTOS_FORMAS,
      modelos: MODELOS,
    });
  } catch {
    limpiarTodo();
    return;
  }

  function medirContacto(zona) {
    const titulo = contacto.el.querySelector('.zona-texto');
    const libre = titulo.getBoundingClientRect().top - contacto.el.getBoundingClientRect().top;
    contacto.alto = contacto.el.offsetHeight;
    ajusteOrbe = 0;
    opacidadOrbe = 1;
    if (!zona.vertical) return;

    // El panel define el espacio disponible, incluso si la sección crece.
    const diametro = Math.min(zona.ancho * anchoActual, zona.alto * altoActual);
    const centro = Math.max(diametro * 0.46, libre / 2);
    ajusteOrbe = centro - zona.y * altoActual;
    opacidadOrbe = libre < 120 ? 0.24 : 1;
  }

  function medirSecciones() {
    if (!nube) return;
    anchoActual = window.innerWidth;
    altoActual = window.innerHeight;
    for (let i = 0; i < secciones.length; i++) {
      const s = secciones[i];
      s.top = s.el.offsetTop;
      s.alto = s.el.offsetHeight;
      const texto = s.el.querySelector('.zona-texto, .prueba-texto');
      const caja = texto.getBoundingClientRect();
      const rango = document.createRange();
      let ancho = 0;
      for (const linea of texto.querySelectorAll('.linea-texto, .bajada-tramo, .enlace-prueba')) {
        rango.selectNodeContents(linea);
        ancho = Math.max(ancho, rango.getBoundingClientRect().width);
      }
      s.texto = {
        elemento: texto,
        x: caja.left,
        ancho: ancho || caja.width,
        y: caja.top - (texto.closest('.tramo-fijo') || s.el).getBoundingClientRect().top,
        alto: caja.height,
      };
    }
    const zona = obtenerZona(anchoActual, altoActual);
    medirContacto(zona);
    nube.redimensionar(anchoActual, altoActual, zona);
  }

  function calcularEstadoScroll(y) {
    const vh = Math.max(1, altoActual);

    let idx = 0;
    for (let i = 0; i < secciones.length; i++) {
      if (y >= secciones[i].top - vh) {
        idx = i;
      }
    }

    const actual = secciones[idx];
    const previo = secciones[Math.max(0, idx - 1)];

    const iniEntrada = actual.top - vh;
    const finEntrada = actual.top;
    const enEntrada = idx > 0 && y < finEntrada;

    let formaA = actual.forma;
    let formaB = actual.forma;
    let mezcla = actual.forma === 'orbe' ? 0 : 1;
    let solidez = actual.solidez;
    let fondo = actual.fondo;

    if (actual.id === 'real') {
      formaA = 'llave';
      formaB = 'llave';
      mezcla = 1;
      if (enEntrada) {
        const tEnt = limitar((y - iniEntrada) / Math.max(1, finEntrada - iniEntrada));
        solidez = suavizarPaso(tEnt) * 0.72;
        fondo = 0;
      } else {
        const recorridoFijo = Math.max(1, actual.alto - vh);
        const pFijo = limitar((y - actual.top) / recorridoFijo);
        solidez = mezclar(0.72, 1, suavizarPaso(pFijo / 0.08));
        fondo = suavizarPaso((pFijo - 0.10) / 0.20);
      }
    } else if (actual.id === 'prueba') {
      if (enEntrada) {
        // Mientras #prueba sube, #real sigue visible arriba: mantener la llave sólida
        formaA = 'llave';
        formaB = 'llave';
        mezcla = 1;
        solidez = 1;
        fondo = 1;
      } else {
        // El encuadre de la llave ya salió de la ventana.
        formaA = 'orbe';
        formaB = 'orbe';
        mezcla = 0;
        solidez = 0;
        fondo = 1;
      }
    } else if (enEntrada) {
      const tEnt = limitar((y - iniEntrada) / Math.max(1, finEntrada - iniEntrada));
      const sEnt = suavizarPaso(tEnt);
      formaA = previo.forma;
      formaB = actual.forma;
      mezcla = formaA === formaB ? (formaA === 'orbe' ? 0 : 1) : sEnt * 0.55;
      solidez = mezclar(previo.solidez, actual.solidez, sEnt * 0.4);
      fondo = mezclar(previo.fondo, actual.fondo, sEnt * 0.4);
    } else {
      const recorridoFijo = Math.max(1, actual.alto - vh);
      const pFijo = limitar((y - actual.top) / recorridoFijo);

      if (idx > 0 && previo.forma !== actual.forma) {
        formaA = previo.forma;
        formaB = actual.forma;
        const tFinMorf = limitar(pFijo / Math.max(0.05, actual.mesetaIni));
        mezcla = 0.55 + 0.45 * suavizarPaso(tFinMorf);
      } else {
        formaA = actual.forma;
        formaB = actual.forma;
        mezcla = actual.forma === 'orbe' ? 0 : 1;
      }

      if (idx > 0) {
        const tSol = limitar(pFijo / Math.max(0.05, actual.mesetaIni));
        const sSol = suavizarPaso(tSol);
        solidez = mezclar(mezclar(previo.solidez, actual.solidez, 0.4), actual.solidez, sSol);
        fondo = mezclar(mezclar(previo.fondo, actual.fondo, 0.4), actual.fondo, sSol);
      }
    }

    const cruceFondo = fondo > 0.12 && fondo < 0.88;
    let idVisible = actual.id;
    for (let i = 0; i < secciones.length; i++) {
      const s = secciones[i];
      if (s.id === 'prueba') {
        const enVista = y + vh * 0.72 >= s.top && y <= s.top + s.alto;
        s.el.classList.toggle('esta-activo', enVista);
        if (enVista) {
          s.el.classList.add('esta-revelada');
          idVisible = s.id;
        }
        continue;
      }

      const recorridoFijo = Math.max(1, s.alto - vh);
      const p = (y - s.top) / recorridoFijo;
      const visibleReal = s.id === 'real' && p >= s.mesetaIni && y <= s.top + s.alto;
      const visibleForma = i > 0 && i < secciones.length - 1 && s.id !== 'real' &&
        y >= s.top - vh * 0.3 && y <= s.top + (s.alto - vh) + vh * 0.35;
      const visibleInicio = i === 0 && y < s.top + s.alto - vh * 0.65;
      const visibleFin = i === secciones.length - 1 && y >= s.top - vh * 0.25;
      const activo = !cruceFondo && (visibleInicio || visibleFin || visibleForma || visibleReal);
      s.el.classList.toggle('esta-activo', activo);
      if (activo) idVisible = s.id;
    }

    return {
      formaA,
      formaB,
      mezcla,
      solidez,
      fondo,
      idVisible,
    };
  }

  const prueba = secciones.find((s) => s.id === 'prueba');
  const contacto = secciones.find((s) => s.id === 'contacto');

  // Con el scroll real (no el suavizado) para que objeto y contenido se muevan juntos
  function acompanarContenido() {
    const y = window.scrollY;
    const subida = limitar(y - (prueba.top - altoActual), 0, altoActual);
    const porEntrar = limitar(contacto.top - y, -altoActual, altoActual);
    const enContacto = y >= prueba.top && y > contacto.top - altoActual;
    const tramo = enContacto ? contacto : secciones.find(s => s.id === raiz.dataset.tramo);
    const texto = tramo.texto;
    const d = tramo.top - y;
    const arriba = d - limitar(d, altoActual - tramo.alto, 0);
    if (anchoActual >= 1024) texto.x = texto.elemento.getBoundingClientRect().left;
    const desplazamiento = enContacto ? porEntrar + ajusteOrbe : -subida;
    const yTexto = texto.y + (enContacto || tramo === prueba ? d : arriba);
    nube.desplazar(desplazamiento, enContacto ? opacidadOrbe : 1, texto, yTexto);
  }

  function aplicar() {
    const estado = calcularEstadoScroll(scrollSuave);
    const avance = limitar(scrollSuave / Math.max(1, contacto.top + contacto.alto - altoActual));
    nube.progreso({ ...estado, tema, avance, tactil: mqlTactil.matches });
    actualizarTramo(estado.idVisible, estado.fondo);
    acompanarContenido();
  }

  function cuadro(ms) {
    rafId = 0;
    if (document.hidden || !nube) return;

    const dt = ultimoMs ? Math.min(0.08, (ms - ultimoMs) * 0.001) : 0.016;
    ultimoMs = ms;

    const factor = 1 - Math.exp(-9 * dt);
    scrollSuave += (scrollObjetivo - scrollSuave) * factor;

    if (sentidoTema) {
      tema.progreso = limitar(tema.progreso + sentidoTema * dt / 1.2);
      if (tema.progreso === 0 || tema.progreso === 1) {
        if (tema.progreso === 1) tema.invertido = !tema.invertido;
        tema.progreso = 0;
        sentidoTema = 0;
      }
    }
    if (Math.abs(scrollObjetivo - scrollSuave) <= 0.25) scrollSuave = scrollObjetivo;
    if (sentidoTema || scrollObjetivo !== scrollSuave) rafId = requestAnimationFrame(cuadro);
    aplicar();
  }

  function pedirCuadro() {
    if (!rafId && !document.hidden && nube) {
      ultimoMs = 0;
      rafId = requestAnimationFrame(cuadro);
    }
  }

  function onScroll() {
    scrollObjetivo = window.scrollY;
    const cruzaPrueba = (scrollObjetivo >= prueba.top) !== (scrollSuave >= prueba.top);
    if (Math.abs(scrollObjetivo - scrollSuave) > altoActual * 1.6) {
      scrollSuave = scrollObjetivo;
      aplicar();
    } else if (cruzaPrueba) {
      // Cambiar la figura y el encuadre juntos al cruzar #prueba.
      scrollSuave = scrollObjetivo >= prueba.top ? prueba.top : prueba.top - 1;
      aplicar();
    } else {
      acompanarContenido();
    }
    pedirCuadro();
  }

  function onResize() {
    medirSecciones();
    pedirCuadro();
  }

  function onOrientationChange() {
    if (orientacionTimer) clearTimeout(orientacionTimer);
    orientacionTimer = setTimeout(() => {
      orientacionTimer = 0;
      medirSecciones();
      pedirCuadro();
    }, 120);
  }

  function onVisibilityChange() {
    if (document.hidden) {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      ultimoMs = 0;
    } else {
      pedirCuadro();
    }
  }

  medirSecciones();
  aplicar();
  observadorContacto = new ResizeObserver(onResize);
  observadorContacto.observe(contacto.el.querySelector('.panel'));
  document.fonts.ready.then(() => { medirSecciones(); pedirCuadro(); });

  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onResize, { passive: true });
  window.addEventListener('orientationchange', onOrientationChange, { passive: true });
  document.addEventListener('visibilitychange', onVisibilityChange);
}

iniciar();
