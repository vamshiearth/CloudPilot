import {
  CanvasTexture, CylinderGeometry, ExtrudeGeometry, Group, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, PlaneGeometry, RectAreaLight, RepeatWrapping, ShaderMaterial, Shape,
} from 'three'
import type { BufferGeometry, IUniform, Material, MeshStandardMaterialParameters, Object3D, Texture } from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

// Units are decimetres, so the laptop is about as wide as a real 14-inch one.
const WIDTH = 3.12
const DEPTH = 2.16
const LID = 2.08
const TOP = 0.127
export const SCREEN = { width: 2.98, height: 2.98 * 0.625 }

const KEYS = [
  'esc F1 F2 F3 F4 F5 F6 F7 F8 F9 F10 F11 F12 _',
  '` 1 2 3 4 5 6 7 8 9 0 - = delete',
  'tab Q W E R T Y U I O P [ ] \\',
  'caps A S D F G H J K L ; \' return',
  'shift Z X C V B N M , . / shift',
  'fn ctrl opt cmd _ cmd opt _ _ _',
].map((row) => row.split(' ').map((key) => (key === '_' ? '' : key)))
/** How much wider than a letter some keys are, by row and place. */
const WIDE: Record<string, number> = { '1:13': 1.7, '2:0': 1.7, '3:0': 1.95, '3:12': 1.95, '4:0': 2.45, '4:11': 2.45, '5:3': 1.3, '5:4': 5.6, '5:5': 1.3 }

/** Parts in front are drawn first (a lower `layer`), so no light is worked out for metal that ends up hidden behind them. */
function part(parent: Object3D, geometry: BufferGeometry, material: Material, layer: number, x = 0, y = 0, z = 0) {
  const mesh = new Mesh(geometry, material)
  mesh.renderOrder = layer
  mesh.position.set(x, y, z)
  parent.add(mesh)
  return mesh
}

/** A flat box with round corners and a soft edge, standing up and facing the viewer. */
function slab(width: number, height: number, depth: number, radius: number, bevel: number) {
  const x = width / 2 - bevel
  const y = height / 2 - bevel
  const r = radius
  const shape = new Shape()
  shape.moveTo(-x + r, -y).lineTo(x - r, -y).absarc(x - r, -y + r, r, -Math.PI / 2, 0, false)
  shape.lineTo(x, y - r).absarc(x - r, y - r, r, 0, Math.PI / 2, false)
  shape.lineTo(-x + r, y).absarc(-x + r, y - r, r, Math.PI / 2, Math.PI, false)
  shape.lineTo(-x, -y + r).absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5, false)
  return new ExtrudeGeometry(shape, { depth: depth - bevel * 2, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 5, curveSegments: 14 }).translate(0, 0, bevel)
}

/** Fine noise that keeps the metal from looking like plastic. */
function metalGrain() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 256
  const context = canvas.getContext('2d')!
  const pixels = context.createImageData(256, 256)
  for (let i = 0; i < pixels.data.length; i += 4) {
    const grey = 118 + Math.random() * 30
    pixels.data.set([grey, grey, grey, 255], i)
  }
  context.putImageData(pixels, 0, 0)
  const texture = new CanvasTexture(canvas)
  texture.wrapS = texture.wrapT = RepeatWrapping
  texture.repeat.set(5, 5)
  return texture
}

function keyboard(solid: (look: MeshStandardMaterialParameters) => MeshStandardMaterial) {
  const group = new Group()
  const boxes: [number, number, number, number, string][] = []
  const gap = 0.024
  let z = -0.86
  KEYS.forEach((row, r) => {
    const height = r === 0 ? 0.09 : 0.16
    const share = row.map((_, i) => WIDE[`${r}:${i}`] ?? 1)
    const unit = (2.66 - gap * (row.length - 1)) / share.reduce((a, b) => a + b)
    let x = -1.33
    row.forEach((name, i) => {
      const width = share[i] * unit
      boxes.push([x + width / 2, z + height / 2, width, height, name])
      x += width + gap
    })
    z += height + gap
  })

  const well = part(group, slab(2.72, 1.06, 0.004, 0.035, 0), solid({ color: '#08090b', roughness: 0.8 }), 3, 0, TOP - 0.003, -0.36)
  well.rotation.x = -Math.PI / 2
  const key = new RoundedBoxGeometry(1, 1, 1, 2, 0.08)
  const keys = boxes.map(([x, kz, width, height]) => key.clone().scale(width, 0.022, height).translate(x, TOP + 0.002, kz))
  part(group, mergeGeometries(keys), solid({ color: '#0b0c0f', roughness: 0.52 }), 2)

  // The letters are one picture, laid just above the keys.
  const canvas = document.createElement('canvas')
  canvas.width = 2048
  canvas.height = 800
  const scale = canvas.width / 2.72
  const context = canvas.getContext('2d')!
  context.fillStyle = '#c9d3ea'
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  for (const [x, kz, , , name] of boxes) {
    context.font = `500 ${name.length > 1 ? 24 : 38}px "Host Grotesk"`
    context.fillText(name, (x + 1.36) * scale, (kz + 0.89) * scale)
  }
  const letters = new CanvasTexture(canvas)
  letters.anisotropy = 8
  part(group, new PlaneGeometry(2.72, canvas.height / scale).rotateX(-Math.PI / 2), new MeshBasicMaterial({ map: letters, transparent: true, opacity: 0.55, depthWrite: false }), 9, 0, TOP + 0.0145, -0.89 + canvas.height / scale / 2)
  return group
}

