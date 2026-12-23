const MARCA = 'Tu marca';
const WHATSAPP = '';
const MENSAJE = 'Hola, te quiero contar mi idea';

// Arreglo de tramos del recorrido
const TRAMOS = [
  {
    id: 'inicio',
    forma: 'orbe',
    solidez: 0,
    fondo: 0,
    mesetaIni: 0,
    mesetaFin: 0.85,
  },
  {
    id: 'formas',
    forma: 'tijera',
    solidez: 0,
    fondo: 0,
    mesetaIni: 0.22,
    mesetaFin: 0.80,
  },
  {
    id: 'forma-pan',
    forma: 'pan',
    solidez: 0,
    fondo: 0,
    mesetaIni: 0.22,
    mesetaFin: 0.80,
  },
  {
    id: 'forma-llave',
    forma: 'llave',
    solidez: 0,
    fondo: 0,
    mesetaIni: 0.22,
    mesetaFin: 0.80,
  },
  {
    id: 'real',
    forma: 'llave',
    solidez: 1,
    fondo: 1,
    mesetaIni: 0.28,
    mesetaFin: 0.86,
  },
  {
    id: 'prueba',
    forma: 'orbe',
    solidez: 0,
    fondo: 1,
    mesetaIni: 0,
    mesetaFin: 1,
  },
  {
    id: 'contacto',
    forma: 'orbe',
    solidez: 0,
    fondo: 1,
    mesetaIni: 0,
    mesetaFin: 1,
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
const mqlTactil = window.matchMedia('(pointer: coarse)');

function configurarMarcaYWhatsApp() {
  document.title = MARCA;
  const marcaEl = document.querySelector('.marca');
  if (marcaEl) {
    marcaEl.textContent = MARCA;
  }

  const enlace = document.getElementById('boton-whatsapp');
  if (!enlace) return;
  const numero = WHATSAPP.replace(/\D/g, '');
  const texto = encodeURIComponent(MENSAJE);
  enlace.href = numero ? `https://wa.me/${numero}?text=${texto}` : `https://wa.me/?text=${texto}`;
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

function limpiarEstilosLinea() {
  raiz.style.removeProperty('--fondo');
  raiz.style.removeProperty('--tinta');
  raiz.style.removeProperty('--tinta-suave');
  raiz.style.removeProperty('color-scheme');

  const metaTema = document.querySelector('meta[name="theme-color"]');
  if (metaTema) {
    metaTema.setAttribute('content', '#050505');
  }
}

function activarSin3D() {
  raiz.classList.remove('con-3d');
  raiz.classList.add('sin-3d');
  limpiarEstilosLinea();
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
  if (alto <= 500 && ancho > alto) {
    return { x: 0.72, y: 0.52, ancho: 0.44, alto: 0.78 };
  }
  if (ancho >= 1024) {
    return { x: 0.72, y: 0.5, ancho: 0.44, alto: 0.8 };
  }
  const arriba = document.querySelector('.cabecera').offsetHeight;
  const textos = [...document.querySelectorAll('.tramo-fijo .zona-texto')];
  const margen = parseFloat(getComputedStyle(textos[0].parentElement).paddingBottom);
  const libre = alto - margen - Math.max(...textos.map((t) => t.offsetHeight)) - arriba - 16;
  return { x: 0.5, y: (arriba + libre / 2) / alto, ancho: ancho >= 640 ? 0.82 : 1.02, alto: libre / alto };
}

function prepararLineas(secciones) {
  secciones.forEach((sec) => {
    const lineas = sec.el.querySelectorAll('.linea-texto');
    lineas.forEach((linea, idx) => {
      linea.style.setProperty('--retardo', `${idx * 80}ms`);
    });
  });
}

function actualizarTemaDOM(fondoT) {
  const r = Math.round(mezclar(5, 244, fondoT));
  const g = Math.round(mezclar(5, 244, fondoT));
  const b = Math.round(mezclar(5, 242, fondoT));
  const colorFondo = `rgb(${r}, ${g}, ${b})`;

  raiz.style.setProperty('--fondo', colorFondo);

  if (fondoT >= 0.5) {
    raiz.style.setProperty('--tinta', '#050505');
    raiz.style.setProperty('--tinta-suave', '#4a4a47');
    raiz.style.colorScheme = 'light';
  } else {
    raiz.style.setProperty('--tinta', '#f4f4f2');
    raiz.style.setProperty('--tinta-suave', '#a6a6a2');
    raiz.style.colorScheme = 'dark';
  }

  const metaTema = document.querySelector('meta[name="theme-color"]');
  if (metaTema) {
    metaTema.setAttribute('content', fondoT >= 0.5 ? '#f4f4f2' : '#050505');
  }
}

async function iniciar() {
  configurarMarcaYWhatsApp();

  mqlReducido.addEventListener('change', () => {
    window.location.reload();
  });

  const canvas = document.getElementById('escena');
  if (!canvas || mqlReducido.matches || !soportaWebGL()) {
    activarSin3D();
    return;
  }

  raiz.classList.add('con-3d');

  const secciones = TRAMOS
    .map((cfg) => {
      const el = document.getElementById(cfg.id);
      return el ? { ...cfg, el, top: 0, alto: 0 } : null;
    })
    .filter(Boolean);

  if (secciones.length === 0) {
    activarSin3D();
    return;
  }

  prepararLineas(secciones);

  let Nube;
  try {
    ({ Nube } = await import('./nube.js'));
  } catch {
    activarSin3D();
    return;
  }

  let anchoActual = window.innerWidth;
  let altoActual = window.innerHeight;
  let scrollObjetivo = window.scrollY;
  let scrollSuave = window.scrollY;
  let ultimoMs = 0;
  let rafId = 0;
  let orientacionTimer = 0;
  let nube = null;

  function limpiarTodo() {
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
    activarSin3D();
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

  function medirSecciones() {
    if (!nube) return;
    anchoActual = window.innerWidth;
    altoActual = window.innerHeight;
    for (let i = 0; i < secciones.length; i++) {
      const s = secciones[i];
      s.top = s.el.offsetTop;
      s.alto = s.el.offsetHeight;
    }
    nube.redimensionar(anchoActual, altoActual, obtenerZona(anchoActual, altoActual));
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
        fondo = suavizarPaso((pFijo - 0.16) / 0.08);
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
        // #prueba tapa por completo el canvas: ya puede cambiar a orbe sin verse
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
    for (let i = 0; i < secciones.length; i++) {
      const s = secciones[i];
      if (s.id === 'prueba') {
        const enVista = y + vh * 0.72 >= s.top && y <= s.top + s.alto;
        s.el.classList.toggle('esta-activo', enVista);
        if (enVista) {
          s.el.classList.add('esta-revelada');
        }
        continue;
      }

      const recorridoFijo = Math.max(1, s.alto - vh);
      const p = (y - s.top) / recorridoFijo;
      const dentroMeseta = p >= s.mesetaIni && p <= s.mesetaFin;
      const visibleInicio = i === 0 && y < s.top + s.alto - vh * 0.65;
      const visibleFin = i === secciones.length - 1 && y >= s.top - vh * 0.25;
      const activo = !cruceFondo && (visibleInicio || visibleFin || (p >= 0 && dentroMeseta));
      s.el.classList.toggle('esta-activo', activo);
    }

    return {
      formaA,
      formaB,
      mezcla,
      solidez,
      fondo,
    };
  }

  const prueba = secciones.find((s) => s.id === 'prueba');
  const contacto = secciones.find((s) => s.id === 'contacto');

  // Con el scroll real (no el suavizado) para que objeto y contenido se muevan juntos
  function acompanarContenido() {
    const y = window.scrollY;
    const subida = limitar(y - (prueba.top - altoActual), 0, altoActual);
    const porEntrar = limitar(contacto.top - y, 0, altoActual);
    const enContacto = y > contacto.top - altoActual;
    nube.desplazar(enContacto ? porEntrar : -subida);
    nube.pausar(y >= prueba.top && !enContacto);
  }

  function aplicar() {
    const estado = calcularEstadoScroll(scrollSuave);
    nube.progreso(estado);
    actualizarTemaDOM(estado.fondo);
    acompanarContenido();
  }

  function cuadro(ms) {
    rafId = 0;
    if (document.hidden || !nube) return;

    const dt = ultimoMs ? Math.min(0.08, (ms - ultimoMs) * 0.001) : 0.016;
    ultimoMs = ms;

    const factor = 1 - Math.exp(-9 * dt);
    scrollSuave += (scrollObjetivo - scrollSuave) * factor;

    // El suavizado nunca queda del otro lado de #prueba: ahí cambia la figura
    scrollSuave = scrollObjetivo >= prueba.top
      ? Math.max(scrollSuave, prueba.top)
      : Math.min(scrollSuave, prueba.top - 1);

    if (Math.abs(scrollObjetivo - scrollSuave) > 0.25) {
      rafId = requestAnimationFrame(cuadro);
    } else {
      scrollSuave = scrollObjetivo;
    }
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
    if (nube) acompanarContenido();
    if (Math.abs(scrollObjetivo - scrollSuave) > altoActual * 1.6) {
      scrollSuave = scrollObjetivo;
    }
    pedirCuadro();
  }

  function onResize() {
    const nuevoAncho = window.innerWidth;
    const nuevoAlto = window.innerHeight;
    if (nuevoAncho === anchoActual && (mqlTactil.matches || Math.abs(nuevoAlto - altoActual) < 130)) {
      return;
    }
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
  document.fonts.ready.then(() => { medirSecciones(); pedirCuadro(); });

  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onResize, { passive: true });
  window.addEventListener('orientationchange', onOrientationChange, { passive: true });
  document.addEventListener('visibilitychange', onVisibilityChange);
}

iniciar();
