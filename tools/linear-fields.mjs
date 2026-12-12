// The blade axis is longitudinal. Needles have a waxy cuticle and pale
// stomatal bands, while grass and palm blades have many parallel veins.
const ridge=(d,w)=>Math.exp(-(d*d)/(w*w))
const clamp=x=>Math.max(0,Math.min(1,x))
export function linearField(name,x,t,noise){
  const veinNoise=noise(23*x,3*t),erosion=noise(39*x,51*t)
  const dx=x+.019*Math.sin(5*t)+.018*noise(x*2,t*6),u=Math.abs(dx)
  const edgeNoise=.012*erosion+.012*veinNoise
  let span,vein,fold,minor
  if(name==='scale'){
    // Close-set cypress scales overlap in opposite pairs.
    const height=4.7*t-.74*u
    const ring=height-Math.floor(height)
    span=(.82+.12*Math.sin(ring*3.14))*(1-t**3)**.52
    vein=.56*ridge(dx,.12)+.24*ridge(ring-.14,.053)
    fold=.75*ring*(1-u)
    minor=.7*ridge(ring-.86,.105)
  }else if(name==='needle'||name==='fir'){
    const flat=name==='fir'
    const tip=flat?Math.sqrt(clamp(1-((t-.87)/.13)**2)):clamp((1-t)/.37)**.83
    span=(flat?.87:.80)*(.69+.31*clamp(t*7))*(t<.87&&flat?1:tip)
    if(flat)span-=.24*ridge(t-1,.009)
    vein=flat?.36*ridge(u-.37,.135):.57*ridge(u,.096)
    fold=flat?.5*ridge(dx,.19):.84*clamp(1-u/.8)
    minor=.62*ridge(u-.43,.045)+.24*ridge(Math.sin(33*x),.38)
  }else{
    const pleated=name==='pleat',bamboo=name==='bamboo'
    const axis=u+.009*veinNoise
    if(pleated){
      span=.07+.87*(1-(1-t)**1.6)
      // The fan ribs end in two slightly uneven, split points.
      span*=clamp((1-t-.103*ridge(dx,.21)-.015*erosion)/.051)
    }else if(bamboo){
      span=.938*Math.sin(Math.PI*t**.79)**.66+.053*(1-t)
    }else{
      span=.91*(.77+.23*Math.sin(t*Math.PI))*clamp((1-t)/.42)**.81
      span-=.24*ridge(t-.69+.088*(1-u),.006)*clamp((x-.35)*3)
    }
    const frequency=pleated?7:bamboo?12:16
    const ribs=Math.sin((axis+.028*t*t)*Math.PI*frequency)
    vein=.91*ridge(dx,.037)+.19*ridge(u-.11,.016)
    fold=pleated?.5+.39*Math.cos(dx*7.6):.68*ridge(dx,.09)+.18*(1-u)
    minor=.56*ridge(ribs,.25)+.18*ridge(Math.sin(2.1*frequency*x*Math.PI),.38)
  }
  span+=edgeNoise
  const inside=u<span&&t<.995
  return {inside,vein,fold,minor,rim:clamp(1-Math.abs(u-span)*28)}
}
