import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {generate} from './web/generator.js'
import {pose} from './web/pose.js'
import {exportPose} from './web/export.js'
import {readAnimation,evaluateAnimation} from './web/src/AnimationData.js'
const catalog=JSON.parse(await readFile('web/catalog.json'))
for(const kind in catalog){
  const tree=generate(kind,38)
  assert.ok(tree.rows.every(Number.isFinite))
  const matrices=new Float32Array(tree.joints.length*16)
  for(const t of [0,7,14,20]){
    pose(tree.joints,Math.min(14,t),t,8,matrices)
    assert.ok(matrices.every(Number.isFinite))
    if(t===14)tree.start=matrices.slice()
    if(t===20)assert.ok(matrices.every((v,i)=>Math.abs(v-tree.start[i])<1e-5))
  }
  const other=generate(kind,16982)
  assert.notDeepEqual(tree.indices.map(i=>i.length),other.indices.map(i=>i.length),kind)
  assert.ok(tree.indices.every(list=>list.every(i=>i<tree.rows.length/10)))
}
console.log(Object.keys(catalog).length,'species passed')
globalThis.fetch=async url=>new Response(await readFile(new URL(url,new URL('./web/',import.meta.url))))
const tree=generate('oak',38)
assert.deepEqual(tree.rows,generate('oak',38).rows)
console.log(tree.joints.length,'joints',tree.indices.reduce((n,list)=>n+list.length/3,0),'triangles')
for(const [mode,rate] of [['static',1],['wind',4],['growth',1],['growth',2],['growth',.5]]){
  const blob=await exportPose({tree},{species:'oak',seed:38,mode,growthSpeed:rate,time:7,growth:.5,windLevel:4})
  const raw=await blob.arrayBuffer(),header=new DataView(raw),size=header.getUint32(12,true)
  assert.equal(header.getUint32(8,true),raw.byteLength)
  const doc=JSON.parse(new TextDecoder().decode(new Uint8Array(raw,20,size)))
  assert.equal(doc.meshes.length,1)
  console.log(mode,blob.size)
  if(mode==='static')continue
  const animation=readAnimation(doc,raw.slice(28+size))
  animation.center=[0,0,0]; animation.scale=1
  const data={animation},expected=new Float32Array(tree.joints.length*16)
  const end=14/rate
  assert.equal(animation.clips[0].duration,mode==='wind'?6:end+6)
  for(const time of mode==='wind'?[0,2,6]:[0,end/2,end,end+6]){
    pose(tree.joints,mode==='wind'?7:Math.min(14,time*rate),mode==='wind'?time+7:time,4,expected)
    const actual=evaluateAnimation(data,{clip:0,time})
    assert.ok(expected.every((v,i)=>Math.abs(v-actual[i])<.00001),'Pose mismatch at '+time)
  }
}
