// The petiole, primary veins and lobe axes share the same insertion point.
// Coordinates are centered on the stalk, with longitudinal t increasing to the tip.
const clamp = x => Math.max(0, Math.min(x, 1))
const ridge = (d, w) => Math.exp(-(d*d)/(w*w))
const aspect = .68

function palmate(base, tips) {
  const lobes = []
  for (const [x, t, width] of tips) {
    for (const side of x ? [-1, 1] : [1]) {
      const dx = aspect*x*side, dy = t-base
      const length = Math.hypot(dx,dy)
      lobes.push({ux:dx/length, uy:dy/length, length, width})
    }
  }
  return {base,lobes}
}
const shapes = {
  maple: palmate(.275, [[0,.985,.151],[.585,.815,.139],[.961,.478,.13],[.705,.145,.098]]),
  plane: palmate(.245, [[0,.985,.238],[.961,.696,.218],[.833,.19,.149]]),
  sweetgum: palmate(.343, [[0,.986,.171],[.963,.603,.168],[.62,.077,.141]]),
}

function lobed(name, x, t, detail) {
  const {base,lobes} = shapes[name]
  const y = t-base
  let edge = (name==='plane' ? .177 : name==='sweetgum' ? .13 : .087) - Math.hypot(x,y)
  let vein=0, minor=0, fold=0
  for (const {ux,uy,length,width} of lobes) {
    const s = (ux*x+uy*y)/length
    if (s<0 || s>=1) continue
    const cross = x*uy-y*ux+.009*Math.sin(s*Math.PI*2+ux*4)*s*(1-s)
    const d = Math.abs(cross)
    if (d>width*1.35) continue
    // Serrations follow the lateral veins, curving towards the lobe tips.
    const lateral = s - d*(1.15+.21*Math.sign(cross)) - d*d*1.12
    const pitch = name==='plane' ? 5 : 11
    const u = lateral*pitch + ux*.53
    const teeth = u-Math.floor(u)
    const serration = Math.min(teeth/.71,(1-teeth)/.29)
    let span
    if (name==='maple') span = (.38+1.93*s)*(1-s)**1.03 + .13*serration*(1-s)
    if (name==='plane') span = Math.min(.74+.87*s,1.46*(1-s)) + (.27*serration-.1)*(1-s)
    if (name==='sweetgum') span = Math.min(.92+.48*s,1.36*(1-s)) + .058*serration*(1-s)
    span = span*width + detail*.004*(1-s)
    edge = Math.max(edge,span-d)
    vein = Math.max(vein,ridge(cross,.0069-.0049*s)*(1-.44*s))
    const reach = clamp(d/.025)
    const branch = ridge(teeth-.71, .0036*pitch/length)
    const network = ridge(Math.sin(156*d+2*Math.sin(u*3)+detail),.31)
    minor = Math.max(minor,reach*(branch*.83+network*.17))
    fold = Math.max(fold,clamp(1-d/Math.max(.001,span))*(.86+.14*Math.cos(u*6.28)))
  }
  return {edge,vein,minor,fold,base}
}

function ginkgo(x,t,detail) {
  const base=.211, y=t-base, r=Math.hypot(x,y)
  // A central cleft, two shallow notches and a scalloped outer margin.
  const angle=Math.atan2(x,y), a=Math.abs(angle)
  const outer=.746-.052*a*a-.163*ridge(a,.061)-.036*ridge(a-.61,.047)
    +.009*Math.sin(26*angle)+.005*Math.sin(53*angle+.3)+.004*detail
  const flare=.46+.89*Math.sqrt(r)
  const edge=Math.min(outer-r,.012+(flare-a)*r,y+.008)
  // Fork each ray in two as it approaches the wider margin.
  const ray=angle/(.65+.74*Math.sqrt(r))+.012*Math.sin(12*r+angle*4)
  let frequency=6, start=0
  for (const fork of [.14,.31,.51]) {
    if (r<fork) break
    frequency*=2
    start=fork
  }
  const split=.25*clamp((r-start)/.085)
  const lane=ray*frequency+(start ? .5 : 0)
  const dist=Math.abs(lane-Math.round(lane))-split
  const vein=ridge(dist,.105)*(.82-.35*clamp(r))
  const minor=ridge(Math.abs(dist)-.22,.058)*.6
  const fold=.5+.35*Math.cos(15*ray)+.14*Math.sin(29*ray+r*3)
  return {edge,vein,minor,fold,base}
}

export function fanField(name,x,t,noise) {
  const detail=noise(42*x,68*t)
  const dx=aspect*x+.011*Math.sin(t*6)+.009*noise(x*3,t*4)
  const y=t+dx*.021+.008*noise(x*5,t*4)
  const leaf=name==='ginkgo'?ginkgo(dx,y,detail):lobed(name,dx,y,detail)
  const stem=.013-.009*t-Math.abs(dx)
  const edge=Math.max(leaf.edge,Math.min(stem,leaf.base+.009-y))
  const inside=edge>=0
  const vein=y<leaf.base ? Math.max(leaf.vein,.94*ridge(dx,.009)) : leaf.vein
  return {inside,vein,fold:leaf.fold,minor:leaf.minor,rim:clamp(1-Math.abs(edge)*55)}
}
