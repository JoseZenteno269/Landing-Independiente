const raiz = document.documentElement;
const barra = document.querySelector('.barra');
const enlaces = [...barra.querySelectorAll('a')];
const expandir = barra.querySelector('.expandir');
const tema = barra.querySelector('.tema');
const reducido = window.matchMedia('(prefers-reduced-motion: reduce)');
const escritorio = window.matchMedia('(min-width: 1024px) and (min-height: 501px)');

function marcarTramo(id) {
  const destino = id === 'real' ? 'forma-llave' : id;
  const indice = enlaces.findIndex(enlace => enlace.hash === '#' + destino);
  if (indice < 0) return;

  barra.querySelector('[aria-current]')?.removeAttribute('aria-current');
  enlaces[indice].setAttribute('aria-current', 'location');
  barra.style.setProperty('--indice', indice);
}

function abrirMenu(abierto) {
  raiz.toggleAttribute('data-menu-abierto', abierto);
  expandir.setAttribute('aria-expanded', abierto);
  expandir.setAttribute('aria-label', abierto ? 'Cerrar menú' : 'Expandir menú');
}

function sincronizarTema() {
  tema.setAttribute('aria-pressed', raiz.dataset.tema === 'invertido');
}

document.addEventListener('tramo', evento => marcarTramo(evento.detail.id));
marcarTramo(raiz.dataset.tramo);
sincronizarTema();
new MutationObserver(sincronizarTema).observe(raiz, {
  attributes: true,
  attributeFilter: ['data-tema'],
});

expandir.hidden = false;
tema.hidden = false;
expandir.addEventListener('click', () => abrirMenu(expandir.getAttribute('aria-expanded') !== 'true'));
escritorio.addEventListener('change', () => abrirMenu(false));

document.addEventListener('click', evento => {
  if (raiz.hasAttribute('data-menu-abierto') && !barra.contains(evento.target)) abrirMenu(false);
});

document.addEventListener('keydown', evento => {
  if (evento.key !== 'Escape' || expandir.getAttribute('aria-expanded') !== 'true') return;
  abrirMenu(false);
  expandir.focus({ preventScroll: true });
});

tema.addEventListener('click', () => {
  abrirMenu(false);
  const { left, top, width, height } = tema.getBoundingClientRect();
  document.dispatchEvent(new CustomEvent('cambiar-tema', {
    detail: { x: left + width / 2, y: top + height / 2 },
  }));
});

for (const enlace of enlaces) {
  const destino = document.getElementById(enlace.hash.slice(1));
  destino.tabIndex = -1;
  enlace.addEventListener('click', evento => {
    if (evento.ctrlKey || evento.metaKey || evento.shiftKey || evento.altKey) return;
    evento.preventDefault();
    abrirMenu(false);

    const { top, height } = destino.getBoundingClientRect();
    const forma = raiz.classList.contains('con-3d') && destino.classList.contains('tramo--forma');
    const distancia = top + (forma ? 0.35 * (height - innerHeight) : 0);
    const inmediato = reducido.matches || Math.abs(distancia) > 3 * innerHeight;

    destino.focus({ preventScroll: true });
    window.scrollBy({ top: distancia, behavior: inmediato ? 'instant' : 'smooth' });
  });
}
