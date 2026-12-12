// Nova skin records store the morph targets after the vertex array.
struct Skin {
  position: vec4f, normal: vec4f, joints: vec4u, weights: vec4f
}
struct Scene {
  eye: vec4f, right: vec4f, up: vec4f, forward: vec4f, sun: vec4f, soil: vec4f, leafUV: vec4f, petalUV: vec4f
}
@group(0) @binding(0) var<uniform> scene: Scene;
@group(0) @binding(1) var<storage,read> skin: array<Skin>;
@group(0) @binding(2) var<storage,read> palette: array<mat4x4f>;
@group(0) @binding(3) var heights: texture_2d<f32>;
@group(0) @binding(4) var tree: texture_2d<f32>;
@group(0) @binding(5) var linearSampler: sampler;

@group(0) @binding(6) var<storage,read> bindVertices: array<vec4f>;
@group(0) @binding(7) var foliage: texture_2d<f32>;
struct Projected {
  @location(1) maskUV: vec2f,
  @builtin(position) position: vec4f,
  @location(0) height: f32
}
fn mapCoord(p: vec2f) -> vec2f {
  return (p + scene.sun.xz * 0.95) / 4.5 + 0.5;
}
@vertex fn projectTree(@builtin(vertex_index) id: u32) -> Projected {
  let v = skin[id];
  var p = v.position;
  if (v.normal.w > 0.0) {
    let first = u32(v.normal.w) - 1u;
    let count = skin[first].joints.z;
    for (var i=0u; i<count; i++) {
      let d = skin[first+i];
      let j = d.joints.y;
      p += vec4f(d.position.xyz * palette[d.joints.x][j/4u][j%4u],0);
    }
  }
  var world = vec3f(0);
  for (var i=0u; i<4u; i++) {
    if (v.weights[i] > 0) { world += (palette[v.joints[i]] * p).xyz * v.weights[i]; }
  }
  let h = world.y - scene.eye.w;
  let uv = mapCoord(world.xz - scene.sun.xz * h);
  var maskUV = vec2f(-1.);
  let tag = bindVertices[id*5u+3u].x;
  if(tag < -0.5){
    let tile = select(scene.leafUV, scene.petalUV, tag < -2.5);
    maskUV = bindVertices[id*5u+2u].xy*tile.xy+tile.zw;
  }
  return Projected(maskUV,vec4f(uv.x*2-1,1-uv.y*2,0,1),h);
}
override alphaCutoff: f32;
@fragment fn heightMap(v: Projected) -> @location(0) f32 {
  if(v.maskUV.x >= 0. && textureSampleLevel(foliage,linearSampler,v.maskUV,0.).a < alphaCutoff){discard;}
  return max(v.height,0);
}

@vertex fn screen(@builtin(vertex_index) id:u32) -> @builtin(position) vec4f {
  return vec4f(f32(id & 1u)*4-1,f32(id & 2u)*2-1,0,1);
}
fn shadow(uv:vec2f) -> f32 {
  if (any(uv < vec2f(0.0)) || any(uv > vec2f(1.0))) { return 0; }
  // Estimate the light blocker height, then widen the filter for high leaves.
  var sum = 0.0;
  var hits = 0.0;
  for (var i=0; i<9; i++) {
    let offset = vec2f(f32(i%3)-1,f32(i/3)-1)*0.003;
    let h = textureSampleLevel(heights,linearSampler,uv+offset,0).r;
    sum += h;
    hits += step(0.001,h);
  }
  let radius = 0.0008 + 0.005 * sum / max(hits,1.0);
  var coverage = 0.0;
  var dir = vec2f(1,0);
  for (var i=0; i<20; i++) {
    let delta = radius * sqrt((f32(i)+0.5)/20) * dir;
    let h = textureSampleLevel(heights,linearSampler,uv+delta,0).r;
    coverage += smoothstep(0.0,0.038,h);
    dir = mat2x2f(-0.73737,0.67549,-0.67549,-0.73737) * dir;
  }
  return coverage / 20;
}
fn soilHash(cell: vec2f) -> f32 {
  var p = fract(cell.xyx * vec3f(0.1031,0.1030,0.0973));
  p += dot(p,p.yzx+33.33);
  return fract((p.x+p.y)*p.z);
}
fn soilNoise(p: vec2f) -> f32 {
  let cell = floor(p);
  let u = smoothstep(vec2f(0),vec2f(1),fract(p));
  return mix(mix(soilHash(cell),soilHash(cell+vec2f(1,0)),u.x),
             mix(soilHash(cell+vec2f(0,1)),soilHash(cell+vec2f(1,1)),u.x),u.y);
}
fn earth(ground:vec2f, base:vec3f, footprint:f32) -> vec3f {
  let p = ground-scene.soil.xy;
  let distanceToRoot = length(p/scene.soil.zw);
  if (distanceToRoot > 1.35) { return base; }
  let clumps = soilNoise(p*18+12.7);
  let grit = soilNoise(p*93+3.1);
  let fine = mix(soilNoise(p*245),0.5,smoothstep(0.002,0.009,footprint));
  let edge = distanceToRoot + (soilNoise(p*7+8.2)-0.5)*0.32 +
    (clumps-0.5)*0.22 + (grit-0.5)*0.22 + (fine-0.5)*0.15;
  let mask = 1-smoothstep(0.62,1.13,edge);
  let loam = mix(vec3f(0.29,0.205,0.143),vec3f(0.57,0.446,0.335),clumps);
  let grain = (grit-0.5)*0.19 + (fine-0.5)*0.17;
  let pebbles = smoothstep(0.76,0.89,grit)*vec3f(0.16,0.15,0.13);
  let contact = 0.72+0.28*smoothstep(0.12,0.55,distanceToRoot);
  return mix(base,(loam+grain+pebbles)*contact,mask);
}
@fragment fn studio(@builtin(position) pixel:vec4f) -> @location(0) vec4f {
  // The tree and ground rays use the same screen-space panel offset.
  let source = pixel.xy + vec2f(scene.sun.w,0);
  let size = vec2f(textureDimensions(tree));
  if (source.x < size.x) {
    let color = textureLoad(tree,vec2i(source),0);
    if (color.a > 0.5) { return vec4f(color.rgb,1); }
  }
  let uv = source / size;
  let ray = scene.forward.xyz + scene.right.xyz * scene.right.w * (2*uv.x-1)
    + scene.up.xyz * scene.up.w * (1-2*uv.y);
  let warm = vec3f(0.685,0.658,0.618);
  var floorColor = warm * (0.76 + 0.24*smoothstep(0.0,0.48,uv.y));
  if (ray.y < -0.0001 && scene.eye.y > scene.eye.w) {
    let t = (scene.eye.w-scene.eye.y)/ray.y;
    let ground = scene.eye.xz + t*ray.xz;
    let footprint = 2*t*scene.up.w / (f32(textureDimensions(tree).y)*abs(ray.y));
    floorColor = earth(ground,floorColor,footprint);
    let shade = shadow(mapCoord(ground));
    floorColor *= mix(vec3f(1),vec3f(0.51,0.55,0.62),shade);
  }
  return vec4f(floorColor,1);
}
