import * as T from 'three'
import { formEntry, photoEntry } from './opening'
import { wrapIndex } from './swipe'
import { makeStrays, photoOpacity } from './strays'

const turn = Math.PI * 2

function roundedOutline(path, width, height, radius) {
  const x = width / 2, y = height / 2
  path.moveTo(-x + radius, -y)
  path.lineTo(x - radius, -y)
  path.quadraticCurveTo(x, -y, x, -y + radius)
  path.lineTo(x, y - radius)
  path.quadraticCurveTo(x, y, x - radius, y)
  path.lineTo(-x + radius, y)
  path.quadraticCurveTo(-x, y, -x, y - radius)
  path.lineTo(-x, -y + radius)
  path.quadraticCurveTo(-x, -y, -x + radius, -y)
  return path
}

function metalRing(width, height, opening, depth, bevel, z) {
  const shape = roundedOutline(new T.Shape(), width, height, .044)
  shape.holes.push(roundedOutline(new T.Path(), opening, opening, .024))
  const ring = new T.ExtrudeGeometry(shape, {
    depth, bevelEnabled: true, bevelSegments: 2,
    bevelSize: bevel, bevelThickness: bevel, curveSegments: 4,
  })
  ring.translate(0, 0, z)
  return ring
}

// 专供相框使用的反射环境：暖主光 + 冷补光 + 细长灯条，金属边缘才会有锐利高光
function frameEnvironment(renderer) {
  const pmrem = new T.PMREMGenerator(renderer)
  const studio = new T.Scene()
  studio.background = new T.Color('#0a111c')
  const panel = (width, height, position, color, power) => {
    const mesh = new T.Mesh(
      new T.PlaneGeometry(width, height),
      new T.MeshBasicMaterial({ color: new T.Color(color).multiplyScalar(power), side: T.DoubleSide })
    )
    mesh.position.set(...position)
    mesh.lookAt(0, 0, 0)
    studio.add(mesh)
  }
  panel(7.2, 3.4, [-4.6, 2.7, 5.4], '#fff2d8', 5.4)
  panel(4.4, 5.6, [5.1, .9, 4.4], '#cfe2ff', 2.1)
  panel(.62, 7.4, [-1.1, 3.4, -4.9], '#ffffff', 9)
  panel(.34, 6.2, [3.6, -1.4, -3.8], '#ffe4b4', 6.5)
  panel(6.4, 1.1, [0, -3.9, 2.7], '#ffd6a1', 2.8)
  const texture = pmrem.fromScene(studio, .015).texture
  studio.traverse(object => {
    object.geometry?.dispose()
    object.material?.dispose()
  })
  pmrem.dispose()
  return texture
}

// 细密横向拉丝，让平面反射带一点真实金属的粗糙感
function brushedMetal() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 512
  const context = canvas.getContext('2d')
  context.fillStyle = '#8f8f8f'
  context.fillRect(0, 0, 512, 512)
  for (let i = 0; i < 12000; i++) {
    const value = 95 + Math.floor(Math.random() * 110)
    context.fillStyle = `rgba(${value},${value},${value},.22)`
    context.fillRect(0, Math.random() * 512, 512, 1)
  }
  const texture = new T.CanvasTexture(canvas)
  texture.wrapS = texture.wrapT = T.RepeatWrapping
  texture.repeat.set(2, 2)
  return texture
}

