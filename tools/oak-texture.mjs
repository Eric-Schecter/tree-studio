// The original high-resolution oak uses rounded, scalloped lobes.
import {png,noiseGrid} from './texture-utils.mjs'
const N=512
const clamp=x=>Math.min(1,Math.max(0,x))
let seed=38
function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
const noise=noiseGrid(random)
const h=new Float32Array(N*N),albedo=[]
const line=(d,w)=>Math.exp(-(d*d)/(w*w))
const lobes=[[.115,.215,.42],[.225,.352,.68],[.35,.497,.89],[.486,.635,.95],[.625,.766,.83],[.753,.87,.57]]
for(let y=0;y<N;y++)for(let x=0;x<N;x++){
  const t=y/N,dx=x/N-.5-.013*Math.sin(t*6),u=Math.abs(dx)*2
  const cloud=noise(x/59,y/61),fine=noise(x/7,y/7),grain=random()-.5
  const v=t+dx*(.055+.028*Math.cos(29*t))+.006*fine+.0015*grain
  let edge=Math.max(.014,.026-.014*t,.285*Math.sqrt(Math.max(0,1-((v-.85)/.143)**2)))
  let vein=0,fold=0,minor=0
  for(const [a,b,r] of lobes){
    const reach=r*(1+Math.sign(dx)*.038*Math.sin(38*b))
    const s=u/reach
    const center=a+(b-a)*(s*.68+s*s*.32)
    const d=v-center
    const span=.083*Math.sqrt(Math.max(0,1-s*s))*(.85+.22*s)
    if(Math.abs(d)<span)edge=Math.max(edge,reach)
    if(s<1){
      vein=Math.max(vein,line(d,.0038-.002*s))
      fold+=line(d,.021)*(1-s*.55)
      minor=Math.max(minor,line(Math.sin(54*(u-Math.abs(d)*2.4)+cloud*2),.22)*line(d,.046))
    }
  }
  const stem=line(u,.013-.009*t)
  const rim=1-clamp((edge-u)*22)
  const gold=.36*stem+.2*vein+.06*minor+.08*rim
  const shade=.81+.16*cloud+.16*fine+.078*grain+.08*t-.055*fold
  const alpha=u<edge&&t<.993?1:0
  h[y*N+x]=.63*stem+.27*vein+.08*minor+.23*fold+.07*fine+.019*grain
  albedo.push([shade*.89+gold*1.7,shade*.98+gold,shade*.66+gold*.35,alpha])
}
png('oak',N,i=>albedo[i])
png('oak-normal',N,i=>{
  const dx=((h[i-1]||0)-(h[i+1]||0))*1.22,dy=((h[i-N]||0)-(h[i+N]||0))*1.22
  const k=.5/Math.hypot(dx,dy,1)
  return [.5+dx*k,.5+dy*k,.5+k,1]
})
