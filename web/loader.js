import {generate} from './generator.js'
import {packMaterials,validateMaterial} from './src/MaterialData.js'

async function texture(name) {
  const response=await fetch('./bark/'+name+'.png')
  if(!response.ok)throw Error('Bark texture unavailable')
  const bitmap=await createImageBitmap(await response.blob(),{colorSpaceConversion:'none'})
  const size=256,ctx=new OffscreenCanvas(size,size).getContext('2d')
  ctx.drawImage(bitmap,0,0,size,size)
  bitmap.close()
  return {width:size,height:size,pixels:ctx.getImageData(0,0,size,size).data}
}

function expand(tree) {
  const {rows,indices,min,max}=tree
  const center=min.map((x,i)=>(x+max[i])/2),scale=2/Math.max(...max.map((x,i)=>x-min[i]))
  const count=indices.reduce((n,i)=>n+i.length,0)
  const vertices=new Float32Array(count*20),skin=new Float32Array(count*16),words=new Uint32Array(skin.buffer)
  let v=0,s=0
  for(let m=0;m<indices.length;m++)for(const index of indices[m]){
    const j=index*10
    for(let k=0;k<3;k++){
      skin[s+k]=rows[j+k]
      vertices[v+k]=(rows[j+k]-center[k])*scale
      vertices[v+4+k]=skin[s+4+k]=rows[j+3+k]
    }
    vertices[v+3]=m+1
    vertices[v+8]=vertices[v+12]=rows[j+6]
    vertices[v+9]=vertices[v+13]=rows[j+7]
    vertices[v+11]=1.5
    vertices[v+15]=vertices[v+16]=vertices[v+17]=vertices[v+18]=vertices[v+19]=1
    skin[s+3]=skin[s+12]=1
    words[s+8]=rows[j+8]
    v+=20;s+=16
  }
  return {vertices,skinInputs:new Uint8Array(skin.buffer),sourceMinimum:min,sourceMaximum:max,tree}
}

self.onmessage=async ({data:{species,seed,cached}})=>{
  try {
    const tree=generate(species,seed,progress=>self.postMessage({progress}))
    const data=expand(tree)
    self.postMessage({progress:1.5})
    const transfer=[data.vertices.buffer,data.skinInputs.buffer,tree.rows.buffer,...tree.indices.map(i=>i.buffer)]
    if(!cached){
      const [baseColorTexture,normalTexture]=await Promise.all([texture(tree.bark),texture(tree.bark+'-normal')])
      const materials=tree.colors.map((rgb,i)=>validateMaterial({
        baseColor:[...rgb,1],doubleSided:true,roughness:.88,metallic:0,
        ...(i===0?{baseColorTexture,normalTexture,normalScale:1.18}:{})
      }))
      data.surface=packMaterials({materials})
      for(const image of data.surface.images)if(image.width>1)transfer.push(image.pixels.buffer)
    }
    self.postMessage({data},transfer)
  } catch(error){self.postMessage({error:error.message})}
}