function metalFrame(envMap, brushed) {
  const rail = metalRing(1.34, 1.34, 1.182, .102, .025, -.052)
  const lip = metalRing(1.208, 1.208, 1.154, .020, .008, .054)
  const plate = new T.BoxGeometry(1.196, 1.196, .087)
  const artPlane = new T.PlaneGeometry(1.159, 1.159)
  const gold = new T.MeshPhysicalMaterial({
    color: '#e7bd82', metalness: 1, roughness: .33, roughnessMap: brushed,
    envMap, envMapIntensity: 3.1, clearcoat: .65, clearcoatRoughness: .07,
  })
  const polished = new T.MeshPhysicalMaterial({
    color: '#fff0c8', metalness: 1, roughness: .055, envMap, envMapIntensity: 4,
  })
  const backing = new T.MeshStandardMaterial({
    color: '#292e34', metalness: .92, roughness: .3, envMap, envMapIntensity: 1.7,
  })
  const sealPoints = []
  for(let arm = 0; arm < 6; arm++) {
    const angle = arm * turn / 6 + Math.PI / 2
    const x = Math.cos(angle), y = Math.sin(angle)
    sealPoints.push(0, 0, -.046, x * .135, y * .135, -.046)
    sealPoints.push(x * .086, y * .086, -.046, x * .114 - y * .036, y * .114 + x * .036, -.046)
    sealPoints.push(x * .086, y * .086, -.046, x * .114 + y * .036, y * .114 - x * .036, -.046)
  }
  const seal = new T.BufferGeometry()
  seal.setAttribute('position', new T.Float32BufferAttribute(sealPoints, 3))
  const engraving = new T.LineBasicMaterial({ color: '#ad9471', transparent: true, opacity: .75 })

  return {
    make() {
      const pivot = new T.Group()
      const box = new T.Mesh(plate, backing)
      const art = new T.Mesh(artPlane, new T.MeshBasicMaterial({ color: '#b5ac95', toneMapped: false, fog: false }))
      art.position.z = .053
      const metal = [new T.Mesh(rail, gold), new T.Mesh(lip, polished), box, new T.LineSegments(seal, engraving)]
      pivot.add(...metal, art)
      return { pivot, box, art, metal }
    },
    dispose() {
      for (const resource of [rail, lip, plate, artPlane, seal, gold, polished, backing, engraving, brushed, envMap])resource.dispose()
    },
  }
}

