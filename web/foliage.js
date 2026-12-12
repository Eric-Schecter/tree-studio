// Width and length are fractions of the shoot's leaf size. Narrow leaflets
// use the dimensions of the rachis or frond instead.
function form(texture, width, length, flutterSize, options={}) {
  return {texture,width,length,flutterSize,roughness:.68,normalScale:.84,
    transmission:1,fold:.18,twist:.4,...options}
}
const needle = (width,length,texture='needle')=>
  form(texture,width,length,.0028,{transmission:.43,roughness:.78,normalScale:.52})
const frond = (width,length,texture='palm')=>
  form(texture,width,length,.029,{transmission:.78,fold:.43,twist:.22,roughness:.57})
const bamboo = (width,length)=>
  form('bamboo',width,length,.024,{fold:.33,twist:.34,roughness:.55})
export const FOLIAGE={
  oak:form('oak',.326,1,.013,{fold:.163,twist:.44}),
  ginkgo:form('ginkgo',.78,1.12,.013,{fold:.11,twist:.57}),
  plane:form('plane',.62,1.19,.013),
  maple:form('maple',.73,1.22,.016,{fold:.13,twist:.66}),
  sweetgum:form('sweetgum',.69,1.18,.014),
  zelkova:form('serrate',.33,1.14,.014),
  birch:form('birch',.39,.96,.017,{twist:.67}),
  poplar:form('poplar',.40,.99,.021,{twist:.75}),
  tallow:form('heart',.414,1.06,.018),
  banyan:form('oval',.346,1.25,.01,{roughness:.51,transmission:.72}),
  myrtle:form('oval',.337,1.08,.009),
  cherry:form('serrate',.34,1.19,.012),
  magnolia:form('magnolia',.288,1.21,.011,{roughness:.48,transmission:.70}),
  willow:form('lance',.112,1.44,.02,{fold:.36,twist:.50}),
  baobab:form('oval',.145,1,.008),
  locust:form('leaflet',.148,1.16,.005),
  silk:form('leaflet',.124,1.26,.006),
  flame:form('leaflet',.131,1.21,.005),
  fir:needle(.0105,1.07,'fir'),
  spruce:needle(.010,1.14),
  cedar:needle(.011,1.13),
  redwood:needle(.008,.98,'fir'),
  cypress:needle(.018,.92,'scale'),
  pine:needle(.035,1.42),
  palm:frond(.92,1),
  coconut:frond(.86,1.16),
  datepalm:frond(.71,1.05),
  fanpalm:frond(1.15,1,'pleat'),
  bamboo:bamboo(.041,1),
  moso:bamboo(.052,1.04),
  fernleaf:bamboo(.025,.88),
}

export const leafSlots=[2,3]
export const petalSlot=4
export const alphaCutoff=.44

// Ordered pairs of maps in both Nova's atlas and the exported GLB.
export function cutouts({foliage,petals}){
  const groups=[{slots:leafSlots,surface:foliage}]
  if(petals)groups.push({slots:[petalSlot],surface:petals})
  return groups
}

// Two shared morph channels drive phase-shifted flutter on each blade.
// The petiole remains fixed. Both Nova passes and GLB playback use these deltas.
export function flutter(time,wind){
  const t=time*Math.PI/3
  return [Math.sin(t*5)*wind/4,Math.cos(t*5)*wind/4]
}

// The packed renderer only needs nonzero targets, while GLB requires
// indexed arrays. Both consumers use this single displacement function.
export function eachLeafDelta({rows,foliage,petals},write){
  let last=0,ampA,ampB
  for(let j=0;j<rows.length;j+=10){
    const phase=rows[j+9],t=rows[j+7]
    if(!phase||!t)continue
    if(phase!==last){
      // The sign distinguishes petals from leaves. Rigid parts have zero phase.
      const size=phase<0?petals.flutterSize:foliage.flutterSize
      ampA=size*Math.cos(phase)
      ampB=size*Math.sin(phase)
      last=phase
    }
    const bend=t*t*(1+.55*(rows[j+6]-.5))
    write(j,ampA*bend,ampB*bend)
  }
}

export function leafDeltas(tree){
  const {rows}=tree
  const channels=[new Float32Array(rows.length/10*3),new Float32Array(rows.length/10*3)]
  eachLeafDelta(tree,(j,a,b)=>{
    for(let k=0;k<3;k++){
      const i=j/10*3+k
      channels[0][i]=rows[j+3+k]*a
      channels[1][i]=rows[j+3+k]*b
    }
  })
  return channels
}

// The spare UV set marks blades and carries their transmission strength.
// Preserve the SDK's PBR and alpha test, then tint backlighting according
// to the material so autumn foliage does not light up green.
export function foliageFragment(source){
  const end='    PSMain_1();'
  if(!source.includes(end))throw Error('Unexpected Nova forward shader')
  return source.replace(end,end+`
    if (invarTEXCOORD6_.x < -0.5) {
      let eye = normalize(Scene.eyeExposure.xyz - invarTEXCOORD0_);
      let sun = normalize(Scene.lightDirection.xyz);
      let normal = normalize(invarTEXCOORD1_);
      let back = max(0.,-dot(eye,sun));
      let through = max(0.,-dot(normal,sun)*sign(dot(normal,eye)));
      let thin = (0.09+0.41*back*back)*sqrt(through)*Scene.lightColorIntensity.w/3.6;
      let base = instances.member[invarTEXCOORD4_].baseColor.rgb;
      let hue = smoothstep(0.65,1.45,base.r/max(0.001,base.g));
      let leafTint = mix(vec3f(0.78,1.,0.24),vec3f(1.,0.31,0.065),hue);
      let petal = invarTEXCOORD6_.x < -2.5;
      let tint = select(leafTint,sqrt(base)*vec3f(1.,0.88,0.91),petal);
      let color = outvarSV_Target;
      let scatter = 0.045+thin*0.85+0.27*(1.-smoothstep(0.1,0.8,color.r));
      let gain = invarTEXCOORD6_.y*select((0.36+max(color.g,color.r))*thin,scatter,petal);
      outvarSV_Target = vec4f(color.rgb+(1.-color.rgb)*tint*gain,color.a);
    }`)
}
