'use client'

import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { graphColor } from '@/lib/cognitive'
import type { GraphData } from './client'

type Options = { rotate: boolean; reduced: boolean; opacity: number; scale: number; distance: number }

export function ThreeCortex({ data, selected, onSelect, onUnavailable, options }: {
  data: GraphData; selected: string | null; onSelect: (id: string) => void; onUnavailable: () => void; options: Options
}) {
  const container = useRef<HTMLDivElement>(null)
  const settings = useRef(options)
  const selection = useRef(selected)
  useEffect(() => { settings.current = options }, [options])
  useEffect(() => { selection.current = selected }, [selected])

  useEffect(() => {
    const element = container.current
    if (!element) return
    let renderer: THREE.WebGLRenderer
    try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'low-power' }) }
    catch { onUnavailable(); return }
    const canvas = renderer.domElement
    canvas.setAttribute('aria-hidden','true')
    element.appendChild(canvas)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75))
    renderer.setClearColor(0x07050e, 1)
    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(44, 1, .1, 2000)
    camera.position.set(0, 10, data.nodes.length > 30 ? 200 : 130)
    const controls = new OrbitControls(camera, canvas)
    controls.minDistance = 8
    controls.maxDistance = 680
    controls.autoRotateSpeed = .65
    const graphIndex = new Map(data.nodes.map((node, index) => [node.id, index]))
    const links = data.edges.flatMap(edge => {
      const from = graphIndex.get(edge.source_id)
      const to = graphIndex.get(edge.target_id)
      return from === undefined || to === undefined ? [] : [[from, to] as const]
    })
    const degree = data.nodes.map((_, index) => links.filter(([from, to]) => from === index || to === index).length)
    const positions = data.nodes.map((_, index) => {
      const angle = index * 2.399963
      const y = data.nodes.length === 1 ? 0 : (index / (data.nodes.length - 1) - .5) * 2
      const radius = (data.nodes.length > 1 ? 13 + Math.sqrt(data.nodes.length) * 3 : 0) * Math.sqrt(1 - y * y)
      return new THREE.Vector3(Math.sin(angle) * radius, y * 27, Math.cos(angle) * radius)
    })
    const speeds = positions.map(() => new THREE.Vector3())
    const matrix = new THREE.Matrix4()
    const color = new THREE.Color()
    const highlightColor = new THREE.Color('#ffffff')
    const sphere = new THREE.SphereGeometry(1, 16, 12)
    const material = new THREE.MeshBasicMaterial()
    const nodes = new THREE.InstancedMesh(sphere, material, positions.length)
    nodes.frustumCulled = false
    nodes.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    scene.add(nodes)

    const linePositions = new Float32Array(links.length * 6)
    const lineColors = new Float32Array(links.length * 6)
    const edgeGeometry = new THREE.BufferGeometry()
    const edgePosition = new THREE.BufferAttribute(linePositions, 3).setUsage(THREE.DynamicDrawUsage)
    const edgeColor = new THREE.BufferAttribute(lineColors, 3).setUsage(THREE.DynamicDrawUsage)
    edgeGeometry.setAttribute('position', edgePosition)
    edgeGeometry.setAttribute('color', edgeColor)
    const edgeMaterial = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false })
    const edges = new THREE.LineSegments(edgeGeometry, edgeMaterial)
    edges.frustumCulled = false
    scene.add(edges)

    const ray = new THREE.Raycaster()
    const pointer = new THREE.Vector2()
    const plane = new THREE.Plane()
    const direction = new THREE.Vector3()
    const impact = new THREE.Vector3()
    const difference = new THREE.Vector3()
    let hover = -1
    let pressed: { index: number; x: number; y: number; moved: boolean } | null = null
    let frame = 0
    let heat = settings.current.reduced ? 0 : 280
    let lastDistance = settings.current.distance
    let focused: string | null = null
    let transitioning = false
    let changed = true
    let lastOptions: Options | undefined
    controls.addEventListener('change', () => { changed = true })

    function resize() {
      if (!element) return
      const width = Math.max(1, element.clientWidth)
      const height = Math.max(1, element.clientHeight)
      camera.aspect = width / height
      camera.updateProjectionMatrix()
      renderer.setSize(width, height)
      changed = true
    }
    const observer = new ResizeObserver(resize)
    observer.observe(element)
    resize()

    function applyRay(event: PointerEvent) {
      const rect = canvas.getBoundingClientRect()
      pointer.set((event.clientX - rect.left) / rect.width * 2 - 1, -(event.clientY - rect.top) / rect.height * 2 + 1)
      ray.setFromCamera(pointer, camera)
    }

    function onPress(event: PointerEvent) {
      if (event.button !== 0) return
      applyRay(event)
      const hit = ray.intersectObject(nodes)[0]?.instanceId
      if (hit === undefined) return
      if (event.pointerType === 'touch') { onSelect(data.nodes[hit].id); return }
      pressed = { index: hit, x: event.clientX, y: event.clientY, moved: false }
      camera.getWorldDirection(direction)
      plane.setFromNormalAndCoplanarPoint(direction, positions[hit])
      controls.enabled = false
      event.stopImmediatePropagation()
      canvas.setPointerCapture(event.pointerId)
    }

    function onMove(event: PointerEvent) {
      applyRay(event)
      if (pressed) {
        if (Math.hypot(event.clientX - pressed.x, event.clientY - pressed.y) > 4) pressed.moved = true
        if (pressed.moved && ray.ray.intersectPlane(plane, impact)) {
          positions[pressed.index].copy(impact)
          speeds[pressed.index].set(0, 0, 0)
          heat = settings.current.reduced ? 0 : 120
          changed = true
        }
      } else {
        const hit = ray.intersectObject(nodes)[0]?.instanceId ?? -1
        if (hover !== hit) { hover = hit; changed = true }
        canvas.style.cursor = hover >= 0 ? 'pointer' : 'grab'
      }
    }

    function onLeave() {
      if (hover !== -1) { hover = -1; changed = true }
    }

    function onRelease(event: PointerEvent) {
      if (!pressed) return
      if (!pressed.moved && event.type !== 'pointercancel') onSelect(data.nodes[pressed.index].id)
      pressed = null
      controls.enabled = true
      if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId)
    }

    function simulate() {
      const separation = settings.current.distance
      for (let a = 0; a < positions.length; a++) {
        for (let b = a + 1; b < positions.length; b++) {
          difference.subVectors(positions[a], positions[b])
          const squared = Math.max(3, difference.lengthSq())
          difference.multiplyScalar(7 / (squared * Math.sqrt(squared)))
          speeds[a].add(difference)
          speeds[b].sub(difference)
        }
      }
      for (const [a, b] of links) {
        difference.subVectors(positions[b], positions[a])
        const distance = Math.max(.1, difference.length())
        difference.multiplyScalar((distance - separation) * .003 / distance)
        speeds[a].add(difference)
        speeds[b].sub(difference)
      }
      positions.forEach((position, index) => {
        if (pressed?.index === index) return
        speeds[index].addScaledVector(position, -.00025).multiplyScalar(.92)
        position.add(speeds[index])
      })
    }

    function render() {
      frame = requestAnimationFrame(render)
      const display = settings.current
      const animated = !display.reduced && (heat > 0 || display.rotate)
      if (!changed && !animated && !transitioning && focused === selection.current && display === lastOptions) return
      changed = false
      lastOptions = display
      if (display.distance !== lastDistance) {
        lastDistance = display.distance
        heat = display.reduced ? 0 : 200
      }
      if (heat > 0 && !display.reduced) { simulate(); heat-- }
      if (focused !== selection.current) {
        focused = selection.current
        transitioning = Boolean(focused)
      }
      const selectedIndex = focused ? graphIndex.get(focused) : undefined
      if (transitioning && selectedIndex !== undefined) {
        difference.subVectors(positions[selectedIndex], controls.target)
        transitioning = difference.lengthSq() > .16
        difference.multiplyScalar(display.reduced || !transitioning ? 1 : .14)
        controls.target.add(difference)
        camera.position.add(difference)
      }
      const current = hover >= 0 ? hover : selectedIndex
      const highlight = new Set<number>()
      if (current !== undefined) {
        highlight.add(current)
        for (const [a, b] of links) {
          if (a === current) highlight.add(b)
          if (b === current) highlight.add(a)
        }
      }
      positions.forEach((p, index) => {
        const size = (1.05 + Math.min(2.4, Math.sqrt(degree[index]) * .47)) * display.scale
        matrix.makeScale(size, size, size).setPosition(p)
        nodes.setMatrixAt(index, matrix)
        color.set(graphColor(data.nodes[index]))
        if (highlight.has(index)) color.lerp(highlightColor, .25)
        else if (current !== undefined) color.multiplyScalar(.55)
        nodes.setColorAt(index, color)
      })
      nodes.instanceMatrix.needsUpdate = true
      if (nodes.instanceColor) nodes.instanceColor.needsUpdate = true
      nodes.computeBoundingSphere()
      links.forEach(([a, b], index) => {
        const offset = index * 6
        positions[a].toArray(linePositions, offset)
        positions[b].toArray(linePositions, offset + 3)
        color.set(a === current || b === current ? '#e8caff' : '#8a65ae')
        color.toArray(lineColors, offset)
        color.toArray(lineColors, offset + 3)
      })
      edgePosition.needsUpdate = true
      edgeColor.needsUpdate = true
      edgeMaterial.opacity = display.opacity
      controls.enableDamping = !display.reduced
      controls.autoRotate = display.rotate && !display.reduced
      controls.update()
      renderer.render(scene, camera)
    }

    canvas.addEventListener('pointerdown', onPress, true)
    canvas.addEventListener('pointermove', onMove)
    canvas.addEventListener('pointerup', onRelease)
    canvas.addEventListener('pointerleave', onLeave)
    canvas.addEventListener('pointercancel', onRelease)
    canvas.addEventListener('webglcontextlost', onUnavailable)
    frame = requestAnimationFrame(render)
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      controls.dispose()
      sphere.dispose()
      material.dispose()
      nodes.dispose()
      edgeGeometry.dispose()
      edgeMaterial.dispose()
      renderer.dispose()
      canvas.remove()
    }
  }, [data, onSelect, onUnavailable])

  return <div className="cortex-three" aria-label="Interactive 3D knowledge graph" ref={container}/>
}
