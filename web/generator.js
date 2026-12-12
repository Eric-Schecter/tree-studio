import {PROFILES,FLOWERS} from './profiles.js'

const tau=2*Math.PI, up=[0,1,0], zero=[0,0,0]
const add=([x,y,z],[a,b,c],s=1)=>[x+a*s,y+b*s,z+c*s]
const diff=(a,b)=>add(a,b,-1)
const unit=v=>{const n=Math.hypot(...v)||1;return v.map(x=>x/n)}
const cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a]
const ray=(a,y=0)=>[Math.cos(a),y,Math.sin(a)]
const mix=(a,b,t)=>add(a,diff(b,a),t)
const series=(n,fn)=>Array.from({length:n+1},(_,i)=>fn(i/n,i))

export function generate(kind,seed,progress=()=>{}) {
  let state=seed
  function rand(a=0,b=1) {
    let t=state=(state+0x6d2b79f5)|0
    t=Math.imul(t^t>>>15,t|1)
    t^=t+Math.imul(t^t>>>7,t|61)
    return a+(b-a)*((t^t>>>14)>>>0)/4294967296
  }
  const count=(a,b)=>Math.floor(rand(a,b+1))
  const profile=PROFILES[kind], flowers=FLOWERS[kind]
  const palm=['palm','coconut','datepalm','fanpalm'].includes(kind)
  const bamboo=['bamboo','fernleaf','moso'].includes(kind)
  const bark=palm?'palm':bamboo?'bamboo':kind==='oak'?'oak':'wood'
  const wood={oak:[1,1,1],birch:[1,1,.94],plane:[.58,.54,.36],pine:[.46,.18,.08]}
  const stem=wood[kind] || (palm?[.38,.26,.15]:bamboo?[.17,.39,.09]:profile?[.29,.18,.11]:[.19,.11,.05])
  const greens=kind==='oak'?[[.05,.16,.02],[.135,.31,.045]]:profile?.[6] ||
    (palm?[[.05,.25,.06],[.13,.35,.06]]:bamboo?[[.03,.14,.03],[.07,.25,.05]]:[[.014,.084,.04],[.058,.192,.087]])
  const colors=[stem,bamboo?[.21,.31,.08]:[.18,.106,.055],...greens,flowers?.[0]||[.21,.395,.085]]
  const h=rand(5.6,6.45), phase=rand(0,tau), spiral=rand(2.28,2.52)
  const joints=[]
  // Each branch rotates about its attachment. Accumulate leaf area up the tree.
  function joint(parent,base,birth,flex,direction,leaf=false) {
    const id=joints.length
    joints.push({parent,base,birth,flex,dir:direction,leaf,phase:rand(0,tau),mass:0})
    return id
  }
  let rows=new Float32Array(10*32768), used=0
  const indices=colors.map(()=>[])
  const min=[Infinity,Infinity,Infinity],max=min.map(x=>-x)
  function vertex(id,p,n,u=0,v=0) {
    if (used===rows.length) {const old=rows;rows=new Float32Array(used*2);rows.set(old)}
    for(let k=0;k<3;k++) {
      min[k]=Math.min(min[k],p[k]);max[k]=Math.max(max[k],p[k])
      rows[used+k]=p[k]; rows[used+k+3]=n[k]
    }
    rows[used+6]=u;rows[used+7]=v;rows[used+8]=id
    used+=10
    return used/10-1
  }
  function tube(id,path,radius,sides=6,mat=0,flare=false) {
    let side,dist=0
    const tris=indices[mat]
    for(let i=0;i<path.length;i++) {
      const t=i/(path.length-1),p=path[i],r=radius(t),axis=unit(diff(path[Math.min(i+1,path.length-1)],path[Math.max(0,i-1)]))
      if(i)dist+=Math.hypot(...diff(p,path[i-1]))
      side=side?unit(cross(cross(axis,side),axis)):unit(cross(axis,Math.abs(axis[1])>.9?[1,0,0]:up))
      const other=cross(axis,side)
      for(let j=0;j<=sides;j++) {
        const a=j*tau/sides, n=add(add(zero,side,Math.cos(a)),other,Math.sin(a))
        const lobes=flare?1+.19*Math.cos(7*a+phase)*Math.exp(-11*t)+.032*Math.sin(5*a+t*9):1
        const k=vertex(id,add(p,n,r*lobes),n,j/sides,dist/Math.max(.55,radius(.4)*9))
        if(i&&j)tris.push(k-sides-2,k-sides-1,k,k-sides-2,k,k-1)
      }
    }
    const k=used/10-sides-1
    for(let j=1;j<sides-1;j++)tris.push(k,k+j,k+j+1)
  }
  function blade(id,base,end,width,mat,fold=.27) {
    const d=diff(end,base), w=unit(cross(d,up)), mid=mix(base,end,.46)
    const n=unit(cross(w,d)), tip=add(mid,n,width*fold)
    const i=vertex(id,base,n)
    vertex(id,add(mid,w,width),unit(add(n,w,fold)))
    vertex(id,end,n)
    vertex(id,add(mid,w,-width),unit(add(n,w,-fold)))
    vertex(id,tip,n)
    indices[mat].push(i,i+1,i+4,i+1,i+2,i+4,i+2,i+3,i+4,i+3,i,i+4)
    joints[id].mass+=width*Math.hypot(...d)
  }
  // Small needles have no visible midrib at this scale. A tapered blade
  // keeps the same projected area without four triangles per needle.
  function needle(id,p,end,width,mat) {
    const d=diff(end,p),w=unit(cross(d,up)),n=unit(cross(w,d))
    const i=vertex(id,add(p,w,width),unit(add(n,w,.24)))
    vertex(id,end,n)
    vertex(id,add(p,w,-width),unit(add(n,w,-.24)))
    indices[mat].push(i,i+1,i+2)
    joints[id].mass+=width*Math.hypot(...d)
  }
  function leaf(id,p,size,style) {
    const a=rand(0,tau),d=unit(ray(a,rand(-.85,.83))),w=ray(a+Math.PI/2),m=rand()<.33?3:2
    if(style==='compound') {
      const end=add(p,d,size*1.45)
      tube(id,[p,end],t=>.004-.002*t,3,1)
      for(let j=0;j<4;j++)for(const sign of [-1,1]){
        const b=mix(p,end,j/4)
        blade(id,b,add(b,add(w,d,sign*.47),sign*size*.62),size*.135,m)
      }
    } else if(['fan','lobed','palmate','needle'].includes(style)) {
      const fan=style==='fan', needle=style==='needle'
      for(let i=-2;i<=2;i++) {
        const axis=unit(add(d,w,i*(fan?.63:.49)))
        blade(id,p,add(p,axis,size*(1-.1*Math.abs(i))),size*(needle?.036:fan?.245:.182),m)
      }
    } else {
      const end=add(p,d,size)
      if(style!=='oak')return blade(id,p,end,size*(style==='lance'?.103:.29),m)
      // A folded six-sided leaf with a broad lobed tip, sharing the midrib.
      const side=unit(cross(d,up)),n=unit(cross(side,d))
      const mid=add(p,d,size*.45),tip=add(p,d,size*.76)
      const i=vertex(id,p,n)
      for(const sign of [1,-1]) {
        const normal=unit(add(n,side,sign*.44))
        vertex(id,add(mid,side,sign*size*.39),normal)
        vertex(id,add(tip,side,sign*size*.29),normal)
      }
      vertex(id,end,n)
      vertex(id,add(mid,n,size*.1),n)
      indices[m].push(i,i+1,i+6,i+1,i+2,i+6,i+2,i+5,i+6,i+5,i+4,i+6,i+4,i+3,i+6,i+3,i,i+6)
      joints[id].mass+=size*size*.37
    }
  }
  function trunk(path,r,flex=.014) {
    const id=joint(-1,path[0],0,flex,phase)
    tube(id,path,t=>r*(1.04-.94*t+.63*Math.exp(-23*t)),22,0,true)
    for(let j=0;j<8;j++) {
      const v=ray(j*tau/8+phase+rand(-.23,.23)),span=r*rand(1.8,3.2)
      tube(id,series(5,t=>add(add(path[0],v,r*.52+span*t),up,r*(1.95*(1-t)**3-.07))),t=>r*(.61-.58*t),9)
    }
    return id
  }
  function broadleaf() {
    const [width,start,rise,hang,girth,style]=profile
    const r=h*.028*girth, oak=kind==='oak', spread=rand(.86,1.1)
    const top=['silk','flame','banyan','maple'].includes(kind)?.62:oak?.88:kind==='baobab'?.8:1
    const curve=ray(phase),bend=ray(phase+1.8)
    const path=series(40,t=>add(add([0,h*top*t,0],curve,h*.041*Math.sin(t*5)),bend,h*.024*Math.sin(t*8)))
    const root=trunk(path,r)
    const total=oak?count(22,27):count(22,30)
    const stems=[path]
    if(kind==='myrtle')for(let j=0;j<3;j++){
      const v=ray(phase+j*spiral)
      const stem=path.map((p,i)=>add(p,v,h*.17*i/40))
      stems.push(stem);tube(root,stem,t=>r*(.83-.78*t),9)
    }
    function spray(parent,p,angle,birth,len) {
      const v=ray(angle),q=add(add(p,v,len),up,len*rand(.36,1.2))
      const end=add(add(q,v,len*.34),up,hang?-h*hang*rand(.4,1):len*.32)
      const id=joint(parent,p,birth,.085,angle)
      tube(id,[p,q,end],t=>.013-.011*t,4,1)
      const bud=joint(id,flowers?end:q,birth+rand(.9,1.7),.013,angle,true)
      const amount=flowers?3:style==='compound'?4:hang>.2?13:style==='oak'?count(10,14):count(6,9)
      for(let j=0;j<amount;j++){
        const u=(j+rand())/amount
        const at=hang?mix(q,end,u):u<.75?mix(p,q,u/.75):mix(q,end,(u-.75)*4)
        leaf(bud,at,h*(style==='oak'?rand(.033,.053):rand(.026,.047))*(style==='compound'?.74:1),style)
      }
      if(flowers) {
        const [,size,n]=flowers
        for(let j=0;j<n;j++)blade(bud,end,add(end,ray(j*tau/n,kind==='magnolia'?1.1:.36),size*1.26),size*.56,4)
      }
    }
    for(let j=0;j<total;j++){
      const t=(j+rand())/total,angle=phase+j*spiral+rand(-.31,.31)
      const b=stems[j%stems.length][Math.round(40*(start+t*(1-start)*.99))]
      const v=ray(angle),w=ray(angle+Math.PI/2)
      const length=h*width*spread*(1-.76*t**1.53)*rand(.75,1.12)
      const lift=h*rise*(1-.73*t)*rand(.74,1.16)
      const birth=.7+t*3.7, limb=joint(root,b,birth,.034,angle)
      const arch=rand(-.26,.26)*length, kink=rand(-.076,.076)*length
      const line=series(8,u=>add(add(add(b,v,length*u),up,lift*(.47*u+.53*u*u)+kink*Math.sin(7*u)),w,arch*Math.sin(Math.PI*u)+kink*Math.sin(8*u)))
      const girth=r*(oak?.425:.43)*(1-.71*t)
      tube(limb,line,u=>girth*(1-.91*u+.33*Math.exp(-18*u)),9)
      for(let k=2;k<=8;k++){
        if(rand()<.09)continue
        const p=line[k],a=angle+(k%2?1:-1)*rand(.53,1.5),axis=ray(a)
        const span=h*rand(.061,.148)*Math.min(1,width*3.1)
        const q=add(add(p,axis,span),up,h*rand(.022,.093))
        const id=joint(limb,p,birth+k*.24,.067,a)
        const mid=add(mix(p,q,.5),w,rand(-.063,.063))
        tube(id,[p,mid,q],u=>.022-.018*u,5,1)
        const twigs=oak?count(4,6):count(3,5)
        for(let l=1;l<=twigs;l++){
          const x=l/twigs
          spray(id,x<.5?mix(p,mid,x*2):mix(mid,q,x*2-1),a+l*spiral,birth+k*.24+1+x,h*rand(.037,.082))
        }
        if(kind==='banyan'&&k%3===0)tube(id,[q,[q[0],q[1]*.15,q[2]]],u=>.021-.013*u,5)
      }
      progress((j+1)/total)
    }
  }
  function conifer() {
    const line=series(80,t=>add([0,t*h,0],ray(phase),.18*t*t))
    const root=trunk(line,.115)
    const rows=({cypress:20,cedar:10,redwood:16}[kind]||14)+count(-1,1)
    for(let j=0;j<rows;j++){
      const t=.145+j*.82/(rows-1),b=line[Math.round(t*80)],n=count(7,10)
      for(let i=0;i<n;i++){
        const a=phase+j*spiral+i*tau/n+rand(-.16,.16),d=ray(a),w=ray(a+tau/4)
        const len=h*(.035+.31*(1-t)**.83)*rand(.84,1.1)*({cypress:.34,cedar:1.32,redwood:.8}[kind]||1)
        const tilt=.18+({spruce:-.34,cedar:-.2,cypress:1.25}[kind]||0)
        const path=series(10,u=>add(add(b,d,u*len),up,len*(-.2*Math.sin(Math.PI*u)+tilt*u*u)))
        const id=joint(root,b,.5+t*4,.097,a)
        tube(id,path,u=>.008+len*.016*(1-u),5)
        const bud=joint(id,b,2+t*4,0,a,true)
        for(let k=1;k<=10;k++)for(const s of [-1,1]){
          const p=path[k],axis=unit(add(add(d,w,s*1.21),up,rand(.08,.4)))
          const q=add(p,axis,len*(.47-.032*k)*rand(.82,1.15))
          tube(id,[p,q],u=>.008-.006*u,3,1)
          for(let m=0;m<6;m++)for(const sign of [-1,1]){
            const at=mix(p,q,m/6),v=unit(add(add(axis,cross(up,axis),sign*1.65),up,rand(.05,1)))
            needle(bud,at,add(at,v,rand(.09,.18)*(kind==='redwood'?.65:1)),.021,count(2,3))
          }
        }
      }
      progress((j+1)/rows)
    }
  }
  function palms() {
    const fan=kind==='fanpalm',date=kind==='datepalm'
    const lean=ray(phase), drift=h*(kind==='coconut'?.31:rand(.045,.16))
    const path=series(32,t=>add([0,h*t,0],lean,drift*t**1.7))
    const root=joint(-1,zero,0,.027,phase),r=date?.247:.153
    const radius=t=>r*(1.2-.47*t+.4*Math.exp(-14*t))
    tube(root,path,radius,16)
    for(let j=1;j<32;j++){
      const p=path[j],size=radius(j/32)
      tube(root,[mix(p,path[j-1],.17),p,mix(p,path[j+1],.22)],u=>size*(1+.11*Math.sin(u*Math.PI)),14,1)
    }
    const n=count(20,25)+(date?10:0)
    for(let j=0;j<n;j++){
      const a=phase+j*spiral+rand(-.13,.13),d=ray(a),w=ray(a+tau/4)
      const b=mix(path[31],path[32],j/n),len=h*rand(.45,.61)*(1-.29*j/n)*(fan?.63:1)
      const rib=series(24,t=>add(add(b,d,len*t),up,len*(t*(.99+.4*j/n)-(1.28-.54*j/n)*t*t)))
      let parent=root
      for(let k=0;k<3;k++){
        const id=joint(parent,rib[k*8],3+j/n*2+k*.6,.079,a)
        tube(id,rib.slice(k*8,k*8+9),u=>.041-.037*(k+u)/3,6,2)
        parent=id
        if(!fan)for(let m=k*8+1;m<=k*8+8;m++)for(const sign of [-1,1]){
          const p=rib[m],size=len*(.063+.183*Math.sin(m*Math.PI/25))
          const v=add(add(d,w,sign*1.83),up,-rand(.78,1.65))
          blade(id,p,add(p,v,size*.52),len*.034*(1-.66*m/25),rand()<.24?3:2,.56)
        }
      }
      if(fan)for(let m=-12;m<=12;m++){
        const v=ray(a+m*.115,.33+.13*Math.sin(m))
        blade(parent,rib[24],add(rib[24],v,rand(.84,1.24)),.098,m%3?2:3)
      }
      progress((j+1)/n)
    }
  }
  function canes() {
    const n=kind==='moso'?count(5,8):count(9,14)
    for(let j=0;j<n;j++){
      const a=phase+j*spiral,base=add(zero,ray(a),rand(.06,.71)),height=h*rand(.72,1.1)
      const lean=rand(.24,1.4),r=kind==='moso'?.105:.051
      const path=series(18,t=>add(add(base,up,height*t),ray(a),lean*t*t))
      let parent=-1
      for(let k=0;k<6;k++){
        const id=joint(parent,path[k*3],k*.65,.023+k*.005,a)
        const radius=u=>r*(1-.72*(k+u)/6)
        tube(id,path.slice(k*3,k*3+4),radius,10)
        parent=id
        for(let m=1;m<=3;m++){
          const index=k*3+m,b=path[index]
          tube(id,[mix(b,path[index-1],.06),b,add(b,up,.012)],u=>radius(m/3)*(1+.21*Math.sin(u*Math.PI)),10,1)
          if(index<8||(rand()<.22&&index<18))continue
          const angle=a+index*spiral, len=rand(.48,1.3)
          const twig=joint(id,b,2+index*.235,.094,angle)
          const points=series(7,t=>add(b,ray(angle,.61-.51*t),t*len))
          tube(twig,points,t=>.014-.011*t,4,1)
          const bud=joint(twig,points[4],3+index*.25,.012,angle,true)
          for(let i=1;i<=7;i++) for(const sign of [-1,1]){
            const v=ray(angle+sign*rand(.44,1.63),rand(-.7,.24))
            blade(bud,points[i],add(points[i],v,rand(.22,.55)),kind==='fernleaf'?.026:.047,count(2,3))
          }
        }
      }
      progress((j+1)/n)
    }
  }
  if(profile)broadleaf()
  else if(palm)palms()
  else if(bamboo)canes()
  else conifer()
  for(let i=joints.length-1;i>=0;i--){
    const j=joints[i]
    if(j.parent>=0)joints[j.parent].mass+=j.mass
  }
  return {rows:rows.slice(0,used),indices:indices.map(list=>Uint32Array.from(list)),joints,colors,bark,min,max}
}
