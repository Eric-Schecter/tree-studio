import {FOLIAGE,petalSlot} from './foliage.js'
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
  const foliage=FOLIAGE[kind],profile=PROFILES[kind], flowers=FLOWERS[kind]
  const palm=['palm','coconut','datepalm','fanpalm'].includes(kind)
  const bamboo=['bamboo','fernleaf','moso'].includes(kind)
  const bark=palm?'palm':bamboo?'bamboo':kind==='oak'?'oak':'wood'
  const wood={oak:[1,1,1],birch:[1,1,.94],plane:[.58,.54,.36],pine:[.46,.18,.08]}
  const stem=wood[kind] || (palm?[.38,.26,.15]:bamboo?[.17,.39,.09]:profile?[.29,.18,.11]:[.19,.11,.05])
  const palette=profile?.[6] ||
    (palm?[[.05,.25,.06],[.13,.35,.06]]:bamboo?[[.03,.14,.03],[.07,.25,.05]]:[[.014,.084,.04],[.058,.192,.087]])
  // Albedo maps introduce darker veins and mottling in linear space.
  const greens=kind==='oak'?[[.115,.257,.047],[.247,.428,.086]]:
    palette.map(rgb=>rgb.map((v,i)=>Math.min(1,v*[1.56,1.29,1.67][i])))
  const colors=[stem,bamboo?[.21,.31,.08]:[.18,.106,.055],...greens,flowers?.color||[.10,.22,.048]]
  if(flowers)colors.push([1,.76,.49],[1,.49,.045])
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
  // Work in the flower's local frame. Use the bud phase for variation so
  // changing the petal count never changes the branch layout for a seed.
  function blossom(id,base,heading){
    const {size,count,width}=flowers, magnolia=kind==='magnolia'
    const phase=joints[id].phase,spin=phase*2.7+heading
    const lean=(magnolia?.24:.64)+Math.sin(spin)*(magnolia?.17:.48)
    const pole=unit(ray(heading+.64*Math.cos(phase),1/Math.tan(lean)))
    const east=unit(cross(pole,[0,0,1])),north=cross(east,pole)
    const around=a=>add(add(zero,east,Math.cos(a)),north,Math.sin(a))
    const open=.5+.5*Math.cos(3*phase)
    const segments=magnolia?5:3
    const tris=indices[petalSlot]
    for(let i=0;i<count;i++){
      // Magnolia has four outer tepals surrounding a shorter inner whorl.
      const inner=magnolia&&i>=4
      const turn=magnolia?(inner?(i-4)/3+.12:i/4):i/count
      const angle=spin+tau*turn+.057*Math.sin(5*i+phase)
      const radial=around(angle),side=cross(radial,pole)
      const wave=Math.sin(angle*3+phase)
      const length=size*(magnolia?(inner?1.72:1.91):1.33)*(1+.076*wave)
      const span=length*width*(1+.06*Math.sin(angle*4))*(inner?.83:1)
      const start=(magnolia?1.08:.54)+.075*wave+(inner?.27:0)
      const bend=magnolia?.42+.73*open-(inner?.21:0):.36+.59*open
      const twist=.12*Math.sin(phase+2*angle)+.05
      const cup=magnolia?.23:.19
      for(let j=0;j<=segments;j++){
        // Circular arc along the petal, shallow bowl across it. The UV mask
        // supplies the margin, including the split tip on cherry blossoms.
        const t=j/segments,a=start-bend*t
        const r=length*(Math.sin(start)-Math.sin(a))/bend+(magnolia?size*(inner?.067:.105):0)
        const h=length*(Math.cos(a)-Math.cos(start))/bend
        const center=add(add(base,radial,r),pole,h)
        const normal=add(add(zero,pole,Math.cos(a)),radial,-Math.sin(a))
        for(let k=0;k<3;k++){
          const x=k-1
          const lift=span*x*(cup*x+twist*t)
          const point=add(add(center,side,x*span),normal,lift)
          const norm=unit(add(normal,side,-2*cup*x-twist*t))
          const index=vertex(id,point,norm,k*.5,t)
          rows[index*10+9]=-(1+Math.abs(angle+phase)%tau)
          if(k&&j)tris.push(index-4,index-3,index,index-4,index,index-1)
        }
      }
    }
    // Keep the original blossom's total load, independent of tessellation.
    joints[id].mass+=count*size*size*.56*1.26*Math.hypot(1,magnolia?1.1:.36)

    // The receptacle, filaments and pollen follow the bud, without petal flutter.
    const crown=add(base,pole,size*(magnolia?.68:.22))
    const radius=size*(magnolia?.144:.092)
    // Use a separate UV for the top of the cone. Degenerate UVs on tiny
    // faces give the renderer no tangent frame for normal mapping.
    const apex=vertex(id,crown,pole,.5,1)
    for(let i=0;i<=8;i++){
      const dir=around(spin+i*tau/8)
      const j=vertex(id,add(base,dir,radius),unit(add(dir,pole,.72)),i/8,0)
      if(i)indices[5].push(apex,j,j-1)
    }
    if(kind==='silk')return
    const stamens=kind==='cherry'?12:8
    for(let i=0;i<stamens;i++){
      const angle=spin+i*2.4,dir=around(angle),tangent=cross(dir,pole)
      const tipHeight=(magnolia?.44:.33)+.073*Math.sin(i*5.2+phase)
      const spread=magnolia?.16:.18+.19*(i%3)/2
      const foot=add(add(base,pole,.062*size),dir,.041*size)
      const tip=add(add(base,pole,tipHeight*size),dir,spread*size)
      const w=size*(magnolia?.032:.014)
      const normal=unit(add(pole,dir,-.74))
      const j=vertex(id,add(foot,tangent,-w),normal,0,0)
      vertex(id,add(foot,tangent,w),normal,1,0)
      vertex(id,add(tip,tangent,w*.53),normal,1,1)
      vertex(id,add(tip,tangent,-w*.53),normal,0,1)
      indices[5].push(j,j+1,j+2,j,j+2,j+3)
      // A tiny pollen head with a rounded normal at each corner.
      const r=size*(magnolia?.041:.029)
      const b=vertex(id,add(tip,pole,r),pole,.5,1)
      vertex(id,add(tip,pole,-r),add(zero,pole,-1),.5,0)
      for(let k=0;k<4;k++){
        const n=around(angle+k*tau/4)
        const j=vertex(id,add(tip,n,r),n,k/4,.5)
        const prev=k?j-1:b+5
        indices[6].push(b,j,prev,b+1,prev,j)
      }
    }
  }

  // UV.y follows the midrib from base to tip. Phase comes from position and
  // heading, so leaf refinements do not disturb the seeded branching sequence.
  function blade(id,base,d,length,width,mat,mass,heading,segments=2) {
    const phase=1+Math.abs(Math.sin(base[0]*97+base[1]*53+base[2]*31+heading)*4123)%tau
    const side=unit(cross(d,up)),normal=unit(cross(side,d))
    const tilt=Math.sin(phase)
    const w=unit(add(side,normal,foliage.twist*tilt)),n=unit(cross(w,d))
    const tris=indices[mat]
    const span=width*(1+.115*tilt)
    const curl=(palm?.22:.12)+.095*Math.cos(phase*3)
    const ridge=width*foliage.fold
    // The smallest leaflets and needles keep a single quad. The midrib and
    // bevel come from the normal map rather than extra triangles.
    const cols=segments===1?2:3
    for(let j=0;j<=segments;j++){
      const t=j/segments
      const center=add(add(base,d,length*t),n,length*curl*t*(1.25-1.6*t))
      for(let i=0;i<cols;i++){
        const u=i/(cols-1),x=u*2-1
        const drop=cols===2?0:ridge*x*(.88*t*tilt-x)
        const point=add(add(center,w,span*x),n,drop)
        const slope=foliage.fold*(1.75*x-.82*t*tilt)
        const norm=unit(add(add(n,w,slope),d,curl*(3.2*t-1.25)))
        const k=vertex(id,point,norm,u,t)
        rows[k*10+9]=phase
        if(i&&j)tris.push(k-cols-1,k-cols,k,k-cols-1,k,k-1)
      }
    }
    joints[id].mass+=mass
  }
  function narrowBlade(id,p,axis,width,m,segments,mass){
    blade(id,p,unit(axis),Math.hypot(...axis),width,m,mass,Math.atan2(axis[2],axis[0]),segments)
  }
  function leaf(id,p,size,style) {
    const a=rand(0,tau),d=unit(ray(a,rand(-.85,.83))),w=ray(a+Math.PI/2),m=rand()<.33?3:2
    const width=foliage.width*size,length=foliage.length*size
    if(style==='compound') {
      const end=add(p,d,size*1.45)
      tube(id,[p,end],t=>.004-.002*t,3,1)
      for(let j=0;j<4;j++)for(const sign of [-1,1]){
        const b=mix(p,end,j/4),axis=add(w,d,sign*.47)
        narrowBlade(id,b,add(zero,axis,sign*length*.62),width,m,1,size*size*.135*.62*Math.hypot(1,.47))
      }
    } else if(style==='palmate'||style==='needle') {
      // Baobab leaflets and pine needles radiate from a common attachment.
      for(let i=-2;i<=2;i++) {
        const axis=unit(add(d,w,i*.49)),factor=1-.1*Math.abs(i)
        const mass=size*size*factor*(style==='needle'?.036:.182)
        blade(id,p,axis,length*factor,width,m,mass,a+i*.49,1)
      }
    } else if(style==='lance') {
      // Alternate two hanging blades along the same shoot without drawing
      // more random numbers or changing the branch's original leaf load.
      const halfLoad=size*size*.103/2
      blade(id,p,unit(add(d,up,-.64)),length,width,m,halfLoad,a)
      const side=ray(a+2.4,-1.2+.4*Math.sin(a))
      blade(id,p,unit(side),length*.84,width*.93,m,halfLoad,a+2.4)
    } else {
      // A single cutout replaces the old stack of five crossed blades on
      // ginkgo and lobed leaves. Keep their original aggregate load.
      const load=style==='fan'?1.078:style==='lobed'?.8008:style==='oak'?.37:.29
      blade(id,p,d,length,width,m,size*size*load,a)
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
      if(flowers)blossom(bud,end,angle)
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
            const length=rand(.09,.18)*(kind==='redwood'?.65:1)
            blade(bud,at,v,length*foliage.length,foliage.width,count(2,3),length*.021,a+m+sign,1)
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
        tube(id,rib.slice(k*8,k*8+9),u=>.041-.037*(k+u)/3,6,4)
        parent=id
        if(!fan)for(let m=k*8+1;m<=k*8+8;m++)for(const sign of [-1,1]){
          const stagger=Math.sin(7.4*m+3*a+sign*1.4)
          const p=mix(rib[m],rib[m-1],.28+.25*stagger)
          const size=len*(.063+.183*Math.sin(m*Math.PI/25))*.52
          const drop=rand(.78,1.65),width=len*.034*(1-.66*m/25)
          const v=add(add(d,w,sign*(1.83+.24*stagger)),up,-drop-.19*stagger)
          const mass=size*width*Math.hypot(1,1.83,drop)
          narrowBlade(id,p,add(zero,v,size*foliage.length),width*foliage.width,rand()<.24?3:2,4,mass)
        }
      }
      if(fan)for(let m=-12;m<=12;m++){
        const v=ray(a+m*.115,.33+.13*Math.sin(m))
        const axis=add(zero,v,rand(.84,1.24))
        narrowBlade(parent,rib[24],axis,.098*foliage.width,m%3?2:3,4,.098*Math.hypot(...axis))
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
            const size=rand(.22,.55),mass=size*Math.hypot(...v)*(kind==='fernleaf'?.026:.047)
            narrowBlade(bud,points[i],add(zero,v,size*foliage.length),foliage.width,count(2,3),3,mass)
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
  return {rows:rows.slice(0,used),indices:indices.map(list=>Uint32Array.from(list)),joints,colors,bark,foliage,petals:flowers,min,max}
}
