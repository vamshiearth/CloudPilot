import {
  ACESFilmicToneMapping, BackSide, BoxGeometry, Color, DoubleSide, Group, HalfFloatType, LinearMipmapLinearFilter, Mesh, MeshBasicMaterial,
  PerspectiveCamera, PlaneGeometry, PMREMGenerator, RGBFormat, Scene, ShaderMaterial, SpotLight, SRGBColorSpace, Texture, UnsignedInt101111Type,
  Vector2, Vector3, WebGLRenderer, WebGLRenderTarget,
} from 'three'
import type { IUniform } from 'three'
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js'
import { CARD, makeCards } from './cards'
import type { CardId, Place } from './cards'
import { makeLaptop } from './laptop'
import { along, clamp, ease, lerp, pause, settle } from './motion'

/** What is on the laptop at each stop. After the last one it goes back to Home. */
const SCREENS = ['app-home', 'app-tasks', 'app-team', 'app-costs', 'app-activity']

/** Where the camera is and what it looks at, then how far the picture is moved right and down. */
const STOPS = [
  [-0.35, 1.55, 7.6, 0, 0.74, -0.7, 0, 0],
  [-1.75, 1.75, 4.9, -0.1, 1.02, -1.0, 0.19, 0.01],
  [1.35, 1.5, 4.9, 0.05, 1.02, -1.0, 0.2, 0.01],
  [-1.2, 1.25, 4.8, -0.05, 1.04, -1.1, 0.19, 0.01],
  [1.1, 1.95, 4.9, 0.05, 1.02, -1.0, 0.19, 0.01],
  [0, 1.8, 0.95, 0, 1.115, -1.34, 0, 0],
]
export const LAST_STOP = STOPS.length - 1

const OPENING: [CardId, Omit<Place, 'alpha'>][] = [
  ['money', { x: -2.02, y: 1.86, z: -0.35, turn: 0.46, lean: -0.03, scale: 1 }],
  ['task-doing', { x: 2.06, y: 2.02, z: -0.25, turn: -0.46, lean: -0.03, scale: 1.02 }],
  ['project', { x: -2.62, y: 1.02, z: 0.35, turn: 0.52, lean: 0.02, scale: 0.86 }],
  ['joined', { x: 2.02, y: 1.12, z: 0.75, turn: -0.4, lean: 0.02, scale: 0.88 }],
  ['alert', { x: 1.12, y: 2.44, z: -1.7, turn: -0.16, lean: -0.05, scale: 0.92 }],
  ['due', { x: -1.05, y: 2.5, z: -1.7, turn: 0.18, lean: -0.05, scale: 0.92 }],
]

/** The browser unpacks these pictures away from the main thread, so nothing waits for them. */
async function load(name: string, premultiplyAlpha: 'none' | 'premultiply' = 'none') {
  const picture = await fetch(`/img/${name}.webp`).then((response) => response.blob())
  const texture = new Texture(await createImageBitmap(picture, { imageOrientation: 'flipY', premultiplyAlpha, colorSpaceConversion: 'none' }))
  texture.flipY = false
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 4
  texture.needsUpdate = true
  return texture
}

/** Studio light: a cool strip on one side and a warm one on the other. */
function studio(renderer: WebGLRenderer) {
  const scene = new Scene()
  const light = (size: [number, number, number], at: [number, number, number], color: string, power: number, side: typeof DoubleSide | typeof BackSide = DoubleSide) => {
    const mesh = new Mesh(new BoxGeometry(...size), new MeshBasicMaterial({ color: new Color(color).multiplyScalar(power), side }))
    mesh.position.set(...at)
    scene.add(mesh)
  }
  light([80, 50, 80], [0, 0, 0], '#0a0d16', 0.55, BackSide)
  light([0.4, 7, 22], [-24, 9, -6], '#5f8bff', 15)
  light([0.4, 6, 18], [25, 8, -7], '#ff7d4d', 11)
  light([20, 0.3, 3], [0, 19, -9], '#eaf0ff', 10)
  light([30, 3.4, 0.3], [0, 9, -30], '#4a72ff', 2.2)
  light([5, 5, 0.3], [-10, 14, 24], '#cfdcff', 2.2)
  const generator = new PMREMGenerator(renderer)
  const texture = generator.fromScene(scene, 0.015).texture
  generator.dispose()
  return texture
}

const NOISE = 'float noise(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }'

