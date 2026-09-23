import * as THREE from "three";

/** Storm backdrop seen through the windshield, with lightning flashes and a rainy glass layer. */
export class Sky {
  readonly group = new THREE.Group();
  readonly lightning = new THREE.DirectionalLight(0xb9c8ff, 0);
  private skyMat: THREE.ShaderMaterial;
  private rainMats: THREE.ShaderMaterial[] = [];
  private flash = 0;
  private nextStrike = 4;
  /** Called when a lightning bolt hits (for thunder). `near` = loud. */
  onThunder?: (near: boolean) => void;
  /** 0 = storm, 1 = runway approach (end of a won round). */
  approach = 0;

  constructor(private stormTex: THREE.Texture | null, private runwayTex: THREE.Texture | null) {
    this.skyMat = new THREE.ShaderMaterial({
      uniforms: {
        storm: { value: stormTex },
        runway: { value: runwayTex },
        hasStorm: { value: stormTex ? 1 : 0 },
        hasRunway: { value: runwayTex ? 1 : 0 },
        mixRunway: { value: 0 },
        flash: { value: 0 },
        time: { value: 0 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D storm; uniform sampler2D runway;
        uniform float hasStorm, hasRunway, mixRunway, flash, time;
        varying vec2 vUv;
        float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
        float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
          return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y); }
        void main() {
          vec2 uv = vUv;
          uv.x += time * 0.004;
          vec3 fallback = mix(vec3(0.02,0.02,0.06), vec3(0.16,0.10,0.28), smoothstep(0.2, 0.9, uv.y));
          fallback += 0.12 * noise(uv * vec2(6.0, 3.0) + time * 0.03) * vec3(0.5,0.4,0.9);
          vec3 s = hasStorm > 0.5 ? texture2D(storm, uv).rgb : fallback;
          vec3 r = hasRunway > 0.5 ? texture2D(runway, vUv).rgb : fallback * 0.6;
          vec3 col = mix(s, r, mixRunway);
          // cloud glow during lightning
          float cloud = noise(uv * vec2(4.0, 2.0) + 3.1);
          col += flash * (0.35 + 0.9 * cloud) * vec3(0.55, 0.6, 1.0) * (1.0 - mixRunway);
          col *= 0.9;
          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
        }
      `,
      side: THREE.BackSide,
      depthWrite: false,
    });
    // Big cylinder segment in front of the aircraft.
    const geo = new THREE.CylinderGeometry(60, 60, 60, 64, 1, true, Math.PI - 1.2, 2.4);
    const sky = new THREE.Mesh(geo, this.skyMat);
    sky.position.set(0, 6, 10);
    sky.renderOrder = -10;
    this.group.add(sky);

    this.lightning.position.set(-5, 20, -30);
    this.group.add(this.lightning);
  }

  /** A glass pane with animated rain. Width/height in world units. */
  makeRainGlass(w: number, h: number): THREE.Mesh {
    const m = new THREE.ShaderMaterial({
      uniforms: { time: { value: 0 }, flash: { value: 0 }, aspect: { value: w / h }, intensity: { value: 1 } },
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
      `,
      fragmentShader: /* glsl */ `
        uniform float time, flash, aspect, intensity;
        varying vec2 vUv;
        float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
        // Static beads that appear and fade.
        float beads(vec2 uv, float scale, float t) {
          uv *= scale;
          vec2 id = floor(uv); vec2 f = fract(uv) - 0.5;
          float h = hash(id);
          vec2 o = (vec2(hash(id + 1.3), hash(id + 7.1)) - 0.5) * 0.7;
          float life = fract(t * (0.05 + 0.1 * h) + h);
          float r = 0.08 + 0.12 * hash(id + 3.7);
          float d = length(f - o);
          return smoothstep(r, r * 0.4, d) * smoothstep(1.0, 0.7, life) * step(0.35, h);
        }
        // Drops sliding down with trails.
        float streaks(vec2 uv, float scale, float t) {
          uv.x *= scale;
          float col = floor(uv.x);
          float h = hash(vec2(col, 1.0));
          float speed = 0.15 + 0.35 * h;
          float y = fract(uv.y * 0.6 + t * speed + h * 10.0);
          float x = fract(uv.x) - 0.5 + 0.08 * sin(uv.y * 12.0 + h * 20.0);
          float head = smoothstep(0.07, 0.0, length(vec2(x * 1.4, (y - 0.08) * 3.0)));
          float trail = smoothstep(0.02, 0.0, abs(x)) * smoothstep(0.08, 0.6, y) * (1.0 - y) * 0.6;
          return (head + trail) * step(0.55, h);
        }
        void main() {
          vec2 uv = vec2(vUv.x * aspect, vUv.y);
          float d = beads(uv, 22.0, time) + beads(uv + 0.37, 34.0, time * 1.3) * 0.8;
          float s = streaks(uv, 14.0, time) + streaks(uv + 0.5, 23.0, time * 0.8) * 0.7;
          float v = clamp(d + s, 0.0, 1.0) * intensity;
          vec3 c = mix(vec3(0.55, 0.62, 0.8), vec3(0.95, 0.97, 1.0), flash);
          gl_FragColor = vec4(c, v * (0.22 + 0.5 * flash) + 0.02);
        }
      `,
    });
    this.rainMats.push(m);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
    mesh.renderOrder = 5;
    return mesh;
  }

  strike(near = Math.random() < 0.4) {
    this.flash = near ? 1.6 : 0.8;
    this.onThunder?.(near);
  }

  update(dt: number, t: number) {
    this.nextStrike -= dt;
    if (this.nextStrike <= 0 && this.approach < 0.5) {
      this.strike();
      this.nextStrike = 5 + Math.random() * 12;
    }
    // Flicker decay
    this.flash = Math.max(0, this.flash - dt * 2.2);
    const flicker = this.flash > 0 ? this.flash * (0.6 + 0.4 * Math.sin(t * 60) * Math.sin(t * 23)) : 0;
    this.skyMat.uniforms.flash.value = flicker;
    this.skyMat.uniforms.time.value = t;
    this.skyMat.uniforms.mixRunway.value = this.approach;
    this.lightning.intensity = flicker * 4;
    for (const m of this.rainMats) {
      m.uniforms.time.value = t;
      m.uniforms.flash.value = flicker;
      m.uniforms.intensity.value = 1 - this.approach * 0.6;
    }
  }
}
