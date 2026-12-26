const glass = document.querySelector('#glass')
const danger = document.querySelector('#danger')
const toggle = document.querySelector('#toggle')
const contactRing = document.createElement('span')
contactRing.id = 'contact'
contactRing.setAttribute('aria-hidden', 'true')
document.body.append(contactRing)
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x))
const mix = (a, b, t) => a + (b - a) * t
const W = Hand.width,
  H = Hand.height
function surface() {
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  canvas.style.width = '760px'
  canvas.style.height = '1055.56px'
  return canvas.getContext('2d')
}
const master = surface()
glass.append(master.canvas)
let enabled = !reduced.matches,
  mode = 0,
  lastRender = -100,
  lastTime = 0
let fold = 0,
  pressure = 0,
  target = null,
  drag = null,
  over = false
let x,
  y,
  angle = 0,
  raf = 0,
  guests = [],
  touching = false
let mobileCenter,
  mobileScale,
  impactUntil = 0
function measure() {
  const controls = document.querySelector('.actions').getBoundingClientRect().bottom + scrollY
  const base = document.querySelector('.base').getBoundingClientRect().top + scrollY
  mobileScale = Math.min(innerWidth * 0.00116, (base - controls - 36) / 625)
  mobileCenter = (controls + base) / 2 + mobileScale * 104
}
new ResizeObserver(measure).observe(document.querySelector('.hero'))
measure()
function home() {
  return innerWidth <= 650 ? [innerWidth * 0.55, mobileCenter] : [innerWidth * 0.762, innerHeight * 0.56]
}
function size() {
  return innerWidth <= 650 ? mobileScale : Math.min(innerWidth / 1330, innerHeight / 970)
}
function draw(ctx, x, y, r, s, flip = 1, ax = 277, ay = 365) {
  ctx.canvas.style.transform =
    'translate3d(' +
    x +
    'px,' +
    y +
    'px,0) rotate(' +
    r +
    'rad) scale(' +
    s * flip +
    ',' +
    s +
    ') translate(' +
    (-ax - 103) +
    'px,' +
    (-ay - 135) +
    'px)'
}
function run() {
  if (!raf) raf = requestAnimationFrame(frame)
}
// Integrate short, bounded steps so contact is stable on slow displays.
const spring = (value = 0) => ({ value, velocity: 0 })
const grip = spring(),
  point = spring(),
  tilt = spring(-0.15),
  drift = spring()
