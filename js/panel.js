import { WHATSAPP, MENSAJE } from './datos.js';
import { resolvePreset, MODE_FRAMES, paintFrame, STATE_TO_MODE } from '../vendor/thinking-orbs/engine.js';

const raiz = document.documentElement;
const panel = document.querySelector('.panel');
const progreso = panel.querySelector('.progreso');
const frase = panel.querySelector('#frase');
const enlace = panel.querySelector('#boton-whatsapp');
const numero = WHATSAPP.replace(/\D/g, '');
const reducido = window.matchMedia('(prefers-reduced-motion: reduce)');

const canvas = panel.querySelector('canvas');
const contexto = canvas.getContext('2d');
let visible = false;
let estado = 'breathing';
let cuadro = 0;
let tintura;

function dibujar(tiempo) {
  const { speed, opts } = resolvePreset(estado, 64);
  const imagen = MODE_FRAMES[STATE_TO_MODE[estado]](64, tiempo * speed, opts);
  const escala = canvas.width / 64;
  contexto.setTransform(escala, 0, 0, escala, 0, 0);
  contexto.clearRect(0, 0, 64, 64);
  paintFrame(contexto, imagen, tintura.r > 127, tintura);
}

function animar(tiempo) {
  dibujar(tiempo / 1000);
  cuadro = requestAnimationFrame(animar);
}

function sincronizarOrbe() {
  cancelAnimationFrame(cuadro);
  if (!contexto || (!visible && !reducido.matches) || document.hidden || estado === 'completo') return;

  const ancho = Math.round(canvas.getBoundingClientRect().width * window.devicePixelRatio);
  if (canvas.width !== ancho) canvas.width = canvas.height = ancho;
  const [r, g, b] = getComputedStyle(panel).color.match(/\d+/g).map(Number);
  tintura = { r, g, b };

  if (reducido.matches) dibujar(0);
  else cuadro = requestAnimationFrame(animar);
}

function actualizarPanel() {
  const opcion = panel.querySelector('input:checked')?.value;
  const texto = frase.value.trim();
  const letras = texto.match(/\p{L}/gu)?.length || 0;
  const pasos = Number(Boolean(opcion)) + Number(letras >= 3);

  let mensaje = MENSAJE.trim();
  if (opcion) mensaje += '. Necesito: ' + opcion + '.';
  if (texto) mensaje += ' ' + texto;
  enlace.href = 'https://wa.me/' + numero + '?text=' + encodeURIComponent(mensaje);

  progreso.setAttribute('aria-valuenow', pasos * 50);
  const siguiente = pasos === 2 ? 'completo' : opcion || texto ? 'solving' : 'breathing';
  if (estado !== siguiente) {
    estado = siguiente;
    sincronizarOrbe();
  }
}

panel.querySelectorAll('[hidden]').forEach(elemento => { elemento.hidden = false; });
panel.addEventListener('input', actualizarPanel);
frase.addEventListener('keydown', evento => {
  if (evento.key !== 'Enter' || evento.isComposing || evento.repeat) return;
  evento.preventDefault();
  enlace.click();
});
actualizarPanel();
if (reducido.matches) sincronizarOrbe();

new IntersectionObserver(([entrada]) => {
  visible = entrada.isIntersecting;
  sincronizarOrbe();
}).observe(progreso);

new MutationObserver(sincronizarOrbe).observe(raiz, {
  attributes: true,
  attributeFilter: ['data-base', 'data-tema'],
});
document.addEventListener('visibilitychange', sincronizarOrbe);
reducido.addEventListener('change', sincronizarOrbe);
window.addEventListener('resize', sincronizarOrbe);
