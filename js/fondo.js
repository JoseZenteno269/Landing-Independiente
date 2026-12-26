import * as THREE from 'three';

// Coordenadas de ventana en px CSS, con el origen arriba a la izquierda.
export const GLSL_TINTA = /* glsl */ `
  uniform vec2 uVentana;
  uniform vec2 uBuffer;
  uniform vec3 uTintaScroll;
  uniform vec3 uTintaTema;
  uniform float uOrigenClaro;

  vec2 pixelVentana() {
    return vec2(gl_FragCoord.x, uBuffer.y - gl_FragCoord.y) * uVentana / uBuffer;
  }

  float azarTinta(vec2 p) {
    vec3 q = fract(p.xyx * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }

  float ruidoTinta(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(azarTinta(i), azarTinta(i + vec2(1, 0)), f.x),
               mix(azarTinta(i + vec2(0, 1)), azarTinta(i + 1.0), f.x), f.y);
  }

  float mancha(vec2 px, vec3 tinta) {
    float t = tinta.z;
    if (t <= 0.0) return 0.0;
    if (t >= 1.0) return 1.0;
    vec2 p = px - tinta.xy;
    float radio = t * length(max(tinta.xy, uVentana - tinta.xy));
    float escala = min(uVentana.x, uVentana.y) * 0.09;
    float amplitud = min(escala, min(radio * 0.65, (1.0 - t) * escala * 8.0));
    float d = length(p) - radio;
    if (abs(d) > amplitud * 1.6) return step(d, 0.0);

    vec2 q = p / escala;
    q += 1.4 * vec2(ruidoTinta(q * 0.7), ruidoTinta(q * 0.7 + 14.0));
    float ruido = 0.55 * ruidoTinta(q) + 0.28 * ruidoTinta(q * 2.1)
                + 0.12 * ruidoTinta(q * 4.3) + 0.05 * ruidoTinta(q * 9.0);
    d -= amplitud * (ruido - 0.5) * 1.7;
    if (d <= 0.0) return 1.0;

    // Gotas dispersas en una franja angosta delante del frente.
    vec2 celda = p / (escala * 0.32);
    vec2 i = floor(celda);
    vec2 centro = 0.25 + 0.5 * vec2(azarTinta(i), azarTinta(i + 7.0));
    float gota = azarTinta(i + 31.0) * 0.23 * amplitud / escala;
    return step(0.68, azarTinta(i + 19.0)) * step(d, amplitud * 0.7)
         * step(length(fract(celda) - centro), gota);
  }

  float mascaraTinta(vec2 px) {
    float mScroll = mancha(px, uTintaScroll);
    float mTema = abs(uOrigenClaro - mancha(px, uTintaTema));
    return mix(mScroll, 1.0 - mScroll, mTema);
  }
`;

const VERTEX_PANAL = /* glsl */ `
  attribute vec2 aCentro;
  uniform vec3 uLuces[4];
  uniform float uRadio;
  varying vec3 vPunto;
  varying vec3 vNormal;
  varying float vAltura;

  void main() {
    float relieve = 0.0;
    for (int i = 0; i < 4; i++) {
      vec2 delta = (aCentro - uLuces[i].xy) / (uLuces[i].z * 1.45);
      float fuerza = max(0.0, 1.0 - dot(delta, delta));
      relieve += fuerza * fuerza;
    }
    vAltura = uRadio * (0.12 + min(relieve, 1.0));
    vPunto = vec3(aCentro + position.xy * uRadio, (position.z + 0.5) * vAltura);
    vNormal = normal;
    gl_Position = projectionMatrix * viewMatrix * vec4(vPunto, 1.0);
  }
`;

