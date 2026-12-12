// Optional local static host. Production only needs the contents of web/.
import {createServer} from 'node:http'
import {createReadStream} from 'node:fs'
import {realpath,stat} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {extname,join} from 'node:path'
const root = await realpath(fileURLToPath(new URL('./web/',import.meta.url)))
const types = {html:'text/html; charset=utf-8',js:'text/javascript',mjs:'text/javascript',css:'text/css',json:'application/json',wasm:'application/wasm',glb:'model/gltf-binary',png:'image/png',jpg:'image/jpeg',svg:'image/svg+xml',wgsl:'text/plain',woff2:'font/woff2'}
createServer(async (req,res)=>{
  if (!['GET','HEAD'].includes(req.method)) return res.writeHead(405).end()
  try {
    const path = decodeURIComponent(new URL(req.url,'http://localhost').pathname)
    const file = await realpath(join(root,path,path.endsWith('/')?'index.html':''))
    if (!file.startsWith(root+'/')) throw Error()
    const info = await stat(file)
    if (!info.isFile()) throw Error()
    const tag = '"'+info.size+'-'+info.mtimeMs+'"'
    if (req.headers['if-none-match'] === tag) return res.writeHead(304,{etag:tag}).end()
    res.writeHead(200,{'content-type':types[extname(file).slice(1)] || 'application/octet-stream',
      'content-length':info.size,etag:tag,'cache-control':'no-cache'})
    if (req.method === 'HEAD') return res.end()
    createReadStream(file).on('error',()=>res.destroy()).pipe(res)
  } catch { res.writeHead(404).end() }
}).listen(8738,'127.0.0.1',()=>console.log('http://127.0.0.1:8738/'))
