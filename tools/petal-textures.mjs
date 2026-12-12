// Rebuild with node tools/petal-textures.mjs. x spans the width in [-1,1],
// t runs from the attachment to the tip. Heights are in texel units.
import {png,noiseGrid} from './texture-utils.mjs'

const size=256
const clamp=x=>Math.max(0,Math.min(1,x))
const ridge=(d,width)=>Math.exp(-((d/width)**2))
const mix=(a,b,t)=>a+(b-a)*t

function outline(name,x,t,cloud,detail){
  const u=Math.abs(x)
  const jitter=.012*cloud+.004*detail
  if(name==='cherry'){
    // Two rounded lobes with a small asymmetric V cut between them.
    const width=.106+.826*Math.sin(1.57*clamp(t/.64))**1.43
    const notch=.111*clamp(1-Math.abs(x-.035)/.255)**1.48
    const top=.638+.343*Math.sqrt(1-clamp(u/.932)**2)-notch+.012*x
    return Math.min(width-u+2*jitter,2*(top-t+jitter))
  }
  if(name==='magnolia'){
    const s=clamp((t+.009)/.994)
    const width=.915*Math.sin(Math.PI*s**1.08)**.55
    return width-u+jitter+.027*x*Math.sin(8*t)
  }
  // A short claw opens into a rippled fan. Crape myrtle has a deeper frill.
  const wave=Math.sin(19*x+7*t)+.46*Math.sin(41*x-8*t)+.29*Math.cos(67*x+22*t)
  const s=clamp((t-.1)/.85)
  const rim=clamp(1.9*t)*(name==='ruffle'?.055:.027)
  const width=.076+.76*(s/.65)**1.15*((1-s)/.35)**.62
  const crinkle=rim*(wave+1.5*cloud)+4*jitter
  return Math.min(width-u+crinkle,3*(.951-t)+crinkle)
}

// Major veins grow from the petal base. Fine tributaries fork toward the
// margin at different heights and narrow progressively as they approach it.
function branches(random){
  const paths=[]
  for(let i=-4;i<=4;i++){
    const slope=i*.253+(random()-.5)*.08
    const forks=[]
    for(let k=0;k<5;k++){
      const fork=(k+.17+.6*random())*.16
      const sign=k%2===0?1:-1
      forks.push([fork,sign*(.27+.25*random())])
    }
    paths.push({i,slope,forks})
  }
  return paths
}
function veinsAt(t,paths,waxy){
  const ribs=[]
  for(const {i,slope,forks} of paths){
    const run=.052+t*(1.49-.54*t)
    const axis=slope*run+.019*Math.sin(6*t+3*i)*t
    ribs.push([axis,(.017-.011*t)*(i===0?1.32:1),1-.47*t,true])
    for(const [fork,spread] of forks){
      const d=t-fork
      if(d<0)continue
      const offset=d*spread*(1.1-.8*d)
      const fade=clamp(30*d)*clamp(1-d*1.24)
      ribs.push([axis+offset,.007-.003*t,(.58-.34*t)*fade,false])
    }
  }
  return (x,cloud,detail)=>{
    const v=x+.018*cloud+.006*detail
    let vein=0,fold=0
    for(const [axis,width,strength,major] of ribs){
      const distance=v-axis
      if(Math.abs(distance)>.16)continue
      vein=Math.max(vein,strength*ridge(distance,width))
      if(major)fold+=strength*ridge(distance,width*5)
    }
    const strands=v/(.45+t*(1.4-.55*t))
    const fibre=ridge(Math.sin(102*strands+cloud*2.4+detail*.5),.46)
    const roll=Math.sin(strands*24+cloud*.88)+.47*Math.sin(strands*49+cloud)
    const crease=roll*(waxy?.33:.53)+fold*.53
    return {vein,fibre,crease}
  }
}

// A silk-tree flower is a spray of long, individually tipped filaments.
function silk(x,t){
  let edge=-1,tip=0,thread=0
  for(let i=-9;i<=9;i++){
    const end=.889+.083*Math.sin(17*i+1.4)+.013*Math.cos(5*i)
    const axis=.097*i*(.064+t*(1.46-.57*t))+.048*Math.sin(4*t+i*2.3)*t
    const u=x-axis,d=Math.hypot(u,2*(t-end))
    edge=Math.max(edge,Math.min(.017-.006*t-Math.abs(u),end-t),.022-d)
    tip=Math.max(tip,ridge(d,.021))
    if(t<end)thread=Math.max(thread,ridge(u,.013))
  }
  return [1,.93-.34*t+.085*thread+.29*tip,.92-.12*t-.31*tip,edge,.15*tip+.109*thread]
}

function generate(name){
  let seed=38
  for(const c of name)seed=Math.imul(seed,31)+c.charCodeAt(0)
  function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
  const noise=noiseGrid(random),waxy=name==='magnolia',cherry=name==='cherry'
  const height=new Float32Array(size*size),color=[]
  const paths=branches(random)
  for(let j=0;j<size;j++){
    const t=(j+.5)/size
    const sample=veinsAt(t,paths,waxy)
    for(let i=0;i<size;i++){
      const x=(i+.5)*2/size-1-.023*Math.sin(5*t)
      const cloud=noise(5*x,7*t),detail=noise(29*x,31*t)
      const grain=noise(98*x,174*t)
      let pixel
      if(name==='silk')pixel=silk(x,t)
      else{
        const edge=outline(name,x,t,cloud,detail)
        const {vein,fibre,crease}=sample(x,cloud,detail)
        const rim=ridge(edge,.034)
        const wash=clamp(1-t+.093*cloud)
        const pigment=clamp(wash**2.6+.18*vein+.051*fibre+.035*crease)
        const tissue=.975+.048*cloud+.023*detail+.016*grain+.015*crease+.034*rim
        let rgb
        if(cherry){
          const blush=.075*ridge(Math.abs(x)-.59,.4)*t
          rgb=[tissue+.024-.082*pigment,tissue-.53*pigment-blush,tissue-.27*pigment-.43*blush]
        }else if(waxy){
          const rose=.36*wash**1.25*ridge(x,.195)+.12*wash*ridge(x,.52)
          rgb=[tissue+.015-.047*pigment,tissue-.25*pigment-.64*rose,tissue-.21*pigment-.017*rose]
        }else{
          const streak=name==='flame'?.22*wash:.08*wash
          rgb=[tissue-.11*pigment,tissue-.34*pigment+streak,tissue-.28*pigment+.3*streak]
        }
        const h=.26*vein+.058*fibre+.55*crease+.081*rim+.043*detail+.019*grain
        pixel=[...rgb,edge,h]
      }
      const [r,g,b,edge,h]=pixel
      const fade=clamp(1+edge*24)
      height[j*size+i]=fade*h
      color.push([mix(1,r,fade),mix(1,g,fade),mix(1,b,fade),clamp(.5+edge*99)])
    }
  }
  const key='petal-'+name
  png(key,size,i=>color[i])
  png(key+'-normal',size,i=>{
    const dx=i%size===0||i%size===size-1?0:height[i-1]-height[i+1]
    const dy=i<size||i>=size*(size-1)?0:height[i-size]-height[i+size]
    const scale=.5/Math.hypot(dx,dy,1)
    return [.5+dx*scale,.5+dy*scale,.5+scale,1]
  })
}
for(const name of ['cherry','magnolia','ruffle','flame','silk'])generate(name)