/** Milliseconds between two pictures on this screen: about 17 on most, 7 on a fast one. When it can't tell, as in a tab in the background, it expects a fast one. */
async function measureRefresh() {
  const times: number[] = []
  await new Promise<void>((done) => {
    setTimeout(done, 700)
    const next = (now: number) => { times.push(now); if (times.length < 20) requestAnimationFrame(next); else done() }
    requestAnimationFrame(next)
  })
  const gaps = times.slice(1).map((time, i) => time - times[i]).sort((a, b) => a - b)
  return gaps.length < 12 ? 8 : clamp(gaps[gaps.length >> 1], 4, 17)
}

const flat = (fragmentShader: string, uniforms: Record<string, IUniform>) => {
  const mesh = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({
    uniforms, fragmentShader, depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0., 1.); }',
  }))
  mesh.frustumCulled = false
  mesh.renderOrder = -2
  return mesh
}

/** Smears the mirrored room up and down, the way a polished desk does. */
const SMEAR = /* glsl */ `
  uniform sampler2D mirrored; varying vec2 at;
  void main() {
    vec3 seen = vec3(0.); float total = 0.;
    for (int i = -6; i <= 6; i++) { float s = float(i) / 6., weight = exp(-s * s * 1.6); seen += texture2D(mirrored, at + vec2(sin(float(i) * 2.1) * .016, s * .042)).rgb * weight; total += weight; }
    gl_FragColor = vec4(seen / total, 1.);
  }`

/** A quarter of the size, for the blur behind the glass cards. */
const SHRINK = /* glsl */ `
  uniform sampler2D room; varying vec2 at;
  void main() {
    vec2 step = 1. / vec2(textureSize(room, 0));
    gl_FragColor = (texture2D(room, at + step) + texture2D(room, at - step) + texture2D(room, at + step * vec2(1., -1.)) + texture2D(room, at + step * vec2(-1., 1.))) * .25;
  }`

/**
 * Turns light into colors for the screen, and smooths jagged edges on the way (FXAA). The usual way, MSAA, takes
 * longer than drawing the whole room on a laptop's built-in graphics. A little noise keeps steps out of the dark walls.
 */
const DEVELOP = /* glsl */ `
  uniform sampler2D room; varying vec2 at; ${NOISE}
  float brightest(vec3 c) { return max(c.r, max(c.g, c.b)); }
  vec3 seen(vec2 p) { vec3 c = texture2D(room, p).rgb; return c / (1. + brightest(c)); }
  float luma(vec3 c) { return sqrt(dot(c, vec3(.3, .59, .11))); }
  vec3 film(vec3 c) {
    c = mat3(.59719, .076, .0284, .35458, .90834, .13383, .04823, .01566, .83777) * c;
    c = (c * (c + .0245786) - .000090537) / (c * (.983729 * c + .432951) + .238081);
    return clamp(mat3(1.60475, -.10208, -.00327, -.53108, 1.10813, -.07276, -.07367, -.00605, 1.07602) * c, 0., 1.);
  }
  void main() {
    vec2 step = 1. / vec2(textureSize(room, 0));
    vec3 here = seen(at);
    float nw = luma(seen(at + step * vec2(-1., 1.))), ne = luma(seen(at + step)), sw = luma(seen(at - step)), se = luma(seen(at + step * vec2(1., -1.))), middle = luma(here);
    float low = min(middle, min(min(nw, ne), min(sw, se))), high = max(middle, max(max(nw, ne), max(sw, se)));
    if (high - low > max(.03, high * .09)) {
      vec2 along = vec2(sw + se - nw - ne, nw + sw - ne - se) * vec2(1., -1.);
      along = clamp(along / (min(abs(along.x), abs(along.y)) + max((nw + ne + sw + se) * .03, .008)), -8., 8.) * step;
      vec3 near = .5 * (seen(at - along / 6.) + seen(at + along / 6.));
      vec3 far = near * .5 + .25 * (seen(at - along * .5) + seen(at + along * .5));
      float l = luma(far);
      here = l < low || l > high ? near : far;
    }
    vec3 color = film(here / (1. - brightest(here)) * ${(1.08 / 0.6).toFixed(4)});
    color = mix(color * 12.92, 1.055 * pow(color, vec3(1. / 2.4)) - .055, vec3(greaterThan(color, vec3(.0031308))));
    gl_FragColor = vec4(color + (noise(gl_FragCoord.xy) - .5) / 255., 1.);
  }`