const FRAGMENT_PANAL = /* glsl */ `
  ${GLSL_TINTA}
  uniform vec3 uLuces[4];
  uniform vec3 uColores[4];
  uniform vec4 uZona;
  uniform vec4 uTexto;
  uniform vec4 uMarca;
  uniform float uMouse;
  uniform float uGrano;
  varying vec3 vPunto;
  varying vec3 vNormal;
  varying float vAltura;

  float cercaDelTexto(vec2 px, vec4 caja) {
    vec2 fuera = max(caja.xy - px, px - caja.xy - caja.zw);
    return 1.0 - smoothstep(8.0, 96.0, length(max(fuera, 0.0)));
  }

  void main() {
    vec2 px = pixelVentana();
    float claro = mascaraTinta(px);
    vec2 uv = px / uVentana;
    float texto = max(cercaDelTexto(px, uTexto), cercaDelTexto(px, uMarca));
    float distancia = length((uv - uZona.xy) / uZona.zw);
    float figura = 1.0 - smoothstep(0.38, 0.74, distancia);
    float intensidad = min(1.0 - 0.65 * texto, 1.0 - 0.55 * figura);

    vec3 normalCara = normalize(vNormal);
    vec3 vista = normalize(cameraPosition - vPunto);
    float cara = max(0.0, normalCara.z);
    float canto = smoothstep(0.0, 0.9, vPunto.z / vAltura);
    float ambiente = mix(0.22 + 0.5 * canto, 1.0, cara);
    vec3 luz = vec3(0.0);
    for (int i = 0; i < 4; i++) {
      vec3 delta = uLuces[i] - vPunto;
      float d2 = dot(delta, delta);
      vec3 direccion = delta * inversesqrt(d2);
      float difusa = max(dot(normalCara, direccion), 0.0);
      float especular = pow(max(dot(normalCara, normalize(vista + direccion)), 0.0), 12.0);
      float escala = uLuces[i].z;
      float atenuacion = 1.0 / (0.4 + 0.8 * d2 / (escala * escala));
      float peso = i == 0 ? max(intensidad, 0.6 * uMouse) : intensidad;
      luz += uColores[i] * (difusa + 0.24 * especular) * atenuacion * peso;
    }

    // Valores de pantalla en sRGB, sin aplicar el tono del metal.
    float fondo = mix(0.62, 1.0, smoothstep(0.0, 0.65, uv.y));
    vec3 oscuro = vec3(16, 16, 20) * ambiente * fondo + 142.0 * luz;
    if (claro < 0.5 && uGrano > 0.0) {
      oscuro += (azarTinta(floor(gl_FragCoord.xy)) - 0.5) * 3.0;
    }
    // Limitar la luminancia bajo las bajadas incluso con el puntero encima.
    float brillo = sqrt(dot(oscuro * oscuro, vec3(0.2126, 0.7152, 0.0722)));
    oscuro *= mix(1.0, min(1.0, 57.0 / max(brillo, 1.0)), texto);

    float lateral = dot(normalCara.xy, vec2(-0.6, 0.8));
    float sombra = (1.0 - cara) * (25.0 - 14.0 * canto - 12.0 * lateral);
    vec3 blanco = vec3(248, 248, 246) - sombra;
    blanco -= 48.0 * (vec3(max(max(luz.r, luz.g), luz.b)) - luz);
    blanco = max(blanco, vec3(166.0 + 24.0 * texto));
    gl_FragColor = vec4(mix(oscuro, blanco, claro) / 255.0, 1.0);
  }
`;

