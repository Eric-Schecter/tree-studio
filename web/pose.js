// Compose the local rotation with its parent. Scale is absolute so small
// growth factors do not compound down the chain.
const smooth=x=>{x=Math.min(1,Math.max(0,x));return x*x*(3-2*x)}
export const windPeriod=6
export function pose(joints,age,clock,wind,out,frame) {
  const phase=clock*2*Math.PI/windPeriod
  for(let i=0;i<joints.length;i++){
    const j=joints[i], p=j.parent, k=i*16, b=p*16, [x,y,z]=j.base
    const growth=Math.max(.0001,smooth((age-j.birth)/(j.leaf?3.1:p<0?5:3.8)))
    const load=smooth((age-6.9-j.birth*.23)/3.3)
    const settle=1+.21*Math.sin(Math.PI*2*smooth((age-10)/4))
    const gust=wind*.25*(.74*Math.sin(phase+z*.36-y*.28)+.36*Math.sin(2*phase+x*.43+j.phase*.21)+.19*Math.sin(4*phase+j.phase))
    const sway=Math.sin(growth*2*Math.PI+j.phase)*growth*(1-growth)*5
    const sag=load*settle*Math.min(1.65,Math.sqrt(j.mass)*1.34)
    const bend=j.flex*(sag+sway)
    const ax=(Math.sin(j.dir)*bend+j.flex*gust*.36)*.5
    const az=(-Math.cos(j.dir)*bend-j.flex*gust)*.5
    const norm=Math.hypot(ax,az),f=norm?Math.sin(norm)/norm:1
    const u=ax*f,v=az*f,w=Math.cos(norm)
    let qx=u,qy=0,qz=v,qw=w,tx=x,ty=y,tz=z
    if(p>=0){
      const parent=joints[p], [a,c,d,e]=parent.q
      qx=e*u+a*w+c*v; qy=c*w+d*u-a*v; qz=e*v+d*w-c*u; qw=e*w-a*u-d*v
      tx=out[b]*x+out[b+4]*y+out[b+8]*z+out[b+12]
      ty=out[b+1]*x+out[b+5]*y+out[b+9]*z+out[b+13]
      tz=out[b+2]*x+out[b+6]*y+out[b+10]*z+out[b+14]
    }
    j.q=[qx,qy,qz,qw]
    const s=2*growth
    out[k]=growth-s*(qy*qy+qz*qz);out[k+1]=s*(qx*qy+qw*qz);out[k+2]=s*(qx*qz-qw*qy)
    out[k+4]=s*(qx*qy-qw*qz);out[k+5]=growth-s*(qx*qx+qz*qz);out[k+6]=s*(qy*qz+qw*qx)
    out[k+8]=s*(qx*qz+qw*qy);out[k+9]=s*(qy*qz-qw*qx);out[k+10]=growth-s*(qx*qx+qy*qy)
    for(let a=0;a<3;a++)out[k+12+a]=[tx,ty,tz][a]-out[k+a]*x-out[k+4+a]*y-out[k+8+a]*z
    out[k+15]=1
    if(frame)frame(i,tx,ty,tz,j.q,growth)
  }
}
