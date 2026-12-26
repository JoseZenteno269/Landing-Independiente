import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Fondo, GLSL_TINTA } from './fondo.js';

const MAX_PUNTOS = 40000;
const RADIO_OBJETO = 1.15;
const FOV_GRADOS = 38;
const COLOR_CLARO = new THREE.Color('#f4f4f2');
const TINTES_FORMA = {
  orbe: COLOR_CLARO,
  tijera: new THREE.Color('#dce6f2'),
  pan: new THREE.Color('#f2d4a2'),
  llave: new THREE.Color('#e6e6e2'),
};

const GLSL_REVELADO = /* glsl */ `
  float hash31(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }

  float ruido3D(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(
        mix(hash31(i + vec3(0.0, 0.0, 0.0)), hash31(i + vec3(1.0, 0.0, 0.0)), f.x),
        mix(hash31(i + vec3(0.0, 1.0, 0.0)), hash31(i + vec3(1.0, 1.0, 0.0)), f.x),
        f.y
      ),
      mix(
        mix(hash31(i + vec3(0.0, 0.0, 1.0)), hash31(i + vec3(1.0, 0.0, 1.0)), f.x),
        mix(hash31(i + vec3(0.0, 1.0, 1.0)), hash31(i + vec3(1.0, 1.0, 1.0)), f.x),
        f.y
      ),
      f.z
    );
  }

  vec2 calcularRevelado(vec3 p, float solidez, vec4 foco, vec3 vistaDir) {
    float revBarrido = 0.0;
    float luzBarrido = 0.0;
    if (solidez >= 0.999) {
      revBarrido = 1.0;
    } else if (solidez > 0.001) {
      float diag = (p.x + p.y) * 0.5;
      float ruidoFrente = (ruido3D(p * 4.2) - 0.5) * 0.22;
      float frente = mix(-1.55, 1.55, solidez);
      float distBarrido = frente - (diag + ruidoFrente);
      revBarrido = smoothstep(-0.025, 0.025, distBarrido);
      float bordeActivo = smoothstep(0.0, 0.06, solidez) * (1.0 - smoothstep(0.94, 1.0, solidez));
      float lineaBarrido = exp(-pow(distBarrido / 0.016, 2.0));
      float haloBarrido = exp(-pow(distBarrido / 0.045, 2.0)) * 0.25;
      luzBarrido = (lineaBarrido + haloBarrido) * bordeActivo;
    }

    float revFoco = 0.0;
    float luzFoco = 0.0;
    if (foco.w > 0.001) {
      vec3 delta = p - foco.xyz;
      vec3 perp = delta - vistaDir * dot(delta, vistaDir);
      float distPerp = length(perp);
      float ruidoFoco = (ruido3D(p * 3.8) - 0.5) * 0.012;
      float distFoco = foco.w - (distPerp + ruidoFoco);
      revFoco = smoothstep(-0.012, 0.012, distFoco);
      float focoActivo = smoothstep(0.0, 0.08, foco.w);
      float lineaFoco = exp(-pow((distFoco - 0.009) / 0.007, 2.0)) * 2.4;
      float haloFoco = exp(-pow(distFoco / 0.03, 2.0)) * 0.12;
      luzFoco = (lineaFoco + haloFoco) * focoActivo;
    }

    float rev = max(revBarrido, revFoco);
    float luzBorde = max(luzBarrido * (1.0 - revFoco), luzFoco * (1.0 - revBarrido));
    return vec2(rev, luzBorde);
  }
`;

const VERTEX_PUNTOS = /* glsl */ `
  attribute vec3 aPosB;
  attribute vec3 aSemilla;

  uniform float uMezcla;
  uniform float uTiempo;
  uniform float uTamano;
  uniform float uDpr;
  uniform float uDistCamara;
  uniform float uSolidez;
  uniform float uEsOrbeA;
  uniform float uEsOrbeB;
  uniform vec4 uFoco;
  uniform vec3 uVistaDir;

  varying float vProfundidad;
  varying float vVis;
  varying float vBrillo;
  varying float vContorno;
  varying float vNube;

  ${GLSL_REVELADO}

  vec3 rotarY(vec3 p, float ang) {
    float c = cos(ang);
    float s = sin(ang);
    return vec3(p.x * c - p.z * s, p.y, p.x * s + p.z * c);
  }

  void main() {
    vec3 posA = position;

    // Ondas lentas y legibles sobre los paralelos del orbe cuando está activo
    float pesoOrbeA = uEsOrbeA * (1.0 - smoothstep(0.0, 0.35, uMezcla));
    float pesoOrbeB = uEsOrbeB * smoothstep(0.65, 1.0, uMezcla);
    float pesoOrbe = max(pesoOrbeA, pesoOrbeB) * (1.0 - uSolidez);
    if (pesoOrbe > 0.001) {
      float onda = sin(posA.y * 4.0 - uTiempo * 1.15 + atan(posA.z, posA.x) * 2.0);
      posA += normalize(posA + vec3(0.0001)) * onda * 0.036 * pesoOrbe;
    }

    // Transición escalonada por semilla con arco y remolino
    float retraso = aSemilla.x * 0.42;
    float t = clamp((uMezcla - retraso) / (1.0 - 0.42), 0.0, 1.0);
    float s = t * t * (3.0 - 2.0 * t);
    float arco = sin(s * 3.14159265);
    vNube = arco;

    vec3 pos = mix(posA, aPosB, s);
    float giro = arco * (aSemilla.y - 0.5) * 4.4;
    pos = rotarY(pos, giro);

    vec3 dirRadial = normalize(pos + vec3(0.0001, 0.0002, 0.0001));
    pos += dirRadial * arco * (0.24 + aSemilla.z * 0.34);
    pos.y += arco * (aSemilla.x - 0.5) * 0.32;

    // Misma función de revelado que la malla: dentro desaparecen, en el borde brillan
    vec2 revRes = calcularRevelado(pos, uSolidez, uFoco, uVistaDir);
    float puntoVis = 1.0 - revRes.x;
    vBrillo = revRes.y;

    // Contorno del orbe: más denso y brillante en los bordes, casi nada en el centro
    vec3 nVista = normalize(normalMatrix * normalize(pos + vec3(0.0001)));
    float contorno = 1.0 - abs(nVista.z);
    vContorno = contorno * pesoOrbe;
    float visOrbe = mix(1.0, smoothstep(0.08, 0.84, contorno), pesoOrbe);
    vVis = puntoVis * visOrbe;

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    float escalaOrbe = mix(1.0, 0.92, pesoOrbe);
    float escalaTam = (0.78 + 0.44 * aSemilla.z) * (uDistCamara / max(0.6, -mvPosition.z)) * escalaOrbe;
    gl_PointSize = clamp(uTamano * uDpr * escalaTam * puntoVis, 0.0, 24.0 * uDpr);

    vProfundidad = clamp((-mvPosition.z - (uDistCamara - 1.15)) / 2.3, 0.0, 1.0);
  }
`;