/** Copies the finished room to the page. */
const COPY = 'uniform sampler2D room; varying vec2 at; void main() { gl_FragColor = vec4(texture2D(room, at).rgb, 1.); }'

/** A dark, polished desk. It shows the mirrored room, more at a flat angle. */
const deskMaterial = (reflection: Texture, resolution: IUniform) => new ShaderMaterial({
  transparent: true,
  uniforms: { reflection: { value: reflection }, resolution },
  vertexShader: 'varying vec3 place; void main() { vec4 world = modelMatrix * vec4(position, 1.); place = world.xyz; gl_Position = projectionMatrix * viewMatrix * world; }',
  fragmentShader: /* glsl */ `
    uniform sampler2D reflection; uniform vec2 resolution; varying vec3 place; ${NOISE}
    void main() {
      float shine = .02 + .17 * pow(1. - clamp(normalize(cameraPosition - place).y, 0., 1.), 4.2);
      vec2 under = (place.xz - vec2(0., .05)) / vec2(1.9, 1.4);
      vec3 wood = vec3(.0048, .0056, .0085) * (.7 + .6 * noise(floor(place.xz * 150.))) * (1. - .75 * exp(-dot(under, under) * 1.1));
      gl_FragColor = vec4(wood + texture2D(reflection, gl_FragCoord.xy / resolution).rgb * shine, 1. - smoothstep(9., 17., length(place.xz * vec2(.8, 1.))));
    }`,
})

const wallMaterial = () => new ShaderMaterial({
  depthWrite: false,
  vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: /* glsl */ `
    varying vec2 at; ${NOISE}
    float glow(vec2 p, vec2 middle, vec2 size) { vec2 d = (p - middle) / size; return exp(-dot(d, d)); }
    void main() {
      vec2 p = (at - .5) * vec2(60., 26.);
      vec3 color = vec3(.0018, .0021, .0034) + vec3(.010, .021, .066) * glow(p, vec2(-7.5, -6.5), vec2(8.5, 5.5)) + vec3(.062, .022, .011) * glow(p, vec2(8.5, -7.5), vec2(7., 4.2));
      gl_FragColor = vec4(max(color + (noise(gl_FragCoord.xy) - .5) * .0016, 0.), 1.);
    }`,
})

/** How many points to draw: for the room, and for the sharp picture on top of it. The first one is the best looking. */
const QUALITY = [[3e6, 6e6], [2.2e6, 4.2e6], [1.6e6, 3.7e6], [1.2e6, 3.4e6], [0.9e6, 2.8e6], [0.6e6, 1.4e6]]

export type Room = {
  /** Draws the film at `p`, `seconds` after it started, with the pointer at `lookX`, `lookY` (-0.5 to 0.5). */
  draw: (p: number, dt: number, seconds: number, lookX: number, lookY: number) => void
  dispose: () => void
}

/**
 * The dark room with the laptop. Throws when the browser has no WebGL, or when `left` says the visitor went on
 * to another page: on a slow computer the rest of the work would hold up what they went to.
 *
 * A frame has three steps: the mirrored room (small, then smeared), the room itself, and on top of it, at full
 * sharpness, only what needs that: the app on the screen and the glass cards.
 */
