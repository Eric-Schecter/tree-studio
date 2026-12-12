function makeGLB(doc,length,chunks) {
  doc.buffers = [{byteLength:length}]
  const header = new TextEncoder().encode(JSON.stringify(doc))
  const padded = (header.length+3)&~3
  const prefix = new Uint32Array([0x46546c67,2,28+padded+length,padded,0x4e4f534a])
  return new Blob([prefix,header,' '.repeat(padded-header.length),new Uint32Array([length,0x004e4942]),...chunks],
    {type:'model/gltf-binary'})
}

import {flutter,leafDeltas,cutouts,alphaCutoff} from './foliage.js'
import {pose,windPeriod} from './pose.js'

// Skin in tree space, before the studio's camera normalization. The exported
// joints are sampled in world space so no parent scale is applied twice.
export async function exportPose({tree},snapshot) {
  const {rows,joints,indices,bark,colors}=tree
  const animated=snapshot.mode!=='static',loop=snapshot.mode==='wind'
  const deltas=leafDeltas(tree)
  const initial=flutter(snapshot.time,snapshot.windLevel)
  const primitives=[],chunks=[]
  const doc={
    asset:{version:'2.0',generator:'Nova procedural tree'},scene:0,scenes:[{nodes:[0]}],
    nodes:[{name:snapshot.species,mesh:0}],meshes:[{primitives}],extras:{novaTree:snapshot},
    bufferViews:[],accessors:[],textures:[{source:0},{source:1}],
    materials:colors.map((rgb,i)=>({
      doubleSided:true,pbrMetallicRoughness:{baseColorFactor:[...rgb,1],metallicFactor:0,roughnessFactor:.88,
        ...(i===0?{baseColorTexture:{index:0}}:{})},
      ...(i===0?{normalTexture:{index:1,scale:1.18}}:{})
    }))
  }
  doc.samplers=[{wrapS:33071,wrapT:33071}]
  const maps=['bark/'+bark,'bark/'+bark+'-normal']
  for(const {slots,surface} of cutouts(tree)){
    const index=maps.length
    maps.push('leaves/'+surface.texture,'leaves/'+surface.texture+'-normal')
    doc.textures.push({source:index,sampler:0},{source:index+1,sampler:0})
    for(const slot of slots){
      const m=doc.materials[slot]
      Object.assign(m,{alphaMode:'MASK',alphaCutoff,normalTexture:{index:index+1,scale:surface.normalScale}})
      Object.assign(m.pbrMetallicRoughness,{baseColorTexture:{index},roughnessFactor:surface.roughness})
    }
  }
  let length=0
  function append(bytes) {
    const index=doc.bufferViews.push({buffer:0,byteOffset:length,byteLength:bytes.byteLength})-1
    const padding=new Uint8Array((4-bytes.byteLength%4)%4)
    chunks.push(bytes,padding)
    length+=bytes.byteLength+padding.byteLength
    return index
  }
  function field(bytes,type,bounds={}) {
    const componentType=bytes instanceof Uint32Array?5125:bytes instanceof Uint16Array?5123:5126
    const count=bytes.length/({SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16}[type])
    return doc.accessors.push({bufferView:append(bytes),componentType,type,count,...bounds})-1
  }
  const images=await Promise.all(maps.map(async name=>{
    const response=await fetch('./'+name+'.png')
    if(!response.ok)throw Error('Tree texture unavailable')
    return new Uint8Array(await response.arrayBuffer())
  }))
  doc.images=images.map(bytes=>({mimeType:'image/png',bufferView:append(bytes)}))
  const n=rows.length/10,position=new Float32Array(n*3),normal=new Float32Array(n*3),uv=new Float32Array(n*2)
  const ids=new Uint16Array(n*4),weights=new Float32Array(n*4)
  const matrices=new Float32Array(16*joints.length)
  pose(joints,snapshot.growth*14,snapshot.time,snapshot.windLevel,matrices)
  const min=[Infinity,Infinity,Infinity],max=min.map(x=>-x)
  for(let i=0;i<n;i++){
    const j=i*10,id=rows[j+8],b=id*16
    ids[i*4]=id;weights[i*4]=1
    uv[i*2]=rows[j+6];uv[i*2+1]=rows[j+7]
    for(let k=0;k<3;k++){
      const rotate=a=>matrices[b+k]*rows[a]+matrices[b+k+4]*rows[a+1]+matrices[b+k+8]*rows[a+2]
      position[i*3+k]=animated?rows[j+k]:rotate(j)+matrices[b+k+12]
      normal[i*3+k]=animated?rows[j+3+k]:rotate(j+3)
      if(!animated){
        for(let f=0;f<2;f++)for(let c=0;c<3;c++)
          position[i*3+k]+=matrices[b+k+4*c]*deltas[f][i*3+c]*initial[f]
      }
      min[k]=Math.min(min[k],position[i*3+k]);max[k]=Math.max(max[k],position[i*3+k])
    }
    const len=Math.hypot(normal[i*3],normal[i*3+1],normal[i*3+2])||1
    for(let k=0;k<3;k++)normal[i*3+k]/=len
  }
  const attributes={POSITION:field(position,'VEC3',{min,max}),NORMAL:field(normal,'VEC3'),TEXCOORD_0:field(uv,'VEC2')}
  if(animated){
    attributes.JOINTS_0=field(ids,'VEC4')
    attributes.WEIGHTS_0=field(weights,'VEC4')
  }
  indices.forEach((list,material)=>{
    if(list.length)primitives.push({material,attributes,indices:field(list,'SCALAR')})
  })
  if(animated){
    const rate=snapshot.growthSpeed ?? 1
    const frames=(loop?0:Math.round(14*12/rate))+windPeriod*12+1
    const times=Float32Array.from({length:frames},(_,i)=>i/12)
    const duration=times.at(-1)
    const input=field(times,'SCALAR',{min:[0],max:[duration]})
    const clip={name:loop?'Wind Loop':'Growth + Wind',samplers:[],channels:[]}
    const targets=deltas.map(values=>{
      const min=[0,0,0],max=[0,0,0]
      for(let i=0;i<values.length;i++){
        min[i%3]=Math.min(min[i%3],values[i])
        max[i%3]=Math.max(max[i%3],values[i])
      }
      return {POSITION:field(values,'VEC3',{min,max})}
    })
    for(const primitive of primitives)primitive.targets=targets
    const keys=new Float32Array(frames*2)
    for(let f=0;f<frames;f++){
      const clock=loop?snapshot.time+(f===frames-1?0:times[f]):times[f]
      keys.set(flutter(clock,snapshot.windLevel),2*f)
    }
    doc.meshes[0].weights=Array.from(keys.subarray(0,2))
    clip.samplers.push({input,output:field(keys,'SCALAR')})
    clip.channels.push({sampler:0,target:{node:0,path:'weights'}})
    const inverse=new Float32Array(joints.length*16)
    const tracks=joints.map(({base},i)=>{
      const k=i*16
      inverse[k]=inverse[k+5]=inverse[k+10]=inverse[k+15]=1
      for(let j=0;j<3;j++)inverse[k+12+j]=-base[j]
      return {translation:new Float32Array(frames*3),rotation:new Float32Array(frames*4),scale:new Float32Array(frames*3)}
    })
    for(let f=0;f<frames;f++){
      const t=times[f]
      pose(joints,loop?snapshot.growth*14:Math.min(14,t*rate),loop?snapshot.time+(t===duration?0:t):t,snapshot.windLevel,matrices,
        (i,x,y,z,q,s)=>{
          const track=tracks[i],k=f*3
          track.translation[k]=x;track.translation[k+1]=y;track.translation[k+2]=z
          track.rotation.set(q,f*4)
          track.scale.fill(s,k,k+3)
        })
    }
    doc.nodes[0].skin=0
    const children=[]
    doc.nodes.push({name:'Tree skeleton',children})
    doc.scenes[0].nodes.push(1)
    for(const [i,tracksForJoint] of tracks.entries()){
      const node=doc.nodes.push({name:'Branch '+i,translation:joints[i].base})-1
      children.push(node)
      for(const [path,values] of Object.entries(tracksForJoint)){
        const width=path==='rotation'?4:3
        if(loop)doc.nodes[node][path]=Array.from(values.subarray(0,width))
        if(loop&&path==='scale')continue
        const output=field(values,width===4?'VEC4':'VEC3')
        const sampler=clip.samplers.push({input,output})-1
        clip.channels.push({sampler,target:{node,path}})
      }
    }
    doc.skins=[{joints:children,skeleton:1,inverseBindMatrices:field(inverse,'MAT4')}]
    doc.animations=[clip]
  }
  return makeGLB(doc,length,chunks)
}