const FRAGMENT_PUNTOS = /* glsl */ `
  ${GLSL_TINTA}
  uniform vec3 uColor;
  uniform vec2 uOrbeContacto;

  varying float vProfundidad;
  varying float vVis;
  varying float vBrillo;
  varying float vContorno;
  varying float vNube;

  void main() {
    if (vVis <= 0.01) discard;

    float d = length(gl_PointCoord - 0.5);
    if (d > 0.5) discard;

    float borde = smoothstep(0.5, 0.10, d);
    float alfaProf = mix(0.98, 0.42, vProfundidad);
    alfaProf = mix(alfaProf, 0.92, vNube * 0.45);
    float brilloContorno = smoothstep(0.4, 0.95, vContorno) * 0.35;

    vec3 colClaro = mix(uColor, vec3(1.0), clamp(vBrillo * 0.45 + brilloContorno * 0.25, 0.0, 0.8));
    vec3 colOscuro = mix(vec3(0.08), vec3(0.52, 0.54, 0.56), clamp(vBrillo * 0.65, 0.0, 0.75));
    vec3 col = mix(colClaro, colOscuro, mascaraTinta(pixelVentana()));

    float alfa = clamp(borde * alfaProf * vVis * (1.0 + vBrillo * 0.45 + brilloContorno * 0.5), 0.0, 1.0);

    float trasTitulo = smoothstep(uOrbeContacto.y - 48.0, uOrbeContacto.y, pixelVentana().y);
    gl_FragColor = vec4(col, alfa * uOrbeContacto.x * (1.0 - 0.85 * trasTitulo));
  }
`;