export type Laptop = {
  group: Group
  keyboard: Group
  /** The picture on the screen once more, to be drawn at full sharpness over the finished room. */
  sharp: Mesh
  /** Puts the sharp picture where the screen is now. */
  placeSharp: () => void
  /** 0 is closed, 1 is open. */
  open: (amount: number) => void
  /** Shows one picture, or a mix while it slides to the next. */
  show: (from: Texture, to: Texture, mix: number, brightness: number) => void
}

/** Shows `from`, `to`, or a mix. The sharp one is smooth at its round corners by itself, because it is drawn without antialiasing. */
const pictureMaterial = (uniforms: Record<string, IUniform>, sharp: boolean) => new ShaderMaterial({
  uniforms,
  transparent: sharp,
  depthTest: !sharp,
  depthWrite: !sharp,
  vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: /* glsl */ `
    uniform sampler2D from, to; uniform float mixed, brightness; varying vec2 at;
    const vec2 size = vec2(${SCREEN.width.toFixed(3)}, ${SCREEN.height.toFixed(4)});
    void main() {
      vec2 corner = abs(at - .5) * size - size * .5 + .05;
      float outside = length(max(corner, 0.)) + min(max(corner.x, corner.y), 0.) - .05;
      float shape = ${sharp ? '1. - smoothstep(-fwidth(outside), 0., outside)' : 'step(outside, 0.)'};
      if (shape <= 0.) discard;
      float swept = smoothstep(0., 1., clamp(mixed * 1.5 - at.x * .5, 0., 1.));
      gl_FragColor = vec4(mix(texture2D(from, at).rgb, texture2D(to, at).rgb, swept) * brightness, shape);
      #include <colorspace_fragment>
    }`,
})

export function makeLaptop(): Laptop {
  const group = new Group()
  const grain = metalGrain()
  // Every part has the grain, even at strength 0. That way they all share one shader, and the first visit loads faster.
  const solid = (look: MeshStandardMaterialParameters) => new MeshStandardMaterial({ bumpMap: grain, bumpScale: 0, ...look })
  const metal = solid({ color: '#7d8492', metalness: 1, roughness: 0.36, bumpScale: 0.12 })

  const base = part(group, slab(WIDTH, DEPTH, 0.115, 0.13, 0.022), metal, 4, 0, 0.012)
  base.rotation.x = -Math.PI / 2
  const keys = keyboard(solid)
  group.add(keys)
  const rim = part(group, slab(1.158, 0.746, 0.002, 0.05, 0), solid({ color: '#1b1d22', roughness: 0.6 }), 3, 0, TOP - 0.0012, 0.68)
  const trackpad = part(group, slab(1.14, 0.72, 0.003, 0.045, 0.001), solid({ color: '#868d9b', metalness: 1, roughness: 0.26 }), 2, 0, TOP - 0.001, 0.68)
  rim.rotation.x = trackpad.rotation.x = -Math.PI / 2

  const lid = new Group()
  lid.position.set(0, TOP - 0.012, -DEPTH / 2 + 0.03)
  group.add(lid)
  part(lid, slab(WIDTH, LID, 0.05, 0.13, 0.02), metal, 4, 0, LID / 2, -0.05)
  part(lid, slab(WIDTH - 0.038, LID - 0.038, 0.006, 0.111, 0), solid({ color: '#040506', roughness: 0.28 }), 1, 0, LID / 2, 0)
  part(lid, new CylinderGeometry(0.045, 0.045, 2.5, 24).rotateZ(Math.PI / 2), solid({ color: '#0c0d10', roughness: 0.5, metalness: 0.6 }), 3, 0, 0, -0.02)

  const uniforms = { from: { value: null as Texture | null }, to: { value: null as Texture | null }, mixed: { value: 0 }, brightness: { value: 0 } }
  const picture = part(lid, new PlaneGeometry(SCREEN.width, SCREEN.height), pictureMaterial(uniforms, false), 0, 0, LID / 2 + 0.01, 0.0075)
  const sharp = new Mesh(picture.geometry, pictureMaterial(uniforms, true))
  sharp.matrixAutoUpdate = false

  // The screen lights the keyboard.
  const spill = new RectAreaLight('#dfe8ff', 0, SCREEN.width, SCREEN.height)
  spill.position.set(0, LID / 2, 0.02)
  spill.rotation.y = Math.PI
  lid.add(spill)

  return {
    group,
    keyboard: keys,
    sharp,
    placeSharp() {
      sharp.matrix.copy(picture.matrixWorld)
      sharp.matrixWorldNeedsUpdate = true
    },
    open: (amount) => { lid.rotation.x = Math.PI / 2 - 0.02 - amount * (Math.PI / 2 + 0.28) },
    show(from, to, mix, brightness) {
      uniforms.from.value = from
      uniforms.to.value = to
      uniforms.mixed.value = mix
      uniforms.brightness.value = brightness
      spill.intensity = brightness * 2.1
    },
  }
}
