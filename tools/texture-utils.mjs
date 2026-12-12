import {deflateSync,crc32} from 'node:zlib'
import {writeFileSync} from 'node:fs'

const clamp=x=>Math.min(1,Math.max(0,x))
export function png(name,N,pixel) {
  const word=x=>{const b=Buffer.alloc(4);b.writeUInt32BE(x);return b}
  function chunk(tag,bytes){
    const data=Buffer.concat([Buffer.from(tag),bytes])
    return Buffer.concat([word(bytes.length),data,word(crc32(data))])
  }
  const scan=Buffer.alloc(N*(1+4*N))
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){
    const color=pixel(y*N+x)
    for(let i=0;i<4;i++)scan[y*(1+4*N)+1+4*x+i]=Math.round(clamp(color[i])*255)
  }
  const header=Buffer.concat([word(N),word(N),Buffer.from([8,6,0,0,0])])
  writeFileSync(new URL('../web/leaves/'+name+'.png',import.meta.url),Buffer.concat([
    Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',header),chunk('IDAT',deflateSync(scan)),chunk('IEND',Buffer.alloc(0))
  ]))
}
export function noiseGrid(random){
  const grid=Float32Array.from({length:65536},random)
  const fade=t=>t*t*(3-2*t)
  return (x,y)=>{
    const i=Math.floor(x),j=Math.floor(y),u=fade(x-i),v=fade(y-j)
    const row=k=>(1-u)*grid[(i+256*k)&65535]+u*grid[(i+1+256*k)&65535]
    return row(j)*(1-v)+row(j+1)*v-.5
  }
}