/** kind: lite, touch or full (how many strays); look(): the current TreeConfig.tree. */
export function makeGallery(reduce, renderer, { kind, look, centerY }) {
  const root = new T.Group()
  const cards = new Map()
  const ray = new T.Raycaster()
  const pointer = new T.Vector2(), anchor = new T.Vector2()
  const releasePoint = new T.Vector2()
  const desired = new T.Vector3(), preview = new T.Vector3(), projected = new T.Vector3()
  const edge = new T.Vector3(), cameraRight = new T.Vector3(), worldScale = new T.Vector3()
  const spot = new T.Vector3(), aim = new T.Vector3(), cameraInverse = new T.Quaternion(), rootScale = new T.Vector3()
  const facing = new T.Quaternion(), desiredRotation = new T.Quaternion(), pitch = new T.Quaternion()
  const up = new T.Vector3(0, 1, 0)
  const envMap = frameEnvironment(renderer)
  const maxAnisotropy = renderer.capabilities.getMaxAnisotropy()
  const frameModel = metalFrame(envMap, brushedMetal())
  // Stable hit proxy on the card's group, not on the flipping pivot: the thin frame box
  // turns edge-on mid-flip and the ray used to miss it, which dropped the hover.
  const hitPlane = new T.PlaneGeometry(1.34, 1.34)
  const hitMaterial = new T.MeshBasicMaterial({ side: T.DoubleSide })
  const loader = new T.TextureLoader()
  const results = []
  let order = [] // ids in album order
  let hitTargets = [], hovered = null, grabbed = null, tapped = null, selected = null
  let grabbedByHand = false, releasedPhoto = null, pinchLostAt = null
  let lastHitAt = 0
  let anchorRadius = .1
  let holdClock = 0
  let nextPosition = 0
  let pendingLoads = 0, totalLoads = 0
  const readyWaiters = new Set()
  const progressListeners = new Set()
  function notifyLoad() {
    const ratio = totalLoads > 0 ? Math.min(1, (totalLoads - pendingLoads) / totalLoads) : 1
    for (const fn of progressListeners) fn(ratio)
    if (pendingLoads === 0) {
      for (const resolve of readyWaiters) resolve()
      readyWaiters.clear()
    }
  }
  function whenReady(onProgress, timeoutMs = 6000) {
    if (pendingLoads === 0) {
      onProgress?.(1)
      return Promise.resolve()
    }
    if (onProgress) {
      const ratio = totalLoads > 0 ? Math.min(1, (totalLoads - pendingLoads) / totalLoads) : 0
      onProgress(ratio)
      progressListeners.add(onProgress)
    }
    return new Promise(resolve => {
      let done = false
      const finish = () => {
        if (done) return
        done = true
        clearTimeout(timer)
        readyWaiters.delete(finish)
        if (onProgress) progressListeners.delete(onProgress)
        resolve()
      }
      const timer = setTimeout(finish, timeoutMs)
      readyWaiters.add(finish)
    })
  }
  let strays = null, warmed = 0

  // The frames share their materials, so a card fades on copies of its own and gets the shared ones back after.
  function fade(card, opacity) {
    if (opacity >= 1 && !card.faded) return
    if (opacity >= 1) {
      card.metal.forEach((mesh, i) => { mesh.material.dispose(); mesh.material = card.faded[i] })
      card.faded = null
    } else if (!card.faded) {
      card.faded = card.metal.map(mesh => mesh.material)
      for (const mesh of card.metal) { mesh.material = mesh.material.clone(); mesh.material.transparent = true }
    }
    card.faded?.forEach((shared, i) => { card.metal[i].material.opacity = shared.opacity * opacity })
    const art = card.art.material
    if (art.transparent !== opacity < 1) { art.transparent = opacity < 1; art.needsUpdate = true }
    art.opacity = opacity
  }
  function dropStrays() {
    if (!strays) return
    root.remove(strays.points)
    strays.dispose()
    strays = null
  }
  // enter 0..1: the photos' one progress (opening.js). Their strays (strays.js) gather into each frame's shape while
  // the tree builds (formEntry), then, with the topper's burst, fade the cluster into the photo (photoEntry, card.enter).
  function appear(enter, floating) {
    const inOrder = [...cards.values()].sort((a, b) => a.rank - b.rank)
    if (!strays && enter < 1 && inOrder.length) {
      strays = makeStrays(inOrder.map(card => ({ home: card.home, image: card.art.material.map?.image })), kind, look(), centerY)
      root.add(strays.points)
    }
    for (const card of inOrder) {
      const gathered = formEntry(enter, card.rank, cards.size)
      card.enter = photoEntry(enter, card.rank, cards.size)
      const opacity = photoOpacity(card.enter)
      fade(card, opacity)
      card.pivot.visible = opacity > 0
      strays?.place(card.rank, card.group.position, card.group.quaternion, gathered, card.enter)
    }
    if (enter >= 1) return dropStrays()
    // Draw one card unseen on the first, black frames, solid and faded, so its shaders do not compile mid-animation.
    if (enter === 0 && warmed < 2 && inOrder.length) {
      const [card] = inOrder
      card.pivot.visible = true
      card.pivot.scale.setScalar(.001)
      fade(card, warmed ? 0 : 1)
      warmed++
    } else inOrder[0]?.pivot.scale.setScalar(1)
    strays?.frame(floating)
  }

  function update(items) {
    order = items.map(item => item.id)
    const current = new Set(order)
    for (const [id, card] of cards) {
      if (current.has(id)) continue
      root.remove(card.group)
      fade(card, 1)
      card.art.material.map?.dispose()
      card.art.material.dispose()
      cards.delete(id)
    }
    for (const item of items) {
      if (cards.has(item.id)) continue
      const index = nextPosition++
      const angle = index * 2.399963 + .53
      const radius = 8 + Math.floor(index / 8) % 3 * .47
      const home = new T.Vector3(Math.sin(angle) * radius, -3.67 + (index * 7 % 9) * .60, Math.cos(angle) * radius)
      const group = new T.Group()
      group.position.copy(home)
      group.scale.setScalar(.87)
      const frame = frameModel.make()
      frame.box.userData.id = item.id
      group.add(frame.pivot)
      const hit = new T.Mesh(hitPlane, hitMaterial)
      hit.visible = false
      hit.position.z = .06
      hit.userData.id = item.id
      group.add(hit)
      root.add(group)
      const card = {...frame, hit, group, home, index, angle, id: item.id, flipTime: 1, focus: 0, rank: 0, enter: 1, faded: null}
      cards.set(item.id, card)
      totalLoads++
      pendingLoads++
      let settled = false
      const doneLoading = () => {
        if (settled) return
        settled = true
        pendingLoads = Math.max(0, pendingLoads - 1)
        notifyLoad()
      }
      loader.load(item.url, texture => {
        if (cards.get(item.id) !== card) {
          texture.dispose()
          doneLoading()
          return
        }
        texture.colorSpace = T.SRGBColorSpace
        texture.anisotropy = maxAnisotropy
        const ratio = texture.image.width / texture.image.height
        if (ratio > 1) {
          texture.repeat.x = 1 / ratio
          texture.offset.x = (1 - texture.repeat.x) / 2
        } else if (ratio > 0) {
          texture.repeat.y = ratio
          texture.offset.y = (1 - ratio) / 2
        }
        card.art.material.color.set('#ffffff')
        card.art.material.map = texture
        card.art.material.needsUpdate = true
        renderer.initTexture(texture) // the photos all appear at once: upload now, not in that frame
        strays?.paint(card.rank, texture.image)
        doneLoading()
      }, undefined, doneLoading)
    }
    hitTargets = [...cards.values()].map(card => card.hit)
    // They enter from the foot of the tree up, around it.
    ;[...cards.values()].sort((a, b) => a.home.y - b.home.y || a.angle % turn - b.angle % turn).forEach((card, rank) => { card.rank = rank })
    dropStrays()
    if (!cards.has(tapped)) tapped = null
    if (!cards.has(hovered)) hovered = null
    if (!cards.has(grabbed)) grabbed = null
    if (!cards.has(releasedPhoto)) releasedPhoto = null
    if (!cards.has(selected)) selected = null
  }

  function hitTest(camera, x, y) {
    root.updateWorldMatrix(true, true)
    ray.setFromCamera(pointer.set(x, y), camera)
    results.length = 0
    ray.intersectObjects(hitTargets, false, results)
    // Photos still on their way in do not react.
    return results.find(({ object }) => cards.get(object.userData.id).enter >= 1)?.object.userData.id ?? null
  }

  function nearestCard(camera, x, y) {
    let best = null, bestDist = Infinity
    root.updateWorldMatrix(true, false)
    for (const card of cards.values()) {
      if (card.enter < 1) continue
      card.group.getWorldPosition(projected).project(camera)
      if (projected.z > 1) continue
      const dist = Math.hypot(projected.x - x, projected.y - y)
      if (dist < bestDist) {
        bestDist = dist
        best = card.id
      }
    }
    return best
  }

  // The card's on-screen radius when the hover starts (NDC y units, x scaled by aspect):
  // the mouse's sticky zone, since the hovered card flies away from under the pointer.
  function screenRadius(camera, card) {
    card.group.getWorldPosition(projected)
    cameraRight.set(1, 0, 0).applyQuaternion(camera.quaternion)
    card.group.getWorldScale(worldScale)
    edge.copy(projected).addScaledVector(cameraRight, .67 * worldScale.x)
    projected.project(camera)
    edge.project(camera)
    return Math.abs(edge.x - projected.x) * camera.aspect
  }
  function pointerDistance(camera) {
    return Math.hypot((pointer.x - anchor.x) * camera.aspect, pointer.y - anchor.y)
  }

  // Where the enlarged card sits, from the real frustum and canvas size: the whole frame
  // keeps a 7% margin inside the view. Desktop keeps the upstream spot and size and only
  // shrinks or moves when it does not fit; portrait phones centre it in the band between
  // the wish text and the bottom dock, at most 70% of the screen width.
  // view: { width, height, band: { top, bottom } | null } in canvas pixels.
  const previewMargin = .07
  const phoneFrameWidth = .70
  function previewSpot(camera, view) {
    spot.set(.10, -.14, -5.4).applyQuaternion(camera.quaternion).add(camera.position)
    if (!view?.width || !view?.height) return spot
    const { width, height, band } = view
    root.getWorldScale(rootScale)
    const frameSize = 1.34 * 1.3 * rootScale.x
    const focal = height / 2 / Math.tan(T.MathUtils.degToRad(camera.fov / 2)) * camera.zoom
    aim.copy(spot).project(camera)
    let x = (aim.x + 1) / 2 * width, y = (1 - aim.y) / 2 * height
    let size = frameSize * focal / 5.4
    let top = 0, bottom = height
    if (band) {
      top = band.top
      bottom = band.bottom
      x = width / 2
      y = (top + bottom) / 2
    }
    size = Math.min(size, width * (1 - 2 * previewMargin), (bottom - top) * (1 - 2 * previewMargin))
    if (band) size = Math.min(size, width * phoneFrameWidth)
    const half = size / 2
    x = T.MathUtils.clamp(x, width * previewMargin + half, width * (1 - previewMargin) - half)
    y = T.MathUtils.clamp(y, top + (bottom - top) * previewMargin + half, bottom - (bottom - top) * previewMargin - half)
    const depth = frameSize * focal / size
    aim.set(x / width * 2 - 1, 1 - y / height * 2, .5).unproject(camera).sub(camera.position).normalize()
    cameraInverse.copy(camera.quaternion).invert()
    const forward = -projected.copy(aim).applyQuaternion(cameraInverse).z
    spot.copy(camera.position).addScaledVector(aim, depth / forward)
    // A swipe drags the card sideways (pixels).
    if (view.slide) spot.addScaledVector(cameraRight.set(1, 0, 0).applyQuaternion(camera.quaternion), view.slide * depth / focal)
    return spot
  }

  // Touch: a tap pulls a card close. A second press on it goes through swipeTarget instead (scene.js).
  function tap(camera, x, y) {
    const hit = hitTest(camera, x, y)
    tapped = hit
    return hit !== null
  }

  // Swiping between photos. The enlarged card a press at x, y would swipe, or null: touch has to press the card
  // itself; the mouse enlarges by hovering, so it may also still be over the spot the card left.
  function swipeTarget(camera, x, y, touch) {
    const id = touch ? tapped : hovered
    return id && (!touch || hitTest(camera, x, y) === id) ? id : null
  }
  // The enlarged card, and whether a tap (not the mouse) enlarged it.
  const enlarged = () => ({ id: tapped ?? hovered, touch: tapped !== null })
  // The next (step 1) or previous (-1) card in album order, going round at both ends; null when there is no other.
  function neighbour(id, step) {
    const next = order[wrapIndex(order.indexOf(id), step, order.length)]
    return next !== id && cards.get(next).enter >= 1 ? next : null
  }
  // Enlarge another card instead. from: where the mouse press began (NDC); the hover sticks around the whole swipe,
  // so the pointer can go back for the next one.
  function enlarge(camera, id, touch, x, y, from) {
    if (touch) { tapped = id; return }
    hovered = id
    anchor.set(x, y)
    anchorRadius = Math.max(anchorRadius, Math.hypot((x - from.x) * camera.aspect, y - from.y) * 1.2)
    lastHitAt = holdClock
  }

  // input.swipe: a swipe is under way, the enlarged card stays whatever the pointer passes over.
  // floating: uniforms of the strays (strays.js).
  function frame(camera, input, time, dt, orbitAngle, view, enter, floating) {
    if (enter === 0) tapped = null
    // time 在“减少动效”模式下不推进，抓取宽限单独计时
    holdClock += dt
    if (grabbedByHand) {
      if (input.pinch) pinchLostAt = null
      else if (pinchLostAt === null) pinchLostAt = holdClock
    }
    // 手势识别偶尔会漏掉一帧捏合，短暂宽限内仍视为抓着照片
    const pinchGrace = grabbedByHand && pinchLostAt !== null && holdClock - pinchLostAt < .1
    const holding = grabbedByHand
      ? input.hand && (input.pinch || pinchGrace)
      : !input.hand && input.pinch
    if (grabbed && !holding) {
      if (grabbedByHand) {
        releasedPhoto = grabbed
        releasePoint.set(input.x, input.y)
        hovered = null
      }
      grabbed = null
      grabbedByHand = false
      pinchLostAt = null
    }
    const target = !grabbed && input.active ? hitTest(camera, input.x, input.y) : null
    if (input.hand && releasedPhoto && (input.pinch || (input.active && target !== releasedPhoto && releasePoint.distanceToSquared(pointer) > .14**2))) {
      releasedPhoto = null
    }
    const canHover = input.active && !grabbed && !(input.hand && releasedPhoto)
    const hit = canHover ? target : null
    if (input.swipe) {
      lastHitAt = holdClock
    } else if (!canHover) {
      hovered = null
    } else if (!input.hand && hovered && (hit === hovered || pointerDistance(camera) < anchorRadius)) {
      // Mouse: the hovered card flies to the camera and flips, so nothing is left to hit
      // where it was. Keep the hover while the pointer stays within the card's original
      // footprint or rests on the enlarged card.
      lastHitAt = holdClock
    } else if (!input.hand && hovered && !hit) {
      // A short grace after leaving the sticky zone, so grazing an edge does not flicker.
      if (holdClock - lastHitAt > .15) hovered = null
    } else if (hit) {
      if (hit !== hovered) {
        hovered = hit
        anchor.copy(pointer)
        if (!input.hand) anchorRadius = Math.max(.05, screenRadius(camera, cards.get(hit)) * 1.1)
      }
      lastHitAt = holdClock
    } else if (hovered) {
      // 手部光标有细微抖动，短暂丢失命中时保持悬停，避免照片刚碰到就回缩
      const nearAnchor = anchor.distanceTo(pointer) < .2
      if (!nearAnchor || holdClock - lastHitAt > .18) hovered = null
    }
    if (input.hand && input.pinch && tapped) tapped = null
    if (input.pinch && !grabbed) {
      const pick = hovered || (input.hand ? nearestCard(camera, input.x, input.y) : null)
      if (pick) {
        grabbed = pick
        grabbedByHand = Boolean(input.hand)
        pinchLostAt = null
      }
    }
    const selection = tapped || grabbed || hovered
    if (selection && selection !== selected && !reduce) cards.get(selection).flipTime = 0
    selected = selection

    root.getWorldQuaternion(facing).invert().multiply(camera.quaternion)
    // Recomputed every frame in the tree's local space: each card blends between its home
    // and the preview spot by its focus, so the enlarged card tracks the camera exactly while
    // the tree turns instead of trailing behind.
    root.worldToLocal(preview.copy(previewSpot(camera, view)))

    const movement = 1 - Math.exp(-dt * 5.6)
    const alignment = 1 - Math.exp(-dt * 9)
    for (const card of cards.values()) {
      const active = card.id === selected
      desired.copy(card.home)
      if (!reduce) desired.y += Math.sin(time * .92 + card.index * 1.3) * .16
      card.focus = T.MathUtils.damp(card.focus, active ? 1 : 0, 5.6, dt)
      if (card.focus < .0005) card.focus = 0
      desired.lerp(preview, card.focus)
      const tilt = active ? 0 : Math.sin(orbitAngle + card.angle) * .36
      desiredRotation.copy(facing).multiply(pitch.setFromAxisAngle(up, tilt))
      card.group.position.lerp(desired, card.focus > 0 ? 1 : movement)
      card.group.quaternion.slerp(desiredRotation, alignment)
      card.group.scale.setScalar(T.MathUtils.damp(card.group.scale.x, active ? 1.3 : .87, 5.6, dt))

      if (card.flipTime < 1) {
        card.flipTime = Math.min(1, card.flipTime + dt / .76)
        const eased = T.MathUtils.smoothstep(card.flipTime, 0, 1)
        card.pivot.rotation.y = eased < 1 ? eased * turn : 0
      }
    }
    if (enter < 1 || strays) appear(enter, floating)
    return Boolean(selected)
  }

  return {
    root, update, frame, tap, hitTest, swipeTarget, enlarged, neighbour, enlarge, whenReady,
    dispose() {
      pendingLoads = 0
      notifyLoad()
      progressListeners.clear()
      update([])
      frameModel.dispose()
      hitPlane.dispose()
      hitMaterial.dispose()
    },
  }
}
