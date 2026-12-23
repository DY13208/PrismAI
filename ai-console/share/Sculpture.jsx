import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { SVGLoader } from 'three/addons/loaders/SVGLoader.js'
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'
import { mark } from './mark.mjs'

// A softbox whose brightness fades across its width, so flat faces reflect a gradient and not a flat patch.
function softbox(stops, vertical) {
  const c = Object.assign(document.createElement('canvas'), { width: 256, height: 256 }), g = c.getContext('2d')
  const fill = vertical ? g.createLinearGradient(0, 0, 0, 256) : g.createLinearGradient(0, 0, 256, 0)
  stops.forEach(([at, color]) => fill.addColorStop(at, color))
  g.fillStyle = fill; g.fillRect(0, 0, 256, 256)
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace
  return t
}

function studio(renderer, colour) {
  const room = new THREE.Scene(); room.background = new THREE.Color('#0b0b0d')
  const used = []
  const panel = (w, h, at, power, stops, vertical) => {
    const map = softbox(stops, vertical), geometry = new THREE.PlaneGeometry(w, h)
    const material = new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide }); material.color.setScalar(power)
    const mesh = new THREE.Mesh(geometry, material); mesh.position.set(...at); mesh.lookAt(0, 0, 0)
    room.add(mesh); used.push(map, geometry, material)
  }
  const white = [[0, '#000'], [.45, '#777'], [1, '#fff']]
  const spectrum = [[0, '#8f7bff'], [.22, '#4aa3ff'], [.42, '#3fd6a4'], [.6, '#ffd166'], [.8, '#ff8a4c'], [1, '#ff5d6c']]
  // Left: what the front faces mirror. Right: the sides. Top: the bevels.
  panel(15, 13, [-8, 2.5, 6], 1.5, white)
  panel(9, 11, [8, 2, -4], colour ? 3.2 : 1.3, colour ? spectrum : white, true)
  panel(12, 6, [0, 9, 1], 2.6, colour ? spectrum : [[0, '#fff'], [1, '#666']])
  const pmrem = new THREE.PMREMGenerator(renderer), target = pmrem.fromScene(room, 0.015)
  pmrem.dispose(); used.forEach(u => u.dispose())
  return target
}

function crystalDust(geometry) {
  const pos = geometry.attributes.position, nor = geometry.attributes.normal
  const count = 860, spots = new Float32Array(count * 3), seeds = new Float32Array(count)
  for (let i = 0; i < count; i++) {
    const tri = Math.floor(Math.random() * (pos.count / 3)) * 3
    let u = Math.random(), v = Math.random()
    if (u + v > 1) { u = 1 - u; v = 1 - v }
    const w = 1 - u - v
    const inset = .14 + Math.random() * .28
    for (let k = 0; k < 3; k++) {
      const p = pos.getX(tri) * w + pos.getX(tri + 1) * u + pos.getX(tri + 2) * v
      const q = k === 0 ? p : k === 1
        ? pos.getY(tri) * w + pos.getY(tri + 1) * u + pos.getY(tri + 2) * v
        : pos.getZ(tri) * w + pos.getZ(tri + 1) * u + pos.getZ(tri + 2) * v
      const n = k === 0
        ? nor.getX(tri) * w + nor.getX(tri + 1) * u + nor.getX(tri + 2) * v
        : k === 1
          ? nor.getY(tri) * w + nor.getY(tri + 1) * u + nor.getY(tri + 2) * v
          : nor.getZ(tri) * w + nor.getZ(tri + 1) * u + nor.getZ(tri + 2) * v
      spots[i * 3 + k] = q - n * inset
    }
    seeds[i] = Math.random()
  }
  const cloud = new THREE.BufferGeometry()
  cloud.setAttribute('position', new THREE.BufferAttribute(spots, 3))
  cloud.setAttribute('seed', new THREE.BufferAttribute(seeds, 1))
    const spark = Object.assign(document.createElement('canvas'), { width: 64, height: 64 }), ink = spark.getContext('2d')
  const glow = ink.createRadialGradient(32, 32, 0, 32, 32, 32)
  glow.addColorStop(0, 'rgba(255,255,255,1)'); glow.addColorStop(.35, 'rgba(170,196,255,.85)'); glow.addColorStop(1, 'rgba(170,196,255,0)')
  ink.fillStyle = glow; ink.fillRect(0, 0, 64, 64)
  const map = new THREE.CanvasTexture(spark)
  const material = new THREE.PointsMaterial({ map, color: '#d7e4ff', size: .07, transparent: true, opacity: .95, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, sizeAttenuation: true, alphaTest: .02 })
  const points = new THREE.Points(cloud, material)
  points.renderOrder = 2
  points.userData.map = map
  points.userData.home = spots.slice()
  return points
}

