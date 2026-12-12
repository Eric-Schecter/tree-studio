import {flutter,foliageFragment,leafSlots,petalSlot,alphaCutoff} from './foliage.js'
import {pose} from './pose.js'
import {createModelView} from './src/ModelView.js'
import {sceneUniforms} from './src/ModelData.js'
import {loadEnvironmentFile} from './src/EnvironmentData.js'
import {cameraFromOrbit,cameraBasis} from './src/Camera.js'
import {attachOrbitControls} from './src/OrbitControls.js'
import {exportPose} from './export.js'

const light = {direction:[.61,1,.32],color:[1,.96,.89],intensity:3.6}
const settings = {rotation:0,intensity:.46,backgroundIntensity:1,showBackground:false}

// Use the base of the normalized mesh so leaning trunks and clustered stems
// get a patch centered on their roots, independent of the camera and wind.
function groundFootprint(data) {
  const min = data.sourceMinimum, max = data.sourceMaximum
  const bottom = -(max[1]-min[1])/Math.max(...max.map((x,i)=>x-min[i]))
  let left = Infinity, right = -Infinity, back = Infinity, front = -Infinity
  const vertices = data.vertices
  for (let i=0; i<vertices.length; i+=20) {
    if (vertices[i+1] > bottom + .045) continue
    left = Math.min(left,vertices[i])
    right = Math.max(right,vertices[i])
    back = Math.min(back,vertices[i+2])
    front = Math.max(front,vertices[i+2])
  }
  const radius = span => Math.min(.82, .22 + span * .75)
  return {floor:bottom + .025, soil:[(left+right)/2,(back+front)/2,radius(right-left),radius(front-back)]}
}

let idleWorker
async function decodeTree(species,seed,signal,progress,cached) {
  signal.throwIfAborted()
  const worker = idleWorker ?? new Worker('./loader.js',{type:'module'})
  idleWorker = null
  try {
    return await new Promise((resolve,reject) => {
      signal.onabort = () => reject(signal.reason)
      worker.onerror = event => reject(Error(event.message || 'Tree decoder failed'))
      worker.onmessage = ({data}) => {
        if (data.progress !== undefined) progress?.(data.progress)
        else if (data.error) reject(Error(data.error))
        else resolve(data.data)
      }
      worker.postMessage({species,seed,cached})
    })
  } finally {
    signal.onabort = null
    worker.onmessage = worker.onerror = null
    if(signal.aborted)worker.terminate()
    else idleWorker = worker
  }
}

