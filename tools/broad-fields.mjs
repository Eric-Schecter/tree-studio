// The card's aspect ratio sets blade length and width. Coordinates below
// describe the outline and venation independently of that aspect ratio.
const species = {
  //             stalk   base    tip   tooth count, depth   veins   rise
  oval:        [ .083,   .63,    .81,       0,       0,      8,    .19 ],
  serrate:     [ .068,   .54,    .91,      29,     .037,    12,    .18 ],
  birch:       [ .119,   .48,   1.15,      18,     .067,     9,    .25 ],
  poplar:      [ .148,   .37,   1.07,      31,     .032,     6,    .27 ],
  heart:       [ .171,   .48,    .91,       0,       0,      7,    .23 ],
  lance:       [ .058,   .72,    .98,      45,     .021,    19,    .14 ],
  leaflet:     [ .045,   .47,    .49,       0,       0,      6,    .16 ],
  magnolia:    [ .069,   .83,    .55,       0,       0,      9,    .21 ],
}

const clamp = x => Math.max(0, Math.min(1, x))
const line = (distance, width) => Math.exp(-((distance/width)**2))
const fract = x => x - Math.floor(x)

// Saw teeth lean towards the tip, with finer serrations along birch teeth.
function tooth(v) {
  const u = fract(v)
  return Math.min(u/.78, (1-u)/.22) - .5
}

export function broadField(name, x, t, noise) {
  const [stalk, base, tip, teeth, depth, pairs, rise] = species[name]
  const axis = Math.sin(t*4.3)*(.025 + .014*t) + .007*Math.sin(9*t)
  const offset = x - axis, side = Math.sign(offset), u = Math.abs(offset)
  const grain = noise(33*x, 57*t), cloud = noise(5*x, 7*t)
  const y = (t - stalk)/(.987 - stalk)
  const notch = name==='heart' ? .148*(1 - line(u, .29))*(1-clamp(y))**3 : 0
  const s = y + notch + offset*(.021 + .007*Math.sin(t*19)) + grain*.003
  const p = base/(base+tip)
  const b = clamp(s)
  let span = (name==='birch' ? .906 : .925) * (b/p)**base * ((1-b)/(1-p))**tip
  if (name==='birch' || name==='poplar') {
    // Straighten the lower shoulders of the triangular blades.
    span *= 1 - (name==='birch' ? .25 : .13)*clamp(1-b/p)
  }
  if (name==='heart') span *= 1 - .44*line(b-.874,.125)
  if (name==='serrate') span *= 1 - .23*line(b-.906,.095)
  if (name==='magnolia') span *= 1 - .22*line(b-.952,.059)
  const edgePhase = teeth*(s+.018*cloud) + .18*side
  const teethOffset = depth*(tooth(edgePhase) + (name==='birch' ? .49*tooth(edgePhase*3) : 0))
  span *= 1 + teethOffset + .03*cloud + .014*grain + .009*Math.sin(23*t+side)
  // Keep the midrib continuous from the petiole to the leaf tip.
  const stalkWidth = (.028 - .021*t)*(name==='lance' ? 1.4 : 1)
  const width = Math.max(span, stalkWidth)
  const inside = u < width && t < .987
  const rim = clamp(1 - Math.abs(width-u)/.037)
  const midrib = line(u, stalkWidth*.91)
  let vein = midrib, fold = .55*line(u,.066), minor = 0
  if (s>0 && inside) {
    const v = y + grain*.002 + cloud*.008
    const small = name==='lance' || name==='leaflet'
    const radial = name==='poplar' || name==='heart'
    // Arched secondaries taper into the margins. Poplar and tallow also
    // have a pair of stronger veins radiating from the petiole.
    for(let i=0; i<pairs; i++){
      const f = (i+.5)/pairs
      const origin = .91*f + (.18*side + .09*Math.sin(12*f+side))/pairs
      const d = v - origin - rise*u*(.73+.38*u+.25*f+.11*Math.sin(15*f))
      if (Math.abs(d)>.08) continue
      const veinWidth = (small ? .0031 : .0047)*(1-.46*u)*(1-.19*f)
      const ridge = line(d,veinWidth)
      vein = Math.max(vein, (.76-.28*u)*ridge)
      fold = Math.max(fold, .39*line(d,.026))
      const ribs = Math.sin(47*u+21*Math.abs(d)+cloud*2.4)
      minor = Math.max(minor,line(ribs,.24)*line(d,.047))
    }
    if (radial) {
      const d = v - u*(.46+.16*u)
      vein = Math.max(vein,.91*line(d,.009-.005*u))
      fold = Math.max(fold,.53*line(d,.038))
      if (name==='heart') {
        const basal = v + .31*u - .36*u*u
        vein = Math.max(vein,.73*line(basal,.006))
        fold = Math.max(fold,.35*line(basal,.03))
      }
    }
    // A subdued network between major veins prevents a striped look.
    const network = Math.sin(76*v+41*u+cloud*3.2) + Math.cos(65*u-46*v+grain)
    minor = clamp(.68*minor + .31*line(network,.26))
  }
  return {inside,vein,fold,minor,rim}
}