function mountRelief(box) {
  box.classList.add('flat')
  box.querySelector('svg')?.remove()
  const stage = document.createElement('div')
  stage.className = 'relief'
  const layers = 22
  for (let i = 0; i < layers; i++) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    svg.setAttribute('viewBox', '212.5 194 600 600')
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path')
    path.setAttribute('d', mark)
    svg.append(path)
    svg.style.transform = `translateZ(${(i - (layers - 1) / 2) * 3.4}px)`
    const shade = 28 + Math.round((i / (layers - 1)) * 78)
    svg.style.fill = `rgb(${shade} ${shade + 2} ${shade + 6})`
    stage.append(svg)
  }
  box.append(stage)
}

export default function Sculpture({ light }) {
  const host = useRef(null), level = useRef(light), wake = useRef(null)
  level.current = light
  useEffect(() => { wake.current?.() }, [light])
  useEffect(() => {
    const box = host.current
    let renderer
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
      if (!renderer.getContext()) throw new Error('webgl')
    } catch { mountRelief(box); return }
    renderer.toneMapping = THREE.NeutralToneMapping
    box.append(renderer.domElement)
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(26, 1, .1, 60)
    scene.add(new THREE.HemisphereLight(0xffffff, 0xc5c9d2, 1.15))
    const key = new THREE.DirectionalLight(0xffffff, 1.35); key.position.set(-3.2, 5.4, 7.2); scene.add(key)
    const fill = new THREE.PointLight(0xdce7ff, 2.4, 8); fill.position.set(.2, .1, 1.4); scene.add(fill)
    const plain = studio(renderer, false), tinted = studio(renderer, true)

    const shapes = new SVGLoader().parse(`<svg xmlns="http://www.w3.org/2000/svg"><path d="${mark}"/></svg>`).paths.flatMap(p => SVGLoader.createShapes(p))
    let geometry = new THREE.ExtrudeGeometry(shapes, { depth: 120, bevelEnabled: true, bevelSize: 7, bevelOffset: -7, bevelThickness: 7, bevelSegments: 6, curveSegments: 20 })
    geometry.center(); geometry.scale(.005, -.005, .005)
    // Mirroring the y axis turns the triangles inside out; swap two corners of each to restore them.
    for (const name of ['position', 'normal', 'uv']) {
      const a = geometry.attributes[name], n = a.itemSize
      for (let i = 0; i < a.count; i += 3) for (let k = 0; k < n; k++) { const j = (i + 1) * n + k, m = j + n, v = a.array[j]; a.array[j] = a.array[m]; a.array[m] = v }
    }
    const sharp = geometry; geometry = toCreasedNormals(sharp, .7); if (geometry !== sharp) sharp.dispose()
    // The large faces are flat: keep the rounded edges from bending their reflections.
    const at = geometry.attributes.position, nor = geometry.attributes.normal, p = [0, 1, 2].map(() => new THREE.Vector3()), flat = new THREE.Vector3()
    for (let i = 0; i < at.count; i += 3) {
      p.forEach((v, k) => v.fromBufferAttribute(at, i + k))
      flat.subVectors(p[1], p[0]).cross(p[2].sub(p[0])).normalize()
      if (Math.abs(flat.z) > .999) for (let k = 0; k < 3; k++) nor.setXYZ(i + k, 0, 0, Math.sign(flat.z))
    }
    const glass = env => new THREE.MeshPhysicalMaterial({ color: '#b7c2d4', metalness: 0, roughness: .12, transmission: 0, transparent: true, opacity: .76, clearcoat: 1, clearcoatRoughness: .05, envMap: env.texture, envMapIntensity: 1.85, depthWrite: true })
    const base = glass(plain), sheen = glass(tinted)
    Object.assign(sheen, { color: new THREE.Color('#9eb7ff'), transparent: true, opacity: 0, depthFunc: THREE.LessEqualDepth, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })
    const haze = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color: '#8ea0c4', transparent: true, opacity: .16, depthWrite: false }))
    haze.scale.setScalar(.9)
    const body = new THREE.Group(); body.add(haze, new THREE.Mesh(geometry, base), new THREE.Mesh(geometry, sheen))
    const dust = crystalDust(geometry)
    body.add(dust)
    const rim = new THREE.LineSegments(new THREE.EdgesGeometry(geometry, 28), new THREE.LineBasicMaterial({ color: '#5d6d88', transparent: true, opacity: .72, depthTest: false }))
    rim.renderOrder = 3
    body.add(rim)
    scene.add(body)

    const sc = Object.assign(document.createElement('canvas'), { width: 256, height: 256 }), g = sc.getContext('2d')
    const fade = g.createRadialGradient(128, 128, 0, 128, 128, 128)
    fade.addColorStop(0, 'rgba(12,13,18,.62)'); fade.addColorStop(.35, 'rgba(12,13,18,.3)'); fade.addColorStop(.7, 'rgba(12,13,18,.07)'); fade.addColorStop(1, 'rgba(12,13,18,0)')
    g.fillStyle = fade; g.fillRect(0, 0, 256, 256)
    const shadowMap = new THREE.CanvasTexture(sc)
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(5, 2.5), new THREE.MeshBasicMaterial({ map: shadowMap, transparent: true, depthWrite: false, toneMapped: false }))
    floor.rotation.x = -Math.PI / 2; floor.position.y = -1.3; scene.add(floor)

    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    const aim = { x: 0, y: 0 }, pose = { x: 0, y: 0 }
    let raf = 0, seen = true
    const draw = t => {
      raf = 0
      pose.x += (aim.x - pose.x) * .05; pose.y += (aim.y - pose.y) * .05
      const sway = still ? 0 : Math.sin(t / 3400) * .18
      const lift = still ? 0 : Math.sin(t / 2600) * .045
      body.rotation.y = -.62 + sway + pose.x * .16 - level.current * .1
      body.rotation.x = (still ? .04 : Math.sin(t / 4600) * .06) + pose.y * .05
      body.position.y = lift
      floor.rotation.z = body.rotation.y
      camera.position.set(0, .75 + pose.y * .15, 8.2); camera.lookAt(0, -.08, 0)
      sheen.opacity = level.current * .55; sheen.visible = level.current > .001
      rim.material.opacity = .55 + level.current * .25
      rim.material.color.set(level.current > .2 ? '#6d86d8' : '#5d6d88')
      dust.material.opacity = .82 + level.current * .14
      dust.material.color.set(level.current > .2 ? '#c9d8ff' : '#eef3ff')
      haze.material.opacity = .12 + level.current * .1
      haze.material.color.set(level.current > .2 ? '#8eabff' : '#8ea0c4')
      if (!still) {
        const attr = dust.geometry.attributes.position, home = dust.userData.home
        for (let i = 0; i < attr.count; i++) {
          const seed = dust.geometry.attributes.seed.array[i]
          attr.array[i * 3 + 1] = home[i * 3 + 1] + Math.sin(t / 900 + seed * 12) * .018
        }
        attr.needsUpdate = true
      }
      renderer.render(scene, camera)
      if (!still && seen && !document.hidden) raf = requestAnimationFrame(draw)
    }
    const run = () => { if (!raf) raf = requestAnimationFrame(draw) }
    wake.current = run
    const size = () => {
      const w = Math.max(1,box.clientWidth), h = Math.max(1,box.clientHeight)
      renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(w, h)
      camera.aspect = w / h; camera.fov = w / h < .95 ? 2 * Math.atan(Math.tan(13 * Math.PI / 180) * .95 / (w / h)) * 180 / Math.PI : 26
      camera.updateProjectionMatrix(); run()
    }
    const move = e => { if (still) return; aim.x = e.clientX / innerWidth * 2 - 1; aim.y = 1 - e.clientY / innerHeight * 2 }
    const ro = new ResizeObserver(size); ro.observe(box)
    const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) run() }); io.observe(box)
    addEventListener('pointermove', move, { passive: true }); document.addEventListener('visibilitychange', run)
    return () => {
      cancelAnimationFrame(raf); wake.current = null; ro.disconnect(); io.disconnect()
      removeEventListener('pointermove', move); document.removeEventListener('visibilitychange', run)
      for (const x of [geometry, base, sheen, haze.material, dust.geometry, dust.material, dust.userData.map, rim.geometry, rim.material, shadowMap, floor.geometry, floor.material, plain, tinted, renderer]) x.dispose()
      renderer.forceContextLoss(); renderer.domElement.remove()
    }
  }, [])
  return <div ref={host} className="sculpture" aria-hidden="true"><svg viewBox="212.5 194 600 600"><path d={mark} /></svg></div>
}
