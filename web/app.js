import {windPeriod} from './pose.js'
import {createStudio} from './studio.js'

const $ = selector => document.querySelector(selector)
const canvas = $('canvas'), species = $('#species'), status = $('#status')
const age = $('#age'), wind = $('#wind'), play = $('#play')
let renderer, current, previous, sampleStart, frames = 0
const speed = $('#speed')
let growthTime = 14, time = 14, playing = true, dirty = true
let currentSeed = 38, pending, catalog, measure
const seeds = new Map()
const seedInput = $('#seed'), job = $('#job')


function viewWidth() {
  const panel = $('aside')
  return panel.offsetTop >= canvas.clientHeight ? canvas.clientWidth : panel.offsetLeft
}

function resetView() {
  const aspect = viewWidth() / canvas.clientHeight
  renderer.setCamera({yaw:0, pitch:12, distance:Math.max(3.25, 3.1 / aspect),
    exposure:1})
  dirty = true
}

function setPlaying(value) {
  playing = value
  play.textContent = value ? 'Pause' : 'Play'
  previous = sampleStart = undefined
  frames = 0
  if (!playing) $('#fps').textContent = 'Paused'
}

function updatePose() {
  renderer.setAnimationState(growthTime,time,wind.valueAsNumber)
  age.value = growthTime
  $('#percent').textContent = Math.round(age.valueAsNumber / 14 * 100) + '%'
}

function showError(error) {
  status.hidden = false
  status.textContent = error.message
  console.error(error)
}

const gallery = $('dialog')
function selectSpecies(id, name) {
  species.value = id
  $('#species img').src = './thumbs/' + id + '.jpg'
  $('#species span').textContent = name
  for (const item of $('#gallery').children) item.setAttribute('aria-pressed',item.value === id)
}

let clockTimer, hideTimer
function showJob(state, message) {
  clearInterval(clockTimer)
  clearTimeout(hideTimer)
  job.dataset.state = state
  job.hidden = false
  $('#job small').textContent = message
  $('#retry').hidden = state !== 'error'
  $('#cancel').hidden = state === 'ready'
  $('#cancel').textContent = state === 'error' ? 'Dismiss' : 'Cancel'
  canvas.setAttribute('aria-busy', String(state === 'busy'))
  if (state === 'ready') hideTimer = setTimeout(() => { job.hidden = true }, 1600)
}

function cancelLoad() {
  clearInterval(clockTimer)
  clearTimeout(hideTimer)
  canvas.setAttribute('aria-busy','false')
  measure = null
  pending?.controller.abort()
  pending = null
  job.hidden = true
  seedInput.value = currentSeed
  $('#edit').disabled = $('#export').disabled = false
  if (!current) {
    $('fieldset').disabled = true
    status.hidden = false
    status.textContent = 'Choose a seed to start'
  }
}

async function loadTree(id, seed) {
  if (pending?.id === id && pending.seed === seed) return
  if (current === id && currentSeed === seed) return cancelLoad()
  pending?.controller.abort()
  measure = null
  seedInput.value = seed
  const controller = new AbortController()
  const {signal} = controller
  pending = {id,seed,controller}
  const name = catalog[id]
  const started = performance.now()
  const elapsed = () => { $('#elapsed').textContent = Math.floor((performance.now()-started)/1000)+'s' }
  status.hidden = true
  $('#job img').src = './thumbs/'+id+'.jpg'
  $('#job strong').textContent = name+' · '+seed
  $('#edit').disabled = $('#export').disabled = true
  const update = step => {
    if (signal.aborted) return
    const phase = 'Full model'
    const label = step < 1 ? 'Growing branches' : step < 1.5 ? 'Building mesh' : step < 2 ? 'Materials' : 'GPU upload'
    const percent = Math.floor(100*step/3)
    const bar = $('#job progress')
    bar.value = percent
    bar.setAttribute('aria-label',phase)
    $('#completion').textContent = percent+'%'
    $('#job small').textContent = phase+' · '+label
  }
  showJob('busy','Preparing tree…')
  $('#job progress').value = 0
  $('#job progress').setAttribute('aria-label','Preparing tree')
  $('#completion').textContent = '0%'
  elapsed()
  clockTimer = setInterval(elapsed,1000)
  $('#retry').onclick = () => loadTree(id,seed)
  const timeout = setTimeout(() => controller.abort(new Error('Timed out. Try another seed.')),210000)
  try {
    await renderer.loadModel(id,seed,signal,update)
    signal.throwIfAborted()
    update(3)
    const changedSpecies = current !== id
    measure = [name + ' ' + seed, started]
    current = id
    currentSeed = seed
    seeds.set(id,seed)
    selectSpecies(id,name)
    if (changedSpecies) resetView()
    dirty = true
    previous = sampleStart = undefined
    frames = 0
    elapsed()
    showJob('ready','Model ready')
  } catch (error) {
    if (pending?.controller !== controller) return
    seedInput.value = currentSeed
    showJob('error',error.message)
    status.hidden = true
    console.error(error)
  } finally {
    clearTimeout(timeout)
    if (pending?.controller === controller) {
      pending = null
      $('#edit').disabled = $('#export').disabled = false
      $('fieldset').disabled = !current
    }
  }
}