export class Fondo {
  constructor() {
    this.escena = new THREE.Scene();
    this.camara = new THREE.PerspectiveCamera(46, 1, 0.1, 100000);
    this.tinta = {
      uVentana: { value: new THREE.Vector2() },
      uBuffer: { value: new THREE.Vector2() },
      uTintaScroll: { value: new THREE.Vector3() },
      uTintaTema: { value: new THREE.Vector3() },
      uOrigenClaro: { value: 0 },
    };
    this.luces = Array.from({ length: 4 }, () => new THREE.Vector2());
    this.rayo = new THREE.Raycaster();
    this.plano = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERTEX_PANAL,
      fragmentShader: FRAGMENT_PANAL,
      toneMapped: false,
      uniforms: {
        ...this.tinta,
        uLuces: { value: this.luces.map(() => new THREE.Vector3()) },
        uColores: { value: [
          new THREE.Vector3(1, 0.35, 0.54),
          new THREE.Vector3(1, 0.54, 0.19),
          new THREE.Vector3(0.56, 0.32, 1),
          new THREE.Vector3(0.18, 0.86, 1),
        ] },
        uRadio: { value: 1 },
        uZona: { value: new THREE.Vector4() },
        uTexto: { value: new THREE.Vector4() },
        uMarca: { value: new THREE.Vector4() },
        uMouse: { value: 0 },
        uGrano: { value: 1 },
      },
    });
    this.panal = new THREE.Mesh(new THREE.InstancedBufferGeometry(), this.material);
    this.panal.frustumCulled = false;
    this.escena.add(this.panal);

    // Dibujar al final, solo en las ranuras que dejó libres el panal.
    this.base = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      uniforms: this.tinta,
      toneMapped: false,
      vertexShader: /* glsl */ `
        void main() {
          gl_Position = vec4(position.xy, 1.0, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        ${GLSL_TINTA}
        void main() {
          vec3 color = mix(vec3(3, 3, 8), vec3(222, 222, 219), mascaraTinta(pixelVentana()));
          gl_FragColor = vec4(color / 255.0, 1.0);
        }
      `,
    }));
    this.base.frustumCulled = false;
    this.base.renderOrder = 1;
    this.escena.add(this.base);
  }

  redimensionar(renderer, ancho, alto, zona, escalones) {
    this.tinta.uVentana.value.set(ancho, alto);
    renderer.getDrawingBufferSize(this.tinta.uBuffer.value);
    this.tinta.uTintaScroll.value.set(zona.x * ancho, zona.y * alto, this.tinta.uTintaScroll.value.z);
    const uniformes = this.material.uniforms;
    uniformes.uZona.value.set(zona.x, zona.y, zona.ancho, zona.alto);
    const marca = document.querySelector('.marca').getBoundingClientRect();
    this.arribaMarca = marca.top + window.scrollY;
    uniformes.uMarca.value.set(marca.left, marca.top, marca.width, marca.height);
    uniformes.uGrano.value = escalones ? 0 : 1;

    const camara = this.camara;
    camara.aspect = ancho / alto;
    camara.position.set(0, -alto * 0.736, alto * 0.92);
    camara.lookAt(0, 0, 0);
    camara.updateProjectionMatrix();
    camara.updateMatrixWorld();

    // Proyectar los extremos del encuadre sobre el plano de las bases.
    this.plano.constant = 0;
    const esquina = (y) => {
      this.rayo.setFromCamera(new THREE.Vector2(1, y), camara);
      return this.rayo.ray.intersectPlane(this.plano, new THREE.Vector3());
    };
    const abajo = esquina(-1);
    const arriba = esquina(1);
    const pendiente = (arriba.x - abajo.x) / (arriba.y - abajo.y);
    const radio = THREE.MathUtils.clamp(17 + ancho * 0.017, 24, 46);
    const centros = [];
    const paso = Math.sqrt(3) * radio;
    // La primera fila también debe cubrir el pie del encuadre al levantarse.
    const primera = Math.floor((abajo.y - 3 * radio) / (1.5 * radio));
    const ultima = Math.ceil((arriba.y + radio) / (1.5 * radio));
    for (let fila = primera; fila <= ultima; fila++) {
      const y = fila * radio * 1.5;
      const limite = abajo.x + pendiente * (y - abajo.y + radio) + paso;
      const salto = (fila & 1) * 0.5;
      for (let i = Math.floor(-limite / paso - salto); i <= limite / paso - salto; i++) {
        centros.push((i + salto) * paso, y);
      }
    }

    const prisma = new THREE.CylinderGeometry(0.97, 0.97, 1, 6).rotateX(Math.PI / 2);
    const geometria = new THREE.InstancedBufferGeometry().copy(prisma);
    geometria.setAttribute('aCentro', new THREE.InstancedBufferAttribute(new Float32Array(centros), 2));
    geometria.instanceCount = centros.length / 2;
    this.panal.geometry.dispose();
    this.panal.geometry = geometria;
    uniformes.uRadio.value = radio;
    this.plano.constant = -radio * 0.95;
    this.alturaLuz = 3.6 * radio + 0.055 * Math.min(ancho, alto);
  }

  dibujar(renderer, tiempo, estado, puntero, desplazamiento) {
    const { x: ancho, y: alto } = this.tinta.uVentana.value;
    const [rosa, naranja, violeta, cian] = this.luces;
    const t = tiempo * 0.23;
    if (puntero) {
      rosa.set(puntero.x, puntero.y);
    } else if (estado.tactil) {
      rosa.set(ancho * (0.5 + 0.42 * Math.sin(estado.avance * 9)), alto * (0.12 + estado.avance * 0.76));
    } else {
      rosa.set(ancho * (0.5 + 0.46 * Math.cos(t)), alto * (0.5 + 0.42 * Math.sin(t * 1.3)));
    }
    naranja.set(ancho * (0.5 - 0.48 * Math.cos(t * 0.7)), alto * (0.5 - 0.4 * Math.sin(t * 0.9)));
    violeta.set(ancho * (0.5 + 0.4 * Math.sin(t * 0.9)), alto * (0.5 + 0.45 * Math.cos(t * 0.8)));
    cian.set(ancho * (0.5 - 0.42 * Math.sin(t * 0.6)), alto * (0.5 - 0.47 * Math.cos(t * 0.75)));
    const uniformes = this.material.uniforms;
    uniformes.uMouse.value = puntero ? 1 : 0;
    for (let i = 0; i < this.luces.length; i++) {
      const px = this.luces[i];
      this.rayo.setFromCamera({ x: 2 * px.x / ancho - 1, y: 1 - 2 * px.y / alto }, this.camara);
      const luz = uniformes.uLuces.value[i];
      this.rayo.ray.intersectPlane(this.plano, luz);
      luz.z = this.alturaLuz;
    }
    const tema = estado.tema;
    this.tinta.uTintaScroll.value.z = estado.fondo;
    this.tinta.uTintaTema.value.set(tema.x, tema.y, tema.progreso);
    this.tinta.uOrigenClaro.value = Number(tema.invertido);
    const zona = uniformes.uZona.value;
    zona.y = (this.tinta.uTintaScroll.value.y + desplazamiento) / alto;
    uniformes.uMarca.value.y = this.arribaMarca - window.scrollY;
    renderer.clear();
    renderer.render(this.escena, this.camara);
  }

  destruir() {
    this.panal.geometry.dispose();
    this.material.dispose();
    this.base.geometry.dispose();
    this.base.material.dispose();
  }
}