function azarDeterminista(indice) {
  const n = Math.sin(indice * 127.1 + 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function generarOrbe(total) {
  const arreglo = new Float32Array(total * 3);
  const bandas = 36;
  const anguloDorado = Math.PI * (3 - Math.sqrt(5));

  for (let i = 0; i < total; i++) {
    const banda = i % bandas;
    const paso = Math.floor(i / bandas);
    const v = (banda + 0.5) / bandas;
    const phi = Math.acos(1 - 2 * v);
    const theta = paso * anguloDorado + banda * 0.41;

    const sinPhi = Math.sin(phi);
    const idx = i * 3;
    arreglo[idx] = sinPhi * Math.cos(theta);
    arreglo[idx + 1] = Math.cos(phi);
    arreglo[idx + 2] = sinPhi * Math.sin(theta);
  }

  return arreglo;
}

function generarSemillas(total) {
  const arreglo = new Float32Array(total * 3);
  for (let i = 0; i < total; i++) {
    const idx = i * 3;
    arreglo[idx] = azarDeterminista(i * 3 + 1);
    arreglo[idx + 1] = azarDeterminista(i * 3 + 2);
    arreglo[idx + 2] = azarDeterminista(i * 3 + 3);
  }
  return arreglo;
}

function puntosInicialesPorAncho(ancho) {
  if (ancho >= 1024) return 40000;
  if (ancho >= 640) return 20000;
  return 10000;
}

function dprMaximoPorAncho(ancho) {
  return ancho < 640 ? 1.5 : 2;
}

function normalizarAngulo(rad) {
  const dosPi = Math.PI * 2;
  return (((rad + Math.PI) % dosPi) + dosPi) % dosPi - Math.PI;
}

function crearTexturaSombra() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  const grad = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  grad.addColorStop(0.0, 'rgba(5, 5, 5, 0.34)');
  grad.addColorStop(0.35, 'rgba(5, 5, 5, 0.16)');
  grad.addColorStop(0.7, 'rgba(5, 5, 5, 0.04)');
  grad.addColorStop(1.0, 'rgba(5, 5, 5, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

// Estudio procedural: base oscura, softboxes en HDR y franjas negras que dibujan los biseles.
function crearEntornoEstudio(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = new THREE.Scene();
  const geo = new THREE.SphereGeometry(10, 64, 48);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
      varying vec3 vDir;
      float franja(float a, float centro, float ancho) {
        float d = abs(mod(a - centro + 3.14159265, 6.2831853) - 3.14159265);
        return 1.0 - smoothstep(ancho * 0.6, ancho, d);
      }
      void main() {
        vec3 d = normalize(vDir);
        float a = atan(d.x, d.z); // 0 = detrás de la cámara
        float col = mix(0.03, 0.2, smoothstep(-0.55, 0.05, d.y));
        col = mix(col, 0.55, smoothstep(0.2, 0.85, d.y));
        float alto = smoothstep(-0.4, -0.15, d.y) * (1.0 - smoothstep(0.7, 0.9, d.y));
        col += alto * (franja(a, -0.8, 0.36) * 2.8 + franja(a, 0.95, 0.24) * 2.0
          + franja(a, 0.12, 0.3) * 0.55 + franja(a, 2.35, 0.45) * 1.4 + franja(a, -2.35, 0.45) * 0.9);
        col *= 1.0 - 0.92 * max(franja(a, -0.34, 0.13), max(franja(a, 0.54, 0.15),
          max(franja(a, 1.55, 0.3), franja(a, -1.5, 0.3))));
        col += smoothstep(0.8, 0.95, d.y) * 1.8;
        col *= 1.0 - 0.8 * exp(-pow((d.y + 0.14) / 0.07, 2.0));
        col += (1.0 - smoothstep(-0.95, -0.7, d.y)) * 0.45;
        gl_FragColor = vec4(vec3(col), 1.0);
      }
    `,
  });
  env.add(new THREE.Mesh(geo, mat));

  const rt = pmrem.fromScene(env, 0.02);
  geo.dispose();
  mat.dispose();
  pmrem.dispose();
  return rt.texture;
}

export class Nube {
  constructor(canvas, opciones = {}) {
    this.canvas = canvas;
    this.alPerderContexto = opciones.alPerderContexto || null;

    this.renderer = null;
    this.escena = null;
    this.camara = null;
    this.grupoPrincipal = null;
    this.puntosMesh = null;
    this.geometriaPuntos = null;
    this.materialPuntos = null;
    this.sombraMesh = null;
    this.sombraTextura = null;

    this.formas = new Map();
    this.modelos = new Map();
    this.formaCargadaA = 'orbe';
    this.formaCargadaB = 'orbe';

    this.uDisolver = { value: 0 };
    this.uFoco = { value: new THREE.Vector4(0, 0, 0, 0) };
    this.uVistaDir = { value: new THREE.Vector3(0, 0, 1) };

    this.puntosActivos = puntosInicialesPorAncho(window.innerWidth);
    this.dpr = Math.min(window.devicePixelRatio || 1, dprMaximoPorAncho(window.innerWidth));
    this.escalonesBajados = 0;
    this.cuadrosDescartados = 0;
    this.ventanasCalidad = 0;
    this.acumMs = 0;
    this.conteoCuadros = 0;

    this.estado = {
      formaA: 'orbe',
      formaB: 'orbe',
      mezcla: 0,
      solidez: 0,
      fondo: 0,
      tema: { x: 0, y: 0, progreso: 0, invertido: false },
    };

    this.zona = { x: 0.72, y: 0.5, ancho: 0.44, alto: 0.8 };
    this.tiempo = 0;
    this.ultimoMs = 0;
    this.rafId = 0;
    this.destruido = false;
    this.contextoPerdido = false;
    this.fondo = new Fondo();

    this.rotY = 0;
    this.rotX = 0;

    // Puntero e interacción
    this.raycaster = new THREE.Raycaster();
    this.planoCentro = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
    this.normalVista = new THREE.Vector3(0, 0, 1);
    this.ndcPuntero = new THREE.Vector2();
    this.puntoMundo = new THREE.Vector3();
    this.puntoLocal = new THREE.Vector3();
    this.invQuat = new THREE.Quaternion();
    this.vistaDirLocal = new THREE.Vector3(0, 0, 1);

    this.punteroMouseDentro = false;
    this.puntero = { x: 0, y: 0 };
    this.desplazamiento = 0;
    this.aumento = 1;
    this.focoMouseActual = new THREE.Vector3();
    this.radioMouseActual = 0;

    this.toqueInicio = null;
    this.ondaTactil = {
      activa: false,
      tiempo: 0,
      centro: new THREE.Vector3(),
      radioMax: 2.2,
    };

    this.tiempoSinInteraccion = 0;
    this.demoEjecutada = false;
    this.demoActiva = false;
    this.demoTiempo = 0;

    this._onPointerMove = this._onPointerMove.bind(this);
    this._onPointerDown = this._onPointerDown.bind(this);
    this._onPointerUp = this._onPointerUp.bind(this);
    this._onPointerLeave = this._onPointerLeave.bind(this);
    this._onVisibilityChange = this._onVisibilityChange.bind(this);
    this._onContextLost = this._onContextLost.bind(this);
    this._onContextRestored = this._onContextRestored.bind(this);
    this._bucle = this._bucle.bind(this);
  }

  iniciar(recursos = {}) {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      alpha: true,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(this.dpr);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;

    this.escena = new THREE.Scene();
    this.camara = new THREE.PerspectiveCamera(
      FOV_GRADOS,
      Math.max(1, window.innerWidth) / Math.max(1, window.innerHeight),
      0.1,
      100
    );

    this.escena.environment = crearEntornoEstudio(this.renderer);
    this.renderer.autoClear = false;

    const luzClave = new THREE.DirectionalLight(0xffffff, 1.1);
    luzClave.position.set(3, 4, 5);
    this.escena.add(luzClave);

    const luzContra = new THREE.DirectionalLight(0xe8e8e4, 0.55);
    luzContra.position.set(-4, -2, -3);
    this.escena.add(luzContra);

    this.grupoPrincipal = new THREE.Group();
    this.escena.add(this.grupoPrincipal);

    // Sombra de contacto suave debajo del objeto
    this.sombraTextura = crearTexturaSombra();
    const matSombra = new THREE.MeshBasicMaterial({
      map: this.sombraTextura,
      transparent: true,
      depthWrite: false,
      opacity: 0,
    });
    matSombra.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.fondo.tinta);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\n${GLSL_TINTA}`)
        .replace('#include <opaque_fragment>', /* glsl */ `
          float claro = mascaraTinta(pixelVentana());
          outgoingLight = mix(vec3(0.06), outgoingLight, claro);
          diffuseColor.a *= mix(0.35, 1.0, claro);
          #include <opaque_fragment>
        `);
    };
    this.sombraMesh = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.65), matSombra);
    this.sombraMesh.rotation.x = -Math.PI * 0.38;
    this.sombraMesh.visible = false;
    this.escena.add(this.sombraMesh);

    // Orbe de puntos
    const orbe = generarOrbe(MAX_PUNTOS);
    this.formas.set('orbe', orbe);

    this.geometriaPuntos = new THREE.BufferGeometry();
    this.geometriaPuntos.setAttribute('position', new THREE.BufferAttribute(orbe.slice(), 3));
    this.geometriaPuntos.setAttribute('aPosB', new THREE.BufferAttribute(orbe.slice(), 3));
    this.geometriaPuntos.setAttribute('aSemilla', new THREE.BufferAttribute(generarSemillas(MAX_PUNTOS), 3));
    this.geometriaPuntos.setDrawRange(0, this.puntosActivos);

    this.materialPuntos = new THREE.ShaderMaterial({
      vertexShader: VERTEX_PUNTOS,
      fragmentShader: FRAGMENT_PUNTOS,
      transparent: true,
      depthWrite: false,
      uniforms: {
        ...this.fondo.tinta,
        uMezcla: { value: 0 },
        uTiempo: { value: 0 },
        uTamano: { value: 2.45 },
        uDpr: { value: this.dpr },
        uDistCamara: { value: 4.1 },
        uColor: { value: COLOR_CLARO.clone() },
        uOrbeContacto: { value: new THREE.Vector2(1, window.innerHeight + 48) },
        uSolidez: { value: 0 },
        uEsOrbeA: { value: 1 },
        uEsOrbeB: { value: 1 },
        uFoco: this.uFoco,
        uVistaDir: this.uVistaDir,
      },
    });

    this.puntosMesh = new THREE.Points(this.geometriaPuntos, this.materialPuntos);
    this.puntosMesh.frustumCulled = false;
    this.grupoPrincipal.add(this.puntosMesh);

    // Malla del orbe: esfera de Three radio 0.985, metal pulido, mismo material con disolución
    const matOrbe = new THREE.MeshStandardMaterial({
      color: 0xdcdcd8,
      metalness: 1,
      roughness: 0.05,
      side: THREE.DoubleSide,
    });
    this._aplicarDisolucion(matOrbe);
    const mallaOrbe = new THREE.Mesh(new THREE.SphereGeometry(0.985, 64, 48), matOrbe);
    mallaOrbe.visible = false;
    this.grupoPrincipal.add(mallaOrbe);
    this.modelos.set('orbe', mallaOrbe);

    this.redimensionar(window.innerWidth, window.innerHeight, this.zona);

    this.canvas.addEventListener('webglcontextlost', this._onContextLost, false);
    this.canvas.addEventListener('webglcontextrestored', this._onContextRestored, false);
    window.addEventListener('pointermove', this._onPointerMove, { passive: true });
    window.addEventListener('pointerdown', this._onPointerDown, { passive: true });
    window.addEventListener('pointerup', this._onPointerUp, { passive: true });
    window.addEventListener('pointerleave', this._onPointerLeave, { passive: true });
    window.addEventListener('pointercancel', this._onPointerLeave, { passive: true });
    document.addEventListener('visibilitychange', this._onVisibilityChange);

    if (!document.hidden) {
      this._arrancarBucle();
    }

    // Carga asíncrona no bloqueante: la escena y el scroll ya están activos
    this._cargarRecursos(recursos);
  }

  _cargarRecursos(recursos) {
    if (recursos.puntos) {
      for (const [nombre, url] of Object.entries(recursos.puntos)) {
        this._cargarBin(nombre, url);
      }
    }
    if (recursos.modelos) {
      for (const [nombre, url] of Object.entries(recursos.modelos)) {
        this._cargarGlb(nombre, url);
      }
    }
  }

  _aplicarDisolucion(mat) {
    const uDisolver = this.uDisolver;
    const uFoco = this.uFoco;
    const uVistaDir = this.uVistaDir;

    mat.customProgramCacheKey = () => 'disolver-foco-v2';
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.fondo.tinta);
      shader.uniforms.uDisolver = uDisolver;
      shader.uniforms.uFoco = uFoco;
      shader.uniforms.uVistaDir = uVistaDir;

      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          '#include <common>\nvarying vec3 vPosLocal;'
        )
        .replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nvPosLocal = position;'
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          /* glsl */ `
          #include <common>
          uniform float uDisolver;
          uniform vec4 uFoco;
          uniform vec3 uVistaDir;
          varying vec3 vPosLocal;
          ${GLSL_TINTA}
          ${GLSL_REVELADO}
          `
        )
        .replace(
          '#include <clipping_planes_fragment>',
          /* glsl */ `
          #include <clipping_planes_fragment>
          vec2 revRes = calcularRevelado(vPosLocal, uDisolver, uFoco, uVistaDir);
          if (revRes.x <= 0.02) discard;
          `
        )
        .replace(
          '#include <opaque_fragment>',
          /* glsl */ `
          outgoingLight += vec3(0.96, 0.96, 0.94) * revRes.y * 1.15;
          float claro = mascaraTinta(pixelVentana());
          outgoingLight = mix(outgoingLight * 1.3 + vec3(0.025), outgoingLight * 0.72, claro);
          #include <opaque_fragment>
          `
        );
    };
  }

  async _cargarBin(nombre, url) {
    try {
      const res = await fetch(url);
      if (!res.ok || this.destruido) return;
      const buffer = await res.arrayBuffer();
      if (this.destruido) return;
      const vista = new DataView(buffer);
      const disponibles = Math.floor(buffer.byteLength / 6);
      if (disponibles <= 0) return;

      const arreglo = new Float32Array(MAX_PUNTOS * 3);
      const escala = 1.2 / 32767;

      for (let i = 0; i < MAX_PUNTOS; i++) {
        const src = (i % disponibles) * 6;
        const dst = i * 3;
        arreglo[dst] = vista.getInt16(src, true) * escala;
        arreglo[dst + 1] = vista.getInt16(src + 2, true) * escala;
        arreglo[dst + 2] = vista.getInt16(src + 4, true) * escala;
      }

      this.formas.set(nombre, arreglo);
      this._sincronizarAtributos();
    } catch {
      // Si el .bin aún no existe o falla, la escena continúa usable
    }
  }

  async _cargarGlb(nombre, url) {
    try {
      const loader = new GLTFLoader();
      const gltf = await loader.loadAsync(url);
      if (this.destruido) return;

      const grupo = gltf.scene;
      grupo.traverse((hijo) => {
        if (!hijo.isMesh) return;
        const orig = Array.isArray(hijo.material) ? hijo.material[0] : hijo.material;
        const mat = orig && orig.isMeshStandardMaterial
          ? orig.clone()
          : new THREE.MeshStandardMaterial({
              color: orig && orig.color ? orig.color : 0xd8d8d4,
            });

        mat.side = THREE.DoubleSide;
        // Lo que no es metal (la corteza) va con tinte cálido sobre su color por vértice
        if (mat.metalness < 0.5) mat.color.set(0xffdfb4);

        this._aplicarDisolucion(mat);
        hijo.material = mat;
      });

      grupo.visible = false;
      this.grupoPrincipal.add(grupo);
      this.modelos.set(nombre, grupo);
    } catch {
      // Si el .glb aún no existe o falla, la escena continúa usable
    }
  }

  _sincronizarAtributos() {
    if (!this.geometriaPuntos) return;

    const objetivoA = this.formas.has(this.estado.formaA) ? this.estado.formaA : this.formaCargadaA;
    if (objetivoA !== this.formaCargadaA && this.formas.has(objetivoA)) {
      const attrA = this.geometriaPuntos.getAttribute('position');
      attrA.array.set(this.formas.get(objetivoA));
      attrA.needsUpdate = true;
      this.formaCargadaA = objetivoA;
    }

    const objetivoB = this.formas.has(this.estado.formaB) ? this.estado.formaB : this.formaCargadaB;
    if (objetivoB !== this.formaCargadaB && this.formas.has(objetivoB)) {
      const attrB = this.geometriaPuntos.getAttribute('aPosB');
      attrB.array.set(this.formas.get(objetivoB));
      attrB.needsUpdate = true;
      this.formaCargadaB = objetivoB;
    }
  }

  _obtenerFormaQuieta() {
    const { formaA, formaB, mezcla } = this.estado;
    if (formaA === formaB) {
      return { nombre: formaA, peso: 1 };
    }
    if (mezcla <= 0.04) {
      return { nombre: formaA, peso: 1 - mezcla / 0.04 };
    }
    if (mezcla >= 0.96) {
      return { nombre: formaB, peso: (mezcla - 0.96) / 0.04 };
    }
    return { nombre: null, peso: 0 };
  }

  _formaVisibleActual() {
    const { formaA, formaB, mezcla } = this.estado;
    if (formaA === formaB) return formaA;
    return mezcla < 0.5 ? formaA : formaB;
  }

  progreso(datos = {}) {
    const cambioForma =
      (datos.formaA && datos.formaA !== this.estado.formaA) ||
      (datos.formaB && datos.formaB !== this.estado.formaB);

    Object.assign(this.estado, datos);

    if (this.estado.formaA !== 'orbe' || this.estado.formaB !== 'orbe' || this.estado.solidez > 0.05) {
      this.demoActiva = false;
    }

    if (cambioForma) {
      this._sincronizarAtributos();
    }

    if (this.materialPuntos) {
      this.materialPuntos.uniforms.uMezcla.value = this.estado.mezcla;
      this.materialPuntos.uniforms.uEsOrbeA.value = this.estado.formaA === 'orbe' ? 1 : 0;
      this.materialPuntos.uniforms.uEsOrbeB.value = this.estado.formaB === 'orbe' ? 1 : 0;

      const tinteA = TINTES_FORMA[this.estado.formaA] || COLOR_CLARO;
      const tinteB = TINTES_FORMA[this.estado.formaB] || COLOR_CLARO;
      this.materialPuntos.uniforms.uColor.value.copy(tinteA).lerp(tinteB, this.estado.mezcla);
    }
  }

  _actualizarTamanoPuntos(ancho, alto) {
    if (!this.materialPuntos) return;
    const w = Math.max(1, ancho || window.innerWidth);
    const h = Math.max(1, alto || window.innerHeight);
    const tamObjPx = Math.min(this.zona.ancho * w, this.zona.alto * h);
    const factorDensidad = Math.sqrt(MAX_PUNTOS / Math.max(1, this.puntosActivos));
    const factorPantalla = THREE.MathUtils.clamp(Math.pow(tamObjPx / 620, 0.35), 0.75, 1.25);
    const factorCelular = w < 640 ? 0.78 : 1;
    this.materialPuntos.uniforms.uTamano.value = 2.45 * factorDensidad * factorPantalla * factorCelular;
  }

  redimensionar(ancho, alto, zona) {
    if (zona) this.zona = zona;
    if (!this.renderer || !this.camara || !this.grupoPrincipal) return;

    const w = Math.max(1, ancho);
    const h = Math.max(1, alto);

    if (this.escalonesBajados === 0) {
      this.dpr = Math.min(window.devicePixelRatio || 1, dprMaximoPorAncho(w));
      this.renderer.setPixelRatio(this.dpr);
      if (this.materialPuntos) {
        this.materialPuntos.uniforms.uDpr.value = this.dpr;
      }
    }

    this.renderer.setSize(w, h, false);
    this.fondo.redimensionar(this.renderer, w, h, this.zona, this.escalonesBajados);

    const aspecto = w / h;
    this.camara.aspect = aspecto;
    this.camara.setViewOffset(w, h, 0, -this.desplazamiento, w, h);

    const tanMedio = Math.tan(THREE.MathUtils.degToRad(FOV_GRADOS) * 0.5);
    const distH = RADIO_OBJETO / (Math.max(0.2, this.zona.alto) * tanMedio);
    const distW = RADIO_OBJETO / (Math.max(0.2, this.zona.ancho) * aspecto * tanMedio);
    const dist = Math.max(distH, distW);

    // En vertical el ancho limita: la tijera y la llave, angostas, crecen en el alto sobrante
    this.aumento = w < 1024 && h > w ? THREE.MathUtils.clamp((this.zona.alto * h) / (this.zona.ancho * w), 1, 1.3) : 1;

    this.camara.position.set(0, 0, dist);
    this.camara.lookAt(0, 0, 0);

    if (this.materialPuntos) {
      this.materialPuntos.uniforms.uDistCamara.value = dist;
    }
    this._actualizarTamanoPuntos(w, h);

    const visH = 2 * dist * tanMedio;
    const visW = visH * aspecto;

    this.grupoPrincipal.position.set(
      (this.zona.x - 0.5) * visW,
      (0.5 - this.zona.y) * visH,
      0
    );

    if (this.sombraMesh) {
      this.sombraMesh.position.set(
        this.grupoPrincipal.position.x,
        this.grupoPrincipal.position.y - 1.12,
        0
      );
    }
  }

  _aNdc(x, y) {
    this.ndcPuntero.x = (x / Math.max(1, window.innerWidth)) * 2 - 1;
    this.ndcPuntero.y = -(y / Math.max(1, window.innerHeight)) * 2 + 1;
  }

  // El encuadre de las figuras acompaña al contenido sobre el fondo fijo.
  desplazar(px, opacidad, texto, arriba) {
    const limite = this.zona.vertical && this.estado.idVisible === 'contacto'
      ? arriba : this.fondo.tinta.uVentana.value.y + 48;
    this.materialPuntos.uniforms.uOrbeContacto.value.set(opacidad, limite);
    this.fondo.material.uniforms.uTexto.value.set(texto.x, arriba, texto.ancho, texto.alto);
    if (px === this.desplazamiento) return;
    this.desplazamiento = px;
    const { x: w, y: h } = this.fondo.tinta.uVentana.value;
    this.camara.setViewOffset(w, h, 0, -px, w, h);
  }

  _registrarInteraccion() {
    this.tiempoSinInteraccion = 0;
    this.demoActiva = false;
  }

  _proyectarAlGrupo(clientX, clientY, destino) {
    if (!this.camara || !this.grupoPrincipal) return false;

    this._aNdc(clientX, clientY);

    this.normalVista.subVectors(this.camara.position, this.grupoPrincipal.position).normalize();
    this.planoCentro.setFromNormalAndCoplanarPoint(this.normalVista, this.grupoPrincipal.position);

    this.raycaster.setFromCamera(this.ndcPuntero, this.camara);
    if (this.raycaster.ray.intersectPlane(this.planoCentro, this.puntoMundo)) {
      this.grupoPrincipal.updateMatrixWorld();
      destino.copy(this.puntoMundo);
      this.grupoPrincipal.worldToLocal(destino);
      return true;
    }
    return false;
  }

  _onPointerMove(e) {
    if (e.pointerType && e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
    this.puntero.x = e.clientX;
    this.puntero.y = e.clientY;
    this.punteroMouseDentro = true;
    this._registrarInteraccion();
  }

  _onPointerDown(e) {
    if (e.pointerType === 'touch') {
      if (e.target && typeof e.target.closest === 'function' && e.target.closest('a, button')) {
        this.toqueInicio = null;
        return;
      }
      this.toqueInicio = {
        id: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        t: performance.now(),
      };
      return;
    }

    if (!e.pointerType || e.pointerType === 'mouse' || e.pointerType === 'pen') {
      this._onPointerMove(e);
    }
  }

  _onPointerUp(e) {
    if (e.pointerType !== 'touch' || !this.toqueInicio || e.pointerId !== this.toqueInicio.id) return;

    const inicio = this.toqueInicio;
    this.toqueInicio = null;

    const dist = Math.hypot(e.clientX - inicio.x, e.clientY - inicio.y);
    const duracion = performance.now() - inicio.t;
    if (dist >= 10 || duracion >= 300) return;

    if (this._proyectarAlGrupo(e.clientX, e.clientY, this.puntoLocal)) {
      this._registrarInteraccion();
      this.ondaTactil.activa = true;
      this.ondaTactil.tiempo = 0;
      this.ondaTactil.centro.copy(this.puntoLocal);
      this.ondaTactil.radioMax = Math.max(2.1, this.puntoLocal.length() + 1.35);
    }
  }

  _onPointerLeave(e) {
    if (e.pointerType === 'touch') {
      this.toqueInicio = null;
      return;
    }
    this.punteroMouseDentro = false;
  }

  _onVisibilityChange() {
    if (document.hidden) {
      this._detenerBucle();
      this.ultimoMs = 0;
    } else if (!this.destruido && !this.contextoPerdido) {
      this._arrancarBucle();
    }
  }

  _onContextLost(e) {
    e.preventDefault();
    this.contextoPerdido = true;
    this._detenerBucle();
    if (this.alPerderContexto) this.alPerderContexto();
  }

  _onContextRestored() {
    this.contextoPerdido = false;
    if (!document.hidden && !this.destruido) {
      this._arrancarBucle();
    }
  }

  _arrancarBucle() {
    if (!this.rafId) {
      this.ultimoMs = 0;
      this.rafId = requestAnimationFrame(this._bucle);
    }
  }

  _detenerBucle() {
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
  }

  _evaluarCalidad(deltaMs) {
    if (this.ventanasCalidad >= 2) return;
    if (this.cuadrosDescartados < 5) {
      this.cuadrosDescartados++;
      return;
    }

    this.acumMs += deltaMs;
    this.conteoCuadros++;

    if (this.acumMs >= 500) {
      const promedio = this.acumMs / this.conteoCuadros;
      this.acumMs = 0;
      this.conteoCuadros = 0;
      this.ventanasCalidad++;

      if (promedio > 24) {
        this.escalonesBajados++;
        this.puntosActivos = Math.max(2500, Math.floor(this.puntosActivos * 0.5));
        this.dpr = 1;

        if (this.geometriaPuntos) {
          this.geometriaPuntos.setDrawRange(0, this.puntosActivos);
        }
        if (this.renderer) {
          this.renderer.setPixelRatio(1);
          const { x, y } = this.fondo.tinta.uVentana.value;
          this.fondo.redimensionar(this.renderer, x, y, this.zona, this.escalonesBajados);
        }
        if (this.materialPuntos) {
          this.materialPuntos.uniforms.uDpr.value = 1;
          this._actualizarTamanoPuntos(window.innerWidth, window.innerHeight);
        }
      }
    }
  }

  _actualizarRotacion(dt) {
    if (!this.grupoPrincipal) return;

    const esOrbe = this._formaVisibleActual() === 'orbe';
    if (esOrbe) {
      const velGiro = 0.2 * (1 - this.estado.solidez * 0.35);
      this.rotY += dt * velGiro;
      const objX = Math.sin(this.tiempo * 0.32) * 0.06;
      this.rotX += (objX - this.rotX) * (1 - Math.exp(-4 * dt));
    } else {
      this.rotY = normalizarAngulo(this.rotY);
      const ampY = THREE.MathUtils.degToRad(22);
      const ampX = THREE.MathUtils.degToRad(4);
      const objY = Math.sin(this.tiempo * 0.52) * ampY;
      const objX = Math.sin(this.tiempo * 0.38) * ampX;
      const k = 1 - Math.exp(-3.2 * dt);
      this.rotY += (objY - this.rotY) * k;
      this.rotX += (objX - this.rotX) * k;
    }

    this.grupoPrincipal.rotation.y = this.rotY;
    this.grupoPrincipal.rotation.x = this.rotX;
    this.grupoPrincipal.updateMatrixWorld();
  }

  _actualizarFoco(dt) {
    // Dirección de la vista en espacio local del grupo
    this.normalVista.subVectors(this.camara.position, this.grupoPrincipal.position).normalize();
    this.invQuat.copy(this.grupoPrincipal.quaternion).invert();
    this.vistaDirLocal.copy(this.normalVista).applyQuaternion(this.invQuat).normalize();
    this.uVistaDir.value.copy(this.vistaDirLocal);

    // 1. Mouse / Pen
    let radioObjetivoMouse = 0;
    if (this.punteroMouseDentro) {
      this._aNdc(this.puntero.x, this.puntero.y);
      this.planoCentro.setFromNormalAndCoplanarPoint(this.normalVista, this.grupoPrincipal.position);
      this.raycaster.setFromCamera(this.ndcPuntero, this.camara);
      if (this.raycaster.ray.intersectPlane(this.planoCentro, this.puntoMundo)) {
        this.puntoLocal.copy(this.puntoMundo);
        this.grupoPrincipal.worldToLocal(this.puntoLocal);
        const kPos = 1 - Math.exp(-10 * dt);
        this.focoMouseActual.lerp(this.puntoLocal, kPos);
        if (this.puntoLocal.length() < 1.85) {
          radioObjetivoMouse = 0.5;
        }
      }
    }
    this.radioMouseActual += (radioObjetivoMouse - this.radioMouseActual) * (1 - Math.exp(-7 * dt));

    // 2. Onda táctil (0.9 s expande, 0.7 s sostiene, 0.9 s retira)
    let radioOnda = 0;
    if (this.ondaTactil.activa) {
      this.ondaTactil.tiempo += dt;
      const t = this.ondaTactil.tiempo;
      if (t < 0.9) {
        const u = t / 0.9;
        radioOnda = this.ondaTactil.radioMax * (1 - (1 - u) * (1 - u));
      } else if (t < 1.6) {
        radioOnda = this.ondaTactil.radioMax;
      } else if (t < 2.5) {
        const u = (t - 1.6) / 0.9;
        const s = u * u * (3 - 2 * u);
        radioOnda = this.ondaTactil.radioMax * (1 - s);
      } else {
        this.ondaTactil.activa = false;
      }
    }

    // 3. Insinuación automática en #inicio tras 2.5 s sin interacción (una sola vez)
    let radioDemo = 0;
    const enInicio =
      this.estado.formaA === 'orbe' &&
      this.estado.formaB === 'orbe' &&
      this.estado.solidez < 0.05;

    if (enInicio && !this.demoEjecutada && !this.punteroMouseDentro && !this.ondaTactil.activa) {
      this.tiempoSinInteraccion += dt;
      if (this.tiempoSinInteraccion >= 2.5) {
        this.demoActiva = true;
        this.demoEjecutada = true;
        this.demoTiempo = 0;
      }
    }

    if (this.demoActiva) {
      this.demoTiempo += dt;
      const durDemo = 2.4;
      if (this.demoTiempo >= durDemo) {
        this.demoActiva = false;
      } else {
        const u = this.demoTiempo / durDemo;
        const s = u * u * (3 - 2 * u);
        this.puntoLocal.set(
          THREE.MathUtils.lerp(-0.78, 0.78, s),
          Math.sin(s * Math.PI) * 0.22 - 0.08,
          0.35
        );
        radioDemo = 0.44 * Math.sin(u * Math.PI);
      }
    }

    // Elegir el foco activo predominante
    if (radioOnda >= this.radioMouseActual && radioOnda >= radioDemo && radioOnda > 0.001) {
      this.uFoco.value.set(this.ondaTactil.centro.x, this.ondaTactil.centro.y, this.ondaTactil.centro.z, radioOnda);
    } else if (radioDemo >= this.radioMouseActual && radioDemo > 0.001) {
      this.uFoco.value.set(this.puntoLocal.x, this.puntoLocal.y, this.puntoLocal.z, radioDemo);
    } else {
      this.uFoco.value.set(this.focoMouseActual.x, this.focoMouseActual.y, this.focoMouseActual.z, this.radioMouseActual);
    }
  }

  _bucle(ms) {
    this.rafId = 0;
    if (this.destruido || document.hidden || this.contextoPerdido) return;

    const deltaMs = this.ultimoMs ? Math.min(100, ms - this.ultimoMs) : 16.67;
    this.ultimoMs = ms;
    const dt = deltaMs * 0.001;
    this.tiempo += dt;

    this._evaluarCalidad(deltaMs);
    this._dibujar(dt);

    this.rafId = requestAnimationFrame(this._bucle);
  }

  _dibujar(dt) {
    const puntero = this.punteroMouseDentro ? this.puntero : null;
    this.fondo.dibujar(this.renderer, this.tiempo, this.estado, puntero, this.desplazamiento);
    if (Math.abs(this.desplazamiento) >= this.fondo.tinta.uVentana.value.y) return;
    this.renderer.clearDepth();

    const { formaA, formaB, mezcla } = this.estado;
    const alargada = (f) => (f === 'tijera' || f === 'llave' ? 1 : 0);
    const pesoForma = THREE.MathUtils.lerp(alargada(formaA), alargada(formaB), mezcla);
    let escala = 1 + (this.aumento - 1) * pesoForma;
    // El pan es el más ancho: en vertical se achica apenas para que no se corte al girar
    const pesoPan = THREE.MathUtils.lerp(formaA === 'pan' ? 1 : 0, formaB === 'pan' ? 1 : 0, mezcla);
    if (this.aumento > 1) escala *= 1 - 0.1 * pesoPan;
    this.grupoPrincipal.scale.setScalar(escala);
    this._actualizarRotacion(dt);
    this._actualizarFoco(dt);

    const { nombre: formaQuieta, peso: pesoQuieta } = this._obtenerFormaQuieta();
    const solidezEfectiva = this.estado.solidez * pesoQuieta;
    this.uFoco.value.w *= pesoQuieta;
    this.uDisolver.value = solidezEfectiva;

    if (this.materialPuntos) {
      this.materialPuntos.uniforms.uTiempo.value = this.tiempo;
      this.materialPuntos.uniforms.uSolidez.value = solidezEfectiva;
    }

    const hayRevelado = solidezEfectiva > 0.001 || this.uFoco.value.w > 0.001;
    for (const [nombre, modelo] of this.modelos.entries()) {
      modelo.visible = hayRevelado && nombre === formaQuieta;
    }

    if (this.puntosMesh) {
      this.puntosMesh.visible = solidezEfectiva < 0.999;
    }

    if (this.sombraMesh) {
      const opacidadSombra = formaQuieta === 'orbe' ? 0 : solidezEfectiva * 0.55;
      this.sombraMesh.material.opacity = opacidadSombra;
      this.sombraMesh.visible = opacidadSombra > 0.005;
    }

    this.renderer.render(this.escena, this.camara);
  }

  destruir() {
    if (this.destruido) return;
    this.destruido = true;
    this._detenerBucle();

    this.canvas.removeEventListener('webglcontextlost', this._onContextLost);
    this.canvas.removeEventListener('webglcontextrestored', this._onContextRestored);
    window.removeEventListener('pointermove', this._onPointerMove);
    window.removeEventListener('pointerdown', this._onPointerDown);
    window.removeEventListener('pointerup', this._onPointerUp);
    window.removeEventListener('pointerleave', this._onPointerLeave);
    window.removeEventListener('pointercancel', this._onPointerLeave);
    document.removeEventListener('visibilitychange', this._onVisibilityChange);

    if (this.geometriaPuntos) this.geometriaPuntos.dispose();
    this.fondo.destruir();
    if (this.materialPuntos) this.materialPuntos.dispose();
    if (this.escena?.environment) this.escena.environment.dispose();

    if (this.sombraMesh) {
      this.sombraMesh.geometry?.dispose();
      this.sombraMesh.material?.dispose();
    }
    if (this.sombraTextura) this.sombraTextura.dispose();

    for (const modelo of this.modelos.values()) {
      modelo.traverse((hijo) => {
        if (!hijo.isMesh) return;
        hijo.geometry?.dispose();
        const mats = Array.isArray(hijo.material) ? hijo.material : [hijo.material];
        mats.forEach((m) => m?.dispose());
      });
    }
    this.modelos.clear();

    if (this.renderer) {
      this.renderer.dispose();
      this.renderer = null;
    }
  }
}
