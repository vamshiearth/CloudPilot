import { DoubleSide, Group, Mesh, PlaneGeometry, ShaderMaterial } from 'three'
import type { IUniform, Texture } from 'three'

/** Width and height of every card picture, in the pixels it was drawn at. See scripts/images. */
export const CARD = {
  'task-doing': [380, 145], 'task-done': [380, 145], project: [340, 130], money: [440, 308], alert: [400, 91], joined: [400, 92], due: [270, 159],
  'role-owner': [316, 228], 'role-admin': [316, 228], 'role-member': [316, 228],
  'event-1': [470, 92], 'event-2': [470, 92], 'event-3': [470, 92], 'event-4': [470, 92], 'event-5': [470, 92],
} satisfies Record<string, [number, number]>
export type CardId = keyof typeof CARD
export type Place = { x: number; y: number; z: number; turn?: number; lean?: number; scale: number; alpha: number }

const vertexShader = /* glsl */ `
  varying vec2 at; varying vec3 facing, place;
  void main() {
    at = uv;
    facing = normalize(mat3(modelMatrix) * normal);
    vec4 world = modelMatrix * vec4(position, 1.);
    place = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }`

// Smoked glass: the room behind it, blurred and bent at the edge, with a bright rim and the drawing on top.
const fragmentShader = /* glsl */ `
  uniform sampler2D picture, next, room; uniform vec2 resolution, size; uniform float alpha, swap, blur;
  varying vec2 at; varying vec3 facing, place;
  const float RADIUS = 24.;
  float outside(vec2 p) { vec2 q = abs(p) - size * .5 + RADIUS; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - RADIUS; }
  void main() {
    vec2 p = (at - .5) * size;
    float d = outside(p), soft = max(fwidth(d), .6), shape = 1. - smoothstep(-soft, soft * .3, d);
    if (shape < .004) discard;
    vec2 outward = normalize(vec2(outside(p + vec2(1., 0.)) - outside(p - vec2(1., 0.)), outside(p + vec2(0., 1.)) - outside(p - vec2(0., 1.))) + 1e-5);
    float edge = smoothstep(-16., 0., d), aspect = resolution.y / resolution.x;
    vec2 bent = gl_FragCoord.xy / resolution - outward * edge * edge * .03 * vec2(aspect, 1.);
    vec3 behind = vec3(0.);
    for (int i = 0; i < 6; i++) { float a = float(i) * 1.0472; behind += textureLod(room, bent + vec2(cos(a) * aspect, sin(a)) * .0135, blur).rgb / 6.; }
    vec3 eye = normalize(cameraPosition - place), n = normalize(facing);
    float grazing = pow(1. - abs(dot(n, eye)), 3.);
    float light = dot(behind, vec3(.2, .7, .1));
    vec3 glass = behind * .55 / (1. + light * 5.5) + vec3(.0085, .010, .0145) + vec3(.020, .023, .034) * at.y * at.y + grazing * .06;
    float lit = clamp(dot(outward, normalize(vec2(-.5, .85))), 0., 1.), warm = pow(clamp(dot(outward, normalize(vec2(.8, -.6))), 0., 1.), 3.);
    vec3 rim = mix(vec3(.10, .12, .17), vec3(1.05, 1.12, 1.3), lit * lit) + vec3(1., .42, .2) * warm * .55;
    glass += rim * smoothstep(-2.1, -.7, d) * .62 + vec3(.5, .6, .9) * edge * edge * .05;
    gl_FragColor = vec4(glass, 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    vec4 drawn = mix(texture2D(picture, at), texture2D(next, at), swap);
    vec3 ink = drawn.a > 0. ? drawn.rgb / drawn.a : vec3(0.);
    gl_FragColor.rgb = mix(gl_FragColor.rgb, pow(clamp(ink, 0., 1.), vec3(1. / 2.2)), drawn.a);
    gl_FragColor.a = shape * alpha;
  }`

export function makeCards(pictures: Record<CardId, Texture>, shared: { room: IUniform<Texture>; resolution: IUniform; blur: IUniform<number> }, calm: boolean) {
  const group = new Group()
  const meshes = new Map<CardId, Mesh<PlaneGeometry, ShaderMaterial>>()
  const phases = new Map<CardId, number>()
  for (const id of Object.keys(CARD) as CardId[]) {
    if (id === 'task-done') continue // the other side of task-doing
    const [width, height] = CARD[id]
    const material = new ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false, side: DoubleSide, vertexShader, fragmentShader,
      uniforms: {
        picture: { value: pictures[id] }, next: { value: pictures[id === 'task-doing' ? 'task-done' : id] }, swap: { value: 0 },
        ...shared, size: { value: [width, height] }, alpha: { value: 0 },
      },
    })
    const mesh = new Mesh(new PlaneGeometry(width * 0.003, height * 0.003), material)
    mesh.visible = false
    group.add(mesh)
    phases.set(id, meshes.size * 1.9)
    meshes.set(id, mesh)
  }

  return {
    group,
    hideAll: () => meshes.forEach((mesh) => { mesh.visible = false }),
    showAll: () => meshes.forEach((mesh) => { mesh.visible = true }),
    finishTask: (amount: number) => { meshes.get('task-doing')!.material.uniforms.swap.value = amount },
    /** Puts a card somewhere, floating a little so the room feels alive. */
    put(id: CardId, { x, y, z, turn = 0, lean = 0, scale, alpha }: Place, now: number) {
      const mesh = meshes.get(id)!
      if (alpha < 0.01) return
      const phase = phases.get(id)!
      const sway = calm ? 0 : 1
      mesh.visible = true
      mesh.position.set(x, y + Math.sin(now * 0.7 + phase) * 0.025 * sway, z)
      mesh.rotation.set(lean + Math.sin(now * 0.5 + phase) * 0.012 * sway, turn + Math.cos(now * 0.43 + phase) * 0.02 * sway, 0)
      mesh.scale.setScalar(scale)
      mesh.material.uniforms.alpha.value = alpha
    },
  }
}