export async function buildRoom(stage: HTMLElement, calm: boolean, left: AbortSignal): Promise<Room> {
  left.throwIfAborted()
  const renderer = new WebGLRenderer({ antialias: false, depth: false, powerPreference: 'high-performance' })
  renderer.toneMapping = ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.08
  RectAreaLightUniformsLib.init()
  const refreshTime = measureRefresh()
  const goOn = () => {
    if (!left.aborted) return
    renderer.dispose()
    renderer.forceContextLoss()
    left.throwIfAborted()
  }

  const [screens, pictures] = await Promise.all([
    Promise.all(SCREENS.map((name) => load(name))),
    Promise.all((Object.keys(CARD) as CardId[]).map(async (id) => [id, await load(`card-${id}`, 'premultiply')] as const)),
    document.fonts.load('500 30px "Host Grotesk"'),
  ])
  goOn()

  const scene = new Scene()
  scene.background = new Color('#050609')
  const surroundings = studio(renderer)
  scene.environment = surroundings
  scene.environmentIntensity = 0.85
  const camera = new PerspectiveCamera(30, 1, 0.1, 80)
  const world = new Group() // everything the desk mirrors
  scene.add(world)
  for (const [color, power, x, y, z] of [['#6d95ff', 260, -7, 4.5, -5.5], ['#ff8455', 210, 7, 3.8, -5]] as const) {
    const lamp = new SpotLight(color, power, 30, 0.5, 1, 2)
    lamp.position.set(x, y, z)
    lamp.target.position.set(0, 0.2, 0)
    world.add(lamp, lamp.target)
  }
  const laptop = makeLaptop()
  const wall = new Mesh(new PlaneGeometry(60, 26), wallMaterial())
  wall.position.set(0, 7, -16)
  wall.renderOrder = 5
  world.add(laptop.group, wall)

  // Small numbers with a wide range of light. The fallback takes twice the memory.
  const light = renderer.extensions.has('EXT_color_buffer_float') ? { type: UnsignedInt101111Type, format: RGBFormat } : { type: HalfFloatType }
  const mirrored = new WebGLRenderTarget(8, 8, light)
  const smeared = new WebGLRenderTarget(8, 8, { ...light, depthBuffer: false })
  const drawn = new WebGLRenderTarget(8, 8, light)
  const small = new WebGLRenderTarget(8, 8, { ...light, depthBuffer: false, generateMipmaps: true, minFilter: LinearMipmapLinearFilter })
  const developed = new WebGLRenderTarget(8, 8, { depthBuffer: false })
  const roomSize = { value: new Vector2(1, 1) }
  const fullSize = { value: new Vector2(1, 1) }
  const blur = { value: 0 }

  const desk = new Mesh(new PlaneGeometry(60, 40), deskMaterial(smeared.texture, roomSize))
  desk.rotation.x = -Math.PI / 2
  desk.renderOrder = 6
  scene.add(desk)
  const steps = [
    { mesh: flat(SMEAR, { mirrored: { value: mirrored.texture } }), to: smeared },
    { mesh: flat(SHRINK, { room: { value: drawn.texture } }), to: small },
    { mesh: flat(DEVELOP, { room: { value: drawn.texture } }), to: developed },
  ]
  const [smear, shrink, develop] = steps
  const apply = ({ mesh, to }: (typeof steps)[number]) => { renderer.setRenderTarget(to); renderer.render(mesh, camera) }
  const front = new Scene()
  const cards = makeCards(Object.fromEntries(pictures) as Record<CardId, Texture>, { room: { value: small.texture }, resolution: fullSize, blur }, calm)
  laptop.sharp.renderOrder = -1
  front.add(flat(COPY, { room: { value: developed.texture } }), laptop.sharp, cards.group)

  let width = 0
  let height = 0
  let quality = 0
  function resize() {
    width = stage.clientWidth
    height = stage.clientHeight
    if (!width || !height) return
    const [roomScale, fullScale] = QUALITY[quality].map((points) => Math.min(window.devicePixelRatio, 2, Math.sqrt(points / (width * height))))
    renderer.setPixelRatio(fullScale)
    renderer.setSize(width, height, false)
    renderer.getDrawingBufferSize(fullSize.value)
    camera.aspect = width / height
    const [w, h] = [Math.round(width * roomScale), Math.round(height * roomScale)]
    drawn.setSize(w, h)
    developed.setSize(w, h)
    small.setSize(Math.ceil(w / 4), Math.ceil(h / 4))
    roomSize.value.set(w, h)
    mirrored.setSize(Math.ceil(w / 3), Math.ceil(h / 3))
    smeared.setSize(Math.ceil(w / 3), Math.ceil(h / 3))
    blur.value = Math.max(0, Math.log2(3.5 * roomScale))
  }

  function placeCards(p: number, age: number, now: number, phone: boolean) {
    cards.hideAll()
    cards.finishTask(ease(0.98, 1.08, p))

    // 0: around the laptop
    const opening = 1 - ease(0.12, 0.55, p)
    const out = ease(0.1, 0.6, p)
    OPENING.forEach(([id, at], i) => {
      const come = calm ? 1 : settle(1.5 + i * 0.13, 2.7 + i * 0.13, age)
      const y = phone && at.y > 1.5 ? at.y + 0.42 : at.y
      cards.put(id, {
        ...at, x: at.x * (phone ? 0.46 : 1) * lerp(0.35, 1, come) * (1 + out * 0.5), y: lerp(1.1, y, come), z: lerp(-1.2, at.z, come) + out * 1.2,
        turn: at.turn! * (phone ? 0.5 : 1), scale: at.scale * (phone ? 0.84 : 1), alpha: opening * come,
      }, now)
    })

    // 1: a task moves across the board to Done
    const plan = ease(0.55, 0.85, p) * (1 - ease(1.18, 1.45, p))
    if (plan > 0.01) {
      const t = ease(0.86, 1.12, p)
      cards.put('task-doing', { x: phone ? lerp(-0.42, 0.4, t) : lerp(-1.62, 0.42, t), y: lerp(phone ? 2.15 : 1.62, 1.34, t) + Math.sin(t * Math.PI) * 0.16, z: lerp(-0.35, -0.55, t), turn: lerp(0.4, 0.05, t), lean: -0.04, scale: lerp(1, 0.82, t), alpha: plan }, now)
      cards.put('project', { x: phone ? 0.45 : -1.15, y: phone ? 2.5 : 2.12, z: -0.9, turn: 0.34, lean: -0.02, scale: 0.86, alpha: plan }, now)
    }

    // 2: three people, three roles
    ;(['role-owner', 'role-admin', 'role-member'] as const).forEach((id, i) => {
      const alpha = ease(1.52 + i * 0.06, 1.86 + i * 0.06, p) * (1 - ease(2.18, 2.45, p))
      cards.put(id, { x: (phone ? -0.7 + i * 0.7 : -2.02 + i * 0.8) + (1 - alpha) * 0.4, y: (phone ? 2.1 : 1.6) - i * 0.03, z: phone ? 0.1 : -0.25 + i * 0.24, turn: 0.06 - i * 0.05, scale: phone ? 0.7 : 0.84, alpha }, now)
    })
    cards.put('joined', { x: phone ? 0 : -1.35, y: phone ? 2.62 : 2.18, z: -0.5, scale: 0.84, alpha: ease(1.95, 2.1, p) * (1 - ease(2.2, 2.45, p)) }, now)

    // 3: the month, and the day that stands out
    const costs = ease(2.52, 2.86, p) * (1 - ease(3.18, 3.45, p))
    cards.put('money', { x: (phone ? -0.2 : -1.42) - (1 - costs) * 0.5, y: phone ? 2 : 1.52, z: -0.35, turn: phone ? 0.14 : 0.36, lean: -0.02, scale: 1.02, alpha: costs }, now)
    cards.put('alert', { x: phone ? 0.25 : -0.92, y: phone ? 1.36 : 1.02, z: 0.22, turn: phone ? 0.1 : 0.24, scale: 0.84, alpha: ease(2.86, 3.05, p) * (1 - ease(3.18, 3.45, p)) }, now)

    // 4: the history fills up
    ;(['event-1', 'event-2', 'event-3', 'event-4', 'event-5'] as const).forEach((id, i) => {
      const come = ease(3.5 + i * 0.075, 3.8 + i * 0.075, p)
      cards.put(id, { x: phone ? -0.12 : -1.12 - i * 0.06, y: (phone ? 1.35 : 1.02) + i * 0.285 - (1 - come) * 0.3, z: 0.1 - i * 0.14, turn: 0.02, lean: -0.02, scale: 0.8, alpha: come * (1 - ease(4.18, 4.45, p)) }, now)
    })
  }

  const eye = new Vector3()
  const target = new Vector3()
  let age = 0
  let slowFrames = 0

  function draw(p: number, seconds: number, lookX: number, lookY: number) {
    const phone = width < 760
    const near = 1 - ease(4.2, LAST_STOP, p) // 0 when the screen fills the window

    laptop.open(calm ? 1 : settle(0.15, 2, age))
    const homeAgain = p > 4.3
    const from = homeAgain ? 4 : clamp(Math.floor(p), 0, 3)
    laptop.show(screens[from], screens[homeAgain ? 0 : from + 1], homeAgain ? ease(4.35, 4.62, p) : ease(0.34, 0.74, p - from), calm ? 1 : ease(1, 2, age))
    placeCards(p, age, seconds, phone)

    const [x, y, z, tx, ty, tz, right, down] = along(STOPS, p)
    target.set(tx, ty, tz)
    eye.set(x, y, z).sub(target)
    if (phone) eye.multiplyScalar(lerp(1, lerp(1.62, 1.8, ease(0, 1, p)), near))
    else if (camera.aspect < 1.5) eye.multiplyScalar(lerp(1, 1.5 / camera.aspect, near))
    if (!calm) eye.multiplyScalar(1 + (1 - settle(0, 2.6, age)) * 0.1)
    eye.add(target)
    eye.x += lookX * 0.75 * near
    eye.y = Math.max(0.35, eye.y - lookY * 0.4 * near)
    camera.position.copy(eye)
    camera.lookAt(target)
    camera.setViewOffset(width, height, phone ? 0 : -right * width, (phone ? 0.1 : down) * height * near, width, height)

    if (p < 4.6) {
      desk.visible = laptop.keyboard.visible = false
      world.scale.y = -1
      renderer.setRenderTarget(mirrored)
      renderer.render(scene, camera)
      world.scale.y = 1
      desk.visible = laptop.keyboard.visible = true
      apply(smear)
    }
    renderer.setRenderTarget(drawn)
    renderer.render(scene, camera)
    laptop.placeSharp()
    apply(shrink)
    apply(develop)
    renderer.setRenderTarget(null)
    renderer.render(front, camera)
  }

  /** Milliseconds the graphics card needs for one frame. It is the extra time of five frames over one, because reading a point back takes time too. */
  function frameCost() {
    const gl = renderer.getContext()
    const point = new Uint8Array(4)
    const time = (frames: number) => {
      const start = performance.now()
      for (let i = 0; i < frames; i++) draw(1 + (i % 3), 0, 0, 0)
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, point)
      return performance.now() - start
    }
    time(1) // wakes the graphics card up
    const one = time(1)
    return one > 40 ? one : (time(5) - one) / 4
  }

  // Get everything ready before the first visible frame, a bit at a time, so that nothing stops later.
  resize()
  for (const texture of screens) { renderer.initTexture(texture); await pause(); goOn() }
  for (const [, picture] of pictures) renderer.initTexture(picture) // these are small
  cards.showAll()
  renderer.setRenderTarget(drawn)
  await renderer.compileAsync(scene, camera)
  goOn()
  for (const { mesh, to } of steps) { renderer.setRenderTarget(to); await renderer.compileAsync(mesh, camera); goOn() }
  renderer.setRenderTarget(null)
  await renderer.compileAsync(front, camera)
  age = 9

  // Find the best quality that leaves the page enough of every frame, on this screen and this graphics card.
  const refresh = await refreshTime
  goOn()
  const interval = refresh * Math.ceil(6.5 / refresh) // above 150 pictures a second, every second one is enough
  const allowed = interval * 0.55
  const lower = () => quality < QUALITY.length - 1
  for (let cost = frameCost(); lower() && cost > allowed; quality++) cost *= QUALITY[quality + 1][0] / QUALITY[quality][0]
  resize()
  await pause()
  goOn()
  if (lower() && frameCost() > allowed) { quality++; resize() }

  // Go past every stop once, so nothing is new to the graphics card later.
  for (const p of [0, 1, 2, 3, 4]) { await pause(); goOn(); draw(p, 0, 0, 0) }
  age = 0

  const observer = new ResizeObserver(() => { if (stage.clientWidth !== width || stage.clientHeight !== height) resize() })
  observer.observe(stage)
  stage.append(renderer.domElement)

  return {
    draw(p, dt, seconds, lookX, lookY) {
      if (!width || !height) return
      age += dt
      draw(p, seconds, lookX, lookY)

      // A computer that got busy gets fewer points instead of fewer frames, but never so few that it looks blurry.
      slowFrames = dt * 1000 > interval * 1.8 && age > 3 ? slowFrames + 1 : Math.max(0, slowFrames - 0.6)
      if (slowFrames > 20 && quality < QUALITY.length - 2) {
        slowFrames = 0
        quality++
        resize()
      }
    },
    dispose() {
      observer.disconnect()
      for (const root of [scene, front, ...steps.map(({ mesh }) => mesh)]) root.traverse((object) => {
        if (!(object instanceof Mesh)) return
        object.geometry.dispose()
        for (const material of [object.material].flat()) material.dispose()
      })
      for (const texture of [...screens, ...pictures.map(([, picture]) => picture), surroundings, mirrored, smeared, drawn, small, developed]) texture.dispose()
      renderer.dispose()
      renderer.domElement.remove()
    },
  }
}
