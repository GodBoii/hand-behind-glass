// Orthographic skinning and depth-dependent light diffusion, in millimeters.
const Hand = (() => {
  const width = 360,
    height = 500,
    pixels = 1.45,
    ox = 180,
    oy = 320
  const { vertices, pivots, bones, weights, faces } = mesh
  const points = new Float32Array(vertices.length)
  const depth = new Float32Array(width * height)
  const fog = new Float32Array(depth.length),
    near = new Float32Array(depth.length)
  const tmp = new Float32Array(depth.length)
  const identity = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]
  const matrices = Array(25).fill(identity)
  const { sin, cos, min, max } = Math
  const sat = (x) => min(1, max(0, x))
  function bend(i, parent, curl, spread, roll = 0) {
    const x = pivots[i * 3],
      y = pivots[i * 3 + 1],
      z = pivots[i * 3 + 2]
    const a = cos(spread),
      b = sin(spread),
      c = cos(curl),
      d = sin(curl),
      u = cos(roll),
      v = sin(roll)
    const m = matrices[parent],
      r = []
    for (let j = 0; j < 12; j += 4) {
      const h = a * m[j] + b * m[j + 1],
        k = -b * m[j] + a * m[j + 1]
      const l = d * k + c * m[j + 2]
      r[j] = u * h - v * l
      r[j + 1] = c * k - d * m[j + 2]
      r[j + 2] = v * h + u * l
      r[j + 3] = m[j + 3] + (m[j] - r[j]) * x + (m[j + 1] - r[j + 1]) * y + (m[j + 2] - r[j + 2]) * z
    }
    matrices[i] = r
  }
  function pose(t, fold, press, sway, variant) {
    const air = 1 - press
    const breath = sin(t * 1.32 + variant) * air

    bend(1, 0, -0.08, -0.18 + 0.86 * fold, -0.52 - 0.21 * press + 0.36 * fold + 0.045 * breath)
    bend(2, 1, 0.07 * air, 0.12 + 0.42 * fold)
    bend(3, 2, 0.06 * air, 0.12 + 0.085 * breath + 0.04 * fold)
    for (let f = 0; f < 4; f++) {
      const i = 5 + f * 5
      const wave = sin(t * (1.45 + 0.22 * f) + f * 2.1 + variant) + 0.45 * sin(t * 0.76 + f)
      const close = f === 0 ? 0 : sat((fold - 0.055 * (3 - f)) * 1.22)
      const load = sat((press - [0.04, 0, 0.12, 0.21][f]) * 1.3)
      const open = (1 - load) * (1 - close)
      const curl = (0.052 + 0.042 * f + 0.054 * wave) * open
      const spread =
        ([-0.244, -0.083, -0.038, 0.13][f] +
          (f - 1.5) * 0.038 * load +
          open * (0.057 * wave + sway * (0.75 + 0.25 * f))) *
          (1 - fold) -
        0.09 * fold
      bend(i, 0, 0, spread * 0.21)
      bend(
        i + 1,
        i,
        [-0.02, -0.016, -0.068, -0.124][f] + curl * 0.49 + 1.13 * close,
        spread * 0.79 - 0.07 * fold * (f - 1),
      )
      bend(i + 2, i + 1, curl + 1.58 * close - 0.038 * load, 0)
      bend(i + 3, i + 2, curl * 0.55 + 0.96 * close - 0.035 * load, 0)
      matrices[i + 4] = matrices[i + 3]
    }
    for (let i = 0, j = 0; i < vertices.length; i += 3, j += 4) {
      const x = vertices[i],
        y = vertices[i + 1],
        z = vertices[i + 2]
      let X = 0,
        Y = 0,
        Z = 0
      for (let k = j; k < j + 4; k++) {
        const w = weights[k]
        if (!w) continue
        const m = matrices[bones[k]]
        X += w * (m[0] * x + m[1] * y + m[2] * z + m[3])
        Y += w * (m[4] * x + m[5] * y + m[6] * z + m[7])
        Z += w * (m[8] * x + m[9] * y + m[10] * z + m[11])
      }
      // Pads flatten against the plane. The wrist stays behind the heel.
      const pad = sat((-Y - 95) / 45)
      const dist = max(
        0,
        (1 - press) * (40 + 5 * breath + Y * 0.083) +
          press * 12 -
          Z * (1 - 0.7 * fold) +
          max(0, Y + 38) * 0.67 -
          press * pad * 6 +
          fold * pad * (-15 + 8 * press),
      )
      points[i] = ox + X * pixels * (1 + 0.014 * press * pad)
      points[i + 1] = oy + Y * pixels
      points[i + 2] = dist
    }
  }
  function raster() {
    depth.fill(200)
    // Continue the wrist beyond the cropped scan, receding from the pane.
    for (let y = oy; y < height; y++) {
      const h = y - oy,
        r = 40 + h * 0.19,
        c = ox + 5 + h * 0.09
      for (let x = Math.ceil(c - r); x < c + r; x++) {
        depth[y * width + x] = 39 + h * 0.32 + 12 * ((x - c) / r) ** 2
      }
    }
    for (let i = 0; i < faces.length; i += 3) {
      const a = faces[i] * 3,
        b = faces[i + 1] * 3,
        c = faces[i + 2] * 3
      const x = points[a],
        y = points[a + 1],
        z = points[a + 2]
      const bx = points[b] - x,
        by = points[b + 1] - y,
        bz = points[b + 2] - z
      const cx = points[c] - x,
        cy = points[c + 1] - y,
        cz = points[c + 2] - z
      const det = bx * cy - cx * by
      if (Math.abs(det) < 0.0001) continue
      const left = max(0, Math.ceil(x + min(0, bx, cx))),
        right = min(width - 1, x + max(0, bx, cx))
      const top = max(0, Math.ceil(y + min(0, by, cy))),
        bottom = min(height - 1, y + max(0, by, cy))
      for (let py = top; py <= bottom; py++) {
        let u = ((left - x) * cy - (py - y) * cx) / det,
          v = ((py - y) * bx - (left - x) * by) / det
        for (let px = left; px <= right; px++, u += cy / det, v -= by / det) {
          if (u < 0 || v < 0 || u + v > 1) continue
          const n = py * width + px
          depth[n] = min(depth[n], z + u * bz + v * cz)
        }
      }
    }
  }
  // Two separable box passes approximate diffusion without GPU dependencies.
  function blur(buf, r) {
    const k = 1 / (2 * r + 1)
    for (let j = 0; j < height; j++) {
      const row = j * width
      let s = 0
      for (let i = -r; i < width; i++) {
        if (i + r < width) s += buf[row + i + r]
        if (i > r) s -= buf[row + i - r - 1]
        if (i >= 0) tmp[row + i] = s * k
      }
    }
    for (let i = 0; i < width; i++) {
      let s = 0
      for (let j = -r; j < height; j++) {
        if (j + r < height) s += tmp[i + (j + r) * width]
        if (j > r) s -= tmp[i + (j - r - 1) * width]
        if (j >= 0) buf[i + j * width] = s * k
      }
    }
  }
  const image = new ImageData(width, height),
    pads = new Float32Array(depth.length)
  function render(ctx, t, fold, press, sway = 0, variant = 0) {
    pose(t, fold, press, sway, variant)
    raster()
    for (let i = 0; i < depth.length; i++) {
      const d = depth[i]
      fog[i] = sat(1 - d / 86)
      near[i] = sat(1 - d / 34)
      if (press > 0.01) pads[i] = sat(1 - d / 8)
    }
    blur(fog, 17)
    blur(fog, 18)
    blur(near, 4)
    blur(near, 5)
    if (press > 0.01) blur(pads, 1)
    for (let i = 0; i < depth.length; i++) {
      const contact = press > 0.01 ? pads[i] * press : 0
      const a = 1 - (1 - fog[i] * 0.81) * (1 - near[i] * 0.97) * (1 - contact)
      image.data[i * 4 + 3] = 255 * a * min(1, (height - Math.floor(i / width)) / 53)
    }
    ctx.putImageData(image, 0, 0)
  }
  return { render, width, height }
})()
