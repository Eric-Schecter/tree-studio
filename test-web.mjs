import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {generate} from './web/generator.js'
import {pose} from './web/pose.js'
import {flutter,leafDeltas,foliageFragment} from './web/foliage.js'
import {exportPose} from './web/export.js'
import {readAnimation,evaluateAnimation} from './web/src/AnimationData.js'

const catalog=JSON.parse(await readFile('web/catalog.json'))
globalThis.fetch=async url=>new Response(await readFile(new URL(url,new URL('./web/',import.meta.url))))
const shader=JSON.parse(await readFile('web/assets/model-no-sheen.json'))
assert.ok(foliageFragment(shader.frag).includes('let through'))

const petalTextures={
  cherry:'petal-cherry',magnolia:'petal-magnolia',myrtle:'petal-ruffle',
  flame:'petal-flame',silk:'petal-silk'
}

async function checkFoliage(kind,tree){
  const {rows,indices,foliage,petals}=tree
  assert.ok(foliage.texture,kind)
  assert.equal(petals?.texture,petalTextures[kind],kind)
  const surfaces=petals?[foliage,petals]:[foliage]
  const maps=await Promise.all(surfaces.flatMap(({texture})=>['','-normal'].map(suffix=>
    readFile('web/leaves/'+texture+suffix+'.png'))))
  for(const map of maps)assert.equal(map.toString('ascii',1,4),'PNG',kind)
  const morph=leafDeltas(tree)
  assert.equal(morph.length,2)
  for(const channel of morph){
    assert.ok(channel.every(Number.isFinite),kind)
    assert.ok(channel.some(v=>v!==0),kind)
  }
  for(let j=0;j<rows.length;j+=10){
    if(rows[j+9]&&rows[j+7])continue
    // Branches, flower centers and the attached edge of each blade stay fixed.
    for(const channel of morph)for(let k=0;k<3;k++)assert.ok(channel[j/10*3+k]===0,kind)
  }
  for(const [material,list] of indices.entries()){
    const sign=material===2||material===3?1:material===4&&petals?-1:0
    if(sign)assert.ok(list.length,kind)
    assert.ok(list.every(i=>{
      const j=i*10
      if(i>=rows.length/10||Math.sign(rows[j+9])!==sign)return false
      return !sign||(rows[j+6]>=0&&rows[j+6]<=1&&rows[j+7]>=0&&rows[j+7]<=1)
    }),kind+' material '+material+' phase and UVs')
    if(sign){
      assert.ok(list.some(i=>rows[i*10+7]===0),kind+' missing attachment')
      assert.ok(list.some(i=>rows[i*10+7]===1&&morph.some(channel=>
        channel[i*3]||channel[i*3+1]||channel[i*3+2])),kind+' missing tip flutter')
    }
  }
  return maps
}

async function checkExport(kind,tree,maps,mode,rate=1){
  const blob=await exportPose({tree},{species:kind,seed:38,mode,growthSpeed:rate,time:7,growth:.5,windLevel:4})
  const raw=await blob.arrayBuffer(),header=new DataView(raw),size=header.getUint32(12,true)
  assert.equal(header.getUint32(8,true),raw.byteLength)
  const doc=JSON.parse(new TextDecoder().decode(new Uint8Array(raw,20,size)))
  assert.equal(doc.meshes.length,1)
  assert.equal(doc.images.length,maps.length+2)
  for(const [i,map] of maps.entries()){
    assert.equal(doc.textures[i+2].source,i+2)
    const view=doc.bufferViews[doc.images[i+2].bufferView]
    const bytes=Buffer.from(raw,28+size+view.byteOffset,view.byteLength)
    assert.ok(bytes.equals(map),kind+' exported texture '+i)
  }
  for(const [i,m] of doc.materials.entries()){
    const surface=i===2||i===3?tree.foliage:i===4?tree.petals:null
    if(!surface){
      assert.notEqual(m.alphaMode,'MASK',kind)
      continue
    }
    const index=i===4?4:2
    assert.equal(m.alphaMode,'MASK')
    assert.equal(m.pbrMetallicRoughness.baseColorTexture.index,index)
    assert.equal(m.pbrMetallicRoughness.roughnessFactor,surface.roughness)
    assert.equal(m.normalTexture.index,index+1)
    assert.equal(m.normalTexture.scale,surface.normalScale)
    const primitive=doc.meshes[0].primitives.find(p=>p.material===i)
    assert.ok(primitive,kind+' exported material '+i)
    assert.equal(primitive.targets?.length??0,mode==='static'?0:2)
  }
  console.log(kind,mode,blob.size)
  if(mode==='static'){
    assert.equal(doc.animations,undefined)
    return
  }
  const animation=readAnimation(doc,raw.slice(28+size))
  animation.center=[0,0,0]; animation.scale=1
  const data={animation},expected=new Float32Array(tree.joints.length*16)
  const end=14/rate
  assert.equal(animation.clips[0].duration,mode==='wind'?6:end+6)
  for(const time of mode==='wind'?[0,2,6]:[0,end/2,end,end+6]){
    pose(tree.joints,mode==='wind'?7:Math.min(14,time*rate),mode==='wind'?time+7:time,4,expected)
    const actual=evaluateAnimation(data,{clip:0,time})
    const weights=flutter(mode==='wind'?time+7:time,4)
    assert.ok(weights.every((w,i)=>Math.abs(w-actual[actual.length-16+i])<.00001))
    assert.ok(expected.every((v,i)=>Math.abs(v-actual[i])<.00001),'Pose mismatch at '+time)
  }
}

for(const kind in catalog){
  const tree=generate(kind,38)
  assert.ok(tree.rows.every(Number.isFinite),kind)
  const maps=await checkFoliage(kind,tree)
  const matrices=new Float32Array(tree.joints.length*16)
  let start
  for(const t of [0,7,14,20]){
    pose(tree.joints,Math.min(14,t),t,8,matrices)
    assert.ok(matrices.every(Number.isFinite),kind)
    if(t===14)start=matrices.slice()
    if(t===20)assert.ok(matrices.every((v,i)=>Math.abs(v-start[i])<1e-5),kind)
  }
  const other=generate(kind,16982)
  assert.notDeepEqual(tree.indices.map(i=>i.length),other.indices.map(i=>i.length),kind)
  if(kind==='oak'){
    assert.deepEqual(tree.rows,generate(kind,38).rows)
    console.log(tree.joints.length,'joints',tree.indices.reduce((n,list)=>n+list.length/3,0),'triangles')
    for(const [mode,rate] of [['static',1],['wind',4],['growth',1],['growth',2],['growth',.5]]){
      await checkExport(kind,tree,maps,mode,rate)
    }
  }
  // Keep the default check quick, with one sample for each architecture.
  const samples={cherry:'static',magnolia:'wind',fir:'wind',palm:'growth',bamboo:'wind'}
  if(kind!=='oak'&&process.argv.includes('--all-exports')){
    for(const mode of ['static','wind','growth'])await checkExport(kind,tree,maps,mode)
  }else if(samples[kind])await checkExport(kind,tree,maps,samples[kind])
}
console.log(Object.keys(catalog).length,'species passed')