function step(state, goal, omega, damping, ms) {
  for (let remaining = ms; remaining > 0; remaining -= 5) {
    const seconds = Math.min(remaining, 5) * 0.001
    state.velocity +=
      ((goal - state.value) * omega * omega - 2 * damping * omega * state.velocity) * seconds
    state.value += state.velocity * seconds
  }
  return state.value
}
function frame(now) {
  raf = 0
  const dt = clamp(now - lastTime, 1, 40)
  lastTime = now
  const [tx, ty] = target || home()
  const smooth = (t) => 1 - Math.exp(-dt / t)
  if (x === undefined) {
    x = tx
    y = ty
  }
  const dx = tx - x
  const speed = smooth(drag || touching ? 20 : target ? 68 : 280)
  x += dx * speed
  y += (ty - y) * speed
  angle = step(tilt, clamp(-0.15 + dx * 0.0008, -0.46, 0.34), 18, 0.78, dt)
  fold = clamp(step(point, over ? 1 : 0, 23, 0.87, dt), 0, 1)
  // Let short taps land even when pointerup preceded the next animation frame.
  const contact = drag || touching || now < impactUntil
  pressure = clamp(step(grip, contact ? 1 : 0, contact ? 32 : 17, 0.73, dt), 0, 1)
  const sway = step(drift, clamp(-dx * 0.00055, -0.13, 0.13), 15, 0.62, dt)
  const changing = Math.abs(point.velocity) + Math.abs(grip.velocity) + Math.abs(drift.velocity) > 0.04
  if (changing || now - lastRender > 65) {
    Hand.render(master, now * 0.001, fold, pressure, sway)
    lastRender = now
  }
  const idle = target ? 0 : Math.sin(now * 0.00125)
  const scale = size() * (1 + pressure * 0.025 + idle * 0.007)
  draw(master, x, y + idle * 5, angle, scale, 1, mix(277, 204, fold), mix(365, 8, fold))
  // Stagger the arrivals and distribute their skinning across frames.
  let renderedGuest = false
  for (const g of guests) {
    if (!g.ready) {
      if (renderedGuest) continue
      Hand.render(g.ctx, g.index * 0.83, 0, [1, 0.1, 0.65, 0, 0.38][g.index % 5], 0, g.index)
      g.ready = true
      renderedGuest = true
    }
    const reach = mode === 2
    const k = smooth(reach ? g.lag : 310)
    g.x = mix(g.x, reach ? tx + Math.cos(g.r) * g.offset : g.tx, k)
    g.y = mix(g.y, reach ? ty + Math.sin(g.r) * g.offset : g.ty, k)
    g.anchor = mix(g.anchor, reach ? 135 : 345, k)
    draw(g.ctx, g.x, g.y, g.r - Math.PI / 2, g.s * size(), g.flip, 277, g.anchor)
  }
  if (enabled && !document.hidden) run()
}
function resetGuests() {
  for (const g of guests) g.ctx.canvas.remove()
  guests = []
  mode = 0
  danger.querySelector('span').textContent = "Don't press"
}
function switchEffect(on) {
  enabled = on
  rest()
  document.body.classList.toggle('interactive', on)
  if (!on) resetGuests()
  glass.style.visibility = on ? 'visible' : 'hidden'
  toggle.setAttribute('aria-checked', String(on))
  document.querySelector('#hint').textContent = on ? 'Drag or scroll to explore' : 'Scroll to explore'
  if (on) run()
}
toggle.onclick = () => switchEffect(!enabled)
danger.onclick = () => {
  if (!enabled) switchEffect(true)
  run()
  mode++
  if (mode === 1) {
    for (let i = 0; i < 10; i++) {
      const ctx = surface()

      const r = (i * Math.PI) / 5 + 0.22
      const cx = Math.cos(r),
        cy = Math.sin(r)
      ctx.canvas.style.opacity = 0.79 + (i % 3) * 0.095
      glass.prepend(ctx.canvas)
      guests.push({
        ctx,
        index: i,
        r,
        anchor: 345,
        flip: i % 2 ? 1 : -1,
        s: 0.66 + (i % 4) * 0.085,
        offset: 35 + (i % 4) * 15,
        lag: 165 + i * 39,
        x: (0.5 + cx) * innerWidth,
        y: (0.5 + cy) * innerHeight,
        tx: (0.5 + cx * (i % 2 ? 0.44 : 0.31)) * innerWidth,
        ty: (0.5 + cy * (i % 2 ? 0.46 : 0.34)) * innerHeight,
      })
    }
    danger.querySelector('span').textContent = 'Not again'
  } else if (mode === 2) {
    danger.querySelector('span').textContent = 'Reset hands'
  } else resetGuests()
  document.querySelector('[role=status]').textContent = [
    'Hands cleared',
    'Hands on the glass',
    'Hands following the pointer',
  ][mode]
}
function track(e) {
  if (!enabled || !e.isPrimary) return
  target = [e.clientX, e.clientY]
  if (!drag) over = !!e.target.closest('a,button')
  if (e.pointerType === 'mouse') {
    document.body.classList.toggle('tracking', !over)
    contactRing.style.transform = 'translate3d(' + e.clientX + 'px,' + e.clientY + 'px,0)'
  }
  run()
}
window.addEventListener('pointermove', (e) => {
  track(e)
  if (drag?.id === e.pointerId && !drag.control && e.pointerType !== 'touch') {
    window.scrollTo({ top: drag.scroll + drag.y - e.clientY, behavior: 'instant' })
  }
})
window.addEventListener('pointerdown', (e) => {
  if (!enabled || !e.isPrimary || e.button !== 0) return
  track(e)
  impactUntil = performance.now() + 110
  drag = { id: e.pointerId, y: e.clientY, scroll: scrollY, control: over }
  if (!over && e.pointerType !== 'touch') document.body.setPointerCapture(e.pointerId)
})
function release(e) {
  if (e.pointerId !== drag?.id) return
  drag = null
  if (e.pointerType === 'touch') {
    target = null
    over = false
  }
  run()
}
window.addEventListener('pointerup', release)
window.addEventListener('pointercancel', release)
function rest() {
  document.body.classList.remove('tracking')
  target = null
  over = false
  drag = null
  touching = false
  impactUntil = 0
  if (enabled) run()
}
// Native panning cancels pointer events. Passive touch tracking retains
// contact without replacing the browser's momentum or pinch zoom.
window.addEventListener(
  'touchmove',
  (e) => {
    if (!enabled || e.touches.length !== 1) return
    const finger = e.touches[0]
    touching = true
    target = [finger.clientX, finger.clientY]
    over = false
    run()
  },
  { passive: true },
)
window.addEventListener('touchend', rest)
window.addEventListener('touchcancel', rest)
document.documentElement.addEventListener('pointerleave', rest)
window.addEventListener('blur', rest)
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    resetGuests()
    rest()
  }
})
let viewportWidth = innerWidth
window.addEventListener('resize', () => {
  measure()
  x = undefined
  if (viewportWidth !== innerWidth) {
    viewportWidth = innerWidth
    rest()
    resetGuests()
  }
})
reduced.addEventListener('change', () => switchEffect(!reduced.matches))
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && enabled) run()
})
switchEffect(enabled)