async function savePose(edit = false) {
  const button = $(edit ? '#edit' : '#export')
  // Open during the click, before GLB baking loses browser user activation.
  const tab = edit ? window.open('about:blank','_blank') : null
  if (edit && !tab) return showError(Error('Allow pop-ups to open Nova Editor.'))
  if (tab) {
    tab.opener = null
    tab.document.title = 'Nova Editor'
    tab.document.body.textContent = 'Preparing tree for Nova Editor…'
  }
  const label = button.textContent
  const resume = playing
  setPlaying(false)
  button.textContent = 'Exporting…'
  species.disabled = $('fieldset').disabled = true
  for (const control of $('#seeds').elements) control.disabled = true
  status.hidden = true
  try {
    updatePose()
    const mode = $('#mode').value
    const snapshot = {mode,species:current,seed:currentSeed,time,growth:growthTime/14,growthSpeed:Number(speed.value),windLevel:wind.valueAsNumber}
    const blob = await renderer.exportPose(snapshot)
    const stage = Math.round(snapshot.growth*100) + 'pct'
    const suffix = {static:'growth-'+stage,wind:'wind-loop-'+stage,growth:'growth-wind'}
    const filename = current + '-' + currentSeed + '-' + suffix[mode] + '.glb'
    if (tab) {
      if (blob.size > 128*1024*1024) throw Error('Nova Editor accepts up to 128 MiB. Try Static or download the GLB.')
      if (tab.closed) return
      await navigator.serviceWorker.register('./tree-editor-sw.js')
      await navigator.serviceWorker.ready
      const path = new URL('./edit/'+crypto.randomUUID()+'/'+filename,document.baseURI).pathname
      const cache = await caches.open('nova-tree-edits')
      await cache.put(path,new Response(blob,{headers:{'Content-Type':'model/gltf-binary'}}))
      for (const old of (await cache.keys()).slice(0,-5)) await cache.delete(old)
      const editor = new URL('./nova-editor/',document.baseURI)
      editor.searchParams.set('glb',path)
      tab.location.replace(editor.href)
      return
    }
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = filename
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href),60000)
  } catch (error) {
    tab?.close()
    showError(error)
  } finally {
    button.textContent = label
    species.disabled = $('fieldset').disabled = false
    for (const control of $('#seeds').elements) control.disabled = false
    setPlaying(resume)
  }
}

async function tick() {
  if (current && (playing || dirty)) {
    const now = performance.now()
    if (playing && previous !== undefined) {
      const dt = (now - previous) / 1000
      growthTime = Math.min(14, growthTime + dt * Number(speed.value))
      time = (time + dt) % windPeriod
    }
    previous = now
    dirty = false
    try {
      updatePose()
      const timing = measure
      await renderer.drawFrame()
      const end = performance.now()
      if (timing && measure === timing) {
        console.info(timing[0] + ' rendered in ' + Math.round(end-timing[1]) + ' ms')
        measure = null
      }
      sampleStart ??= end
      if (playing && end - sampleStart >= 750) {
        $('#fps').textContent = (frames * 1000 / (end - sampleStart)).toFixed(1) + ' FPS'
        frames = 0
        sampleStart = end
      }
      frames++
    } catch (error) {
      setPlaying(false)
      showError(error)
    }
  }
  requestAnimationFrame(tick)
}

async function start() {
  catalog = await (await fetch('./catalog.json')).json()
  for (const [id,name] of Object.entries(catalog)) {
    const item = document.createElement('button')
    item.value = id
    const photo = new Image()
    photo.loading = 'lazy'
    photo.alt = ''
    photo.src = './thumbs/' + id + '.jpg'
    item.append(photo,name)
    item.onclick = () => {
      gallery.close()
      loadTree(id,seeds.get(id) ?? 38)
    }
    $('#gallery').append(item)
  }
  species.onclick = () => {
    gallery.showModal()
    $('#gallery [aria-pressed="true"]')?.scrollIntoView({block:'nearest'})
  }
  $('#close').onclick = () => gallery.close()
  gallery.onclick = e => {
    if (e.target !== gallery) return
    const box = gallery.getBoundingClientRect()
    if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) gallery.close()
  }
  renderer = await createStudio(canvas, () => { dirty = true }, showError)
  new ResizeObserver(() => {
    const scale = Math.min(devicePixelRatio,2)
    canvas.width = Math.round(canvas.clientWidth * scale)
    canvas.height = Math.round(canvas.clientHeight * scale)
    renderer.setViewWidth(Math.round(viewWidth() * scale))
    dirty = true
  }).observe(canvas)
  $('#reset').onclick = resetView
  $('#export').onclick = () => savePose()
  $('#edit').onclick = () => savePose(true)
  play.onclick = () => setPlaying(!playing)
  $('#grow').onclick = () => {growthTime = time = 0; setPlaying(true)}
  age.oninput = () => {growthTime = age.valueAsNumber; setPlaying(false); dirty = true}
  wind.oninput = () => {
    const level = wind.valueAsNumber
    $('#strength').textContent = ['Calm','Light','Light','Moderate','Moderate','Moderate','Strong','Strong','Strong'][level]
    dirty = true
  }
  species.disabled = false
  $('#seeds').onsubmit = event => {
    event.preventDefault()
    loadTree(pending?.id ?? current ?? 'oak',seedInput.valueAsNumber)
  }
  $('#random').onclick = () => {
    const last = pending?.seed ?? currentSeed
    let seed
    do { seed = Math.floor(Math.random()*1000000) } while (seed === last || seed === currentSeed)
    loadTree(pending?.id ?? current ?? 'oak',seed)
  }
  $('#cancel').onclick = cancelLoad
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !gallery.open && !job.hidden) cancelLoad()
  })
  requestAnimationFrame(tick)
  loadTree('oak',38)
}

start().catch(showError)