export async function createStudio(canvas, invalidate, onError) {
  const adapter = await navigator.gpu?.requestAdapter()
  if (!adapter) throw Error('WebGPU unavailable. Open this page in Chrome with hardware acceleration.')
  const requiredLimits = {}
  for (const key of ['maxStorageBufferBindingSize','maxBufferSize'])
    requiredLimits[key] = Math.min(adapter.limits[key],512*1024*1024)
  const device = await adapter.requestDevice({requiredLimits})
  device.onuncapturederror = event => onError(event.error)
  const context = canvas.getContext('webgpu')
  const format = navigator.gpu.getPreferredCanvasFormat()
  context.configure({device,format,alphaMode:'opaque'})
  const module = device.createShaderModule({code:await (await fetch('./studio.wgsl')).text()})
  const errors = (await module.getCompilationInfo()).messages.filter(m => m.type === 'error')
  if (errors.length) throw Error(errors.map(m => m.lineNum + ' ' + m.message).join('\n'))
  const maxHeight = {operation:'max',srcFactor:'one',dstFactor:'one'}
  const [caster, studio, environment] = await Promise.all([
    device.createRenderPipelineAsync({
      layout:'auto',vertex:{module,entryPoint:'projectTree'},
      fragment:{module,entryPoint:'heightMap',constants:{alphaCutoff},targets:[{format:'r16float',blend:{color:maxHeight,alpha:maxHeight}}]},
    }),
    device.createRenderPipelineAsync({
      layout:'auto',vertex:{module,entryPoint:'screen'},
      fragment:{module,entryPoint:'studio',targets:[{format}]},
    }),
    loadEnvironmentFile('./studio.nenv'),
  ])
  const texture = (width,height,format) => device.createTexture({
    size:[width,height],format,usage:GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
  })
  const heights = texture(1536,1536,'r16float')
  const sampler = device.createSampler({minFilter:'linear',magFilter:'linear'})
  const uniform = device.createBuffer({size:128,usage:GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST})
  function group(pipeline,bindings) {
    const entries = bindings.map(([binding,resource]) => ({binding,resource}))
    return device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries})
  }
  let camera, model, shadowGroup, color, compositeGroup, ground
  let loadedSpecies, viewWidth
  const target = {getCurrentTexture:() => color}
  attachOrbitControls(canvas,{getCamera:() => camera,setCamera:c => {camera=c},drawFrame:invalidate,onError})
  // Camera-plane offsets keep the tree as the orbit pivot after a pan.
  let panX = 0, panY = 0, drag
  const halfFov = Math.tan(Math.PI/8)
  canvas.addEventListener('contextmenu',event => event.preventDefault())
  canvas.addEventListener('pointerdown',event => {
    if (!camera || event.button !== 2 || !event.isPrimary) return
    event.preventDefault()
    canvas.setPointerCapture(event.pointerId)
    drag = {id:event.pointerId,x:event.clientX,y:event.clientY}
    canvas.style.cursor = 'move'
  })
  function endPan(event) {
    if (!drag || event.pointerId !== drag.id) return
    drag = null
    if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId)
    canvas.style.cursor = 'grab'
  }
  canvas.addEventListener('pointermove',event => {
    if (!drag || event.pointerId !== drag.id) return
    if (!(event.buttons & 2)) return endPan(event)
    const units = 2*halfFov*camera.distance/canvas.getBoundingClientRect().height
    panX -= (event.clientX-drag.x)*units
    panY += (event.clientY-drag.y)*units
    drag.x = event.clientX
    drag.y = event.clientY
    invalidate()
  })
  for (const name of ['pointerup','pointercancel','lostpointercapture'])
    canvas.addEventListener(name,endPan)
  canvas.addEventListener('wheel',event => {
    // Replace Nova's center-only wheel handler, leaving its left-drag orbit intact.
    event.stopImmediatePropagation()
    event.preventDefault()
    if (!camera || !event.deltaY) return
    const rect = canvas.getBoundingClientRect()
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? rect.height : 1
    const before = camera.distance
    const after = Math.min(100,Math.max(.35,before*Math.exp(Math.max(-1,Math.min(1,event.deltaY*unit*.001)))))
    const cx = (canvas.width/2-Math.round((canvas.width-(viewWidth || canvas.width))/2))*rect.width/canvas.width
    const step = (before-after)*2*halfFov/rect.height
    panX += (event.clientX-rect.left-cx)*step
    panY += (rect.height/2-event.clientY+rect.top)*step
    camera.distance = after
    invalidate()
  },{capture:true,passive:false})
  function pass(encoder,view,pipeline,bindings,count) {
    const render = encoder.beginRenderPass({colorAttachments:[{view,loadOp:'clear',storeOp:'store',clearValue:[0,0,0,0]}]})
    render.setPipeline(pipeline)
    render.setBindGroup(0,bindings)
    render.draw(count)
    render.end()
  }
  return {
    setViewWidth(value) { viewWidth = value },
    setCamera(value) { camera = value; panX = panY = 0 },
    async loadModel(species,seed,signal,progress) {
      const cached = loadedSpecies === species
      const data = await decodeTree(species,seed,signal,progress,cached)
      signal.throwIfAborted()
      if(cached)data.surface=model.data.surface
      Object.assign(data,data.surface)
      data.forwardFragment=foliageFragment
      data.jointMatrices=new Float32Array((data.tree.joints.length+1)*16)
      progress?.(2)
      if (data.skinInputs.byteLength > device.limits.maxStorageBufferBindingSize)
        throw Error('This seed exceeds GPU memory limits. Try a different seed.')
      const nextGround = groundFootprint(data)
      if(cached)model.replaceTree(data)
      else {
        const next = await createModelView(device,target,null,'./assets/model.json',data)
        try {
          await next.loadEnvironment(environment,'./assets/skybox.json')
          signal.throwIfAborted()
        } catch(error) {
          next.dispose()
          throw error
        }
        model?.dispose()
        model = next
        loadedSpecies = species
      }
      ground = nextGround
      const [skin,palette,vertices,atlas]=model.treeBuffers()
      shadowGroup = group(caster,[[0,{buffer:uniform}],[1,{buffer:skin}],[2,{buffer:palette}],[5,sampler],[6,{buffer:vertices}],[7,atlas.createView()]])
    },
    exportPose(snapshot) { return exportPose(model.data,snapshot) },
    setAnimationState(growthTime,time,wind) {
      const {tree,jointMatrices}=model.data
      pose(tree.joints,growthTime,time,wind,jointMatrices)
      const scale=2/Math.max(...tree.max.map((x,k)=>x-tree.min[k]))
      for(let i=0;i<tree.joints.length*16;i+=16){
        for(let k=0;k<3;k++){
          jointMatrices[i+12+k]-=(tree.max[k]+tree.min[k])*.5
          for(let j=0;j<16;j+=4)jointMatrices[i+j+k]*=scale
        }
      }
      jointMatrices.set(flutter(time,wind),tree.joints.length*16)
    },
    async drawFrame() {
      const {width,height} = canvas
      if (!width || !height || !model) return
      if (!color || color.width !== width || color.height !== height) {
        color?.destroy()
        color = texture(width,height,format)
        compositeGroup = group(studio,[[0,{buffer:uniform}],[3,heights.createView()],[4,color.createView()],[5,sampler]])
      }
      const data = model.data
      // Orbit the root axis at mid-height. Reserve panel space in the
      // composite pass so the orbit pivot never depends on yaw or zoom.
      const orbit = cameraFromOrbit({...camera,distance:Math.max(1.5,camera.distance),
        target:[ground.soil[0],0,ground.soil[1]]})
      const {right,up,forward} = cameraBasis(orbit)
      const closer = Math.max(0,1.5-camera.distance)
      orbit.position = orbit.position.map((v,k) => v+right[k]*panX+up[k]*panY+forward[k]*closer)
      const offset = Math.round((width-(viewWidth || width))/2)
      const values = sceneUniforms(data,orbit,width/height)
      // Both leaf slots use the same mask. Petals occupy a separate atlas tile.
      const atlasUV=slot=>data.materialRecords.subarray(slot*48+44,slot*48+48)
      const params = new Float32Array([...values.slice(16,19),ground.floor,...values.slice(40,52),
        ...light.direction,offset,...ground.soil,...atlasUV(leafSlots[0]),...atlasUV(petalSlot)])
      device.queue.writeBuffer(uniform,0,params)
      model.draw(orbit,[0,0,0,0],width,height,'pbr',light,settings)
      const encoder = device.createCommandEncoder()
      pass(encoder,heights.createView(),caster,shadowGroup,model.triangles*3)
      pass(encoder,context.getCurrentTexture().createView(),studio,compositeGroup,3)
      device.queue.submit([encoder.finish()])
      await device.queue.onSubmittedWorkDone()
    },
  }
}
