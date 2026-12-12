// Rebuild the leaf library with Node 22+. No image downloads are needed.
import './oak-texture.mjs'
import './petal-textures.mjs'
import {png,noiseGrid} from './texture-utils.mjs'
import {broadField} from './broad-fields.mjs'
import {fanField} from './fan-fields.mjs'
import {linearField} from './linear-fields.mjs'
import {FOLIAGE} from '../web/foliage.js'

const size=256
function generate(name){
  const fan=['maple','plane','sweetgum','ginkgo'].includes(name)
  const linear=['needle','fir','scale','bamboo','palm','pleat'].includes(name)
  const field=fan?fanField:linear?linearField:broadField
  let seed=38
  for(const letter of name)seed=Math.imul(seed,31)+letter.charCodeAt(0)
  function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
  const noise=noiseGrid(random)
  const height=new Float32Array(size*size),color=[]
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const t=y/size,u=(x+.5)*2/size-1
    const {inside,vein,minor,rim,fold}=field(name,u,t,noise)
    const mottling=noise(x/30,y/33),cells=noise(x/4,y/5),grain=random()-.5
    const pale=.29*vein+.13*minor+.073*rim
    const warm=.07*mottling+.12*t*t
    const green=.854+.12*mottling+.086*cells+.048*grain+.05*t-.082*fold
    color.push([green*.89+pale+warm,green+pale*.68,green*.76+pale*.37-warm*.43,Number(inside)])
    height[y*size+x]=.41*vein+.112*minor+.36*fold+.042*cells+.017*grain
  }
  png(name,size,i=>color[i])
  png(name+'-normal',size,i=>{
    const dx=((height[i-1]||0)-(height[i+1]||0))*1.36
    const dy=((height[i-size]||0)-(height[i+size]||0))*1.36
    const k=.5/Math.hypot(dx,dy,1)
    return [.5+dx*k,.5+dy*k,.5+k,1]
  })
}
for(const name of new Set(Object.values(FOLIAGE).map(f=>f.texture)))if(name!=='oak')generate(name)
