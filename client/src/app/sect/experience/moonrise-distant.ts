import { BufferAttribute, type BufferGeometry, DoubleSide, Mesh, MeshBasicMaterial } from "three";
import { Workshop, tau, type Knot, type Pigment, type P } from "./footgate-shop";
import { patchMaterial, SECT_PULL } from "./materials";

// For the two skyline models all the pigment, local shadow and surface
// type fit into five bytes. No extra samplers, shadow pass or texture.
export const slate: Pigment = [34,39,49,0];
export const stone: Pigment = [72,76,78,0];
export const pale: Pigment = [114,111,109,0];
export const tile: Pigment = [11,24,38,2];
export const blue: Pigment = [6,29,53,2];
export const coal: Pigment = [5,8,11,1];
export const timber: Pigment = [94,36,13,0];
export const red: Pigment = [87,9,5,0];
export const brass: Pigment = [144,73,18,1];
export const amber: Pigment = [255,116,37,3];
export const silver: Pigment = [117,173,249,4];
export const path: Pigment = [73,69,62,5];

const skyFinish = /* glsl */ `
  varying vec2 vRiser;
  varying vec3 vRiserFrame;
  uniform float uRiserDay;
  // In the coarse cliff the bore is filled. Trace the short tunnel
  // behind its rim analytically, including the drop to the deck and
  // the diamond lattice 7.35 m behind the mouth (abode.py, _cave).
  vec3 caveScreen(vec2 pane,vec3 view,float distanceToEye) {
    vec2 slope=vec2(dot(view.xz,vec2(.75939988,.65062418)),view.y)
      /max(.18,dot(view.xz,vec2(-.65062418,.75939988)));
    float depth=7.35+.226;
    float a=max(1.e-7,dot(slope,slope));
    float b=dot(slope,pane);
    float side=(b+sqrt(max(.0,b*b+a*(3.2*3.2-dot(pane,pane)))))/a;
    float floorAt=max(.0,pane.y+3.)/max(1.e-6,slope.y);
    float t=min(depth,min(side,floorAt));
    vec2 hit=pane-t*slope;
    float light=exp(-.088*(t-3.226)*(t-3.226));
    vec3 wall=vec3(.046,.025,.016)+light*vec3(.273,.094,.022);
    vec3 plank=vec3(.139,.05,.013)+vec3(.499,.243,.081)*light*exp(-.298*hit.x*hit.x);
    vec3 room=mix(wall,plank,step(floorAt,side));
    vec2 lattice=hit+vec2(.0,.7);
    vec2 diamond=abs(fract(vec2(lattice.x+lattice.y,lattice.x-lattice.y)*1.235+.5)-.5);
    float lath=smoothstep(.01,.168,min(diamond.x,diamond.y));
    lath=mix(lath,.68,smoothstep(233.,511.,distanceToEye));
    vec3 paper=vec3(1.483,.496,.117)*(.324+.676*lath);
    float edge=max(abs(lattice.x)-1.8,abs(lattice.y)-2.3);
    vec3 screen=mix(paper,vec3(.16,.049,.012),smoothstep(-.14,.05,edge));
    return mix(room,screen,step(depth,t));
  }
  vec3 smallArchitecture(vec3 p,vec3 c) {
    vec3 q=vRiserFrame;
    vec3 n=normalize(cross(dFdx(p),dFdy(p))+vec3(.0,1.e-10,.0));
    vec3 view=normalize(cameraPosition-p);
    vec3 moon=normalize(vec3(1839.3,1708.2,-5940.5)-p);
    vec3 sun=vec3(-.94397,.12187,.30671);
    vec3 reflected=reflect(-view,n);
    float kind=floor(vRiser.x+.5);
    float daylight=uRiserDay;
    float opening=.56+.44*n.y;
    float spec=pow(max(.0,dot(reflected,moon)),26.);
    float pin=pow(max(.0,dot(reflected,sun)),18.);
    float rim=pow(1.-min(1.,abs(dot(view,n))),3.);
    vec3 cold=vec3(.573,.74,1.);
    vec3 glow=vec3(1.,.393,.107);
    vec3 daylightSky=vec3(.334,.374,.466)*opening+vec3(.082,.055,.037);
    vec3 light=daylightSky+vec3(1.32,.733,.406)*max(.0,dot(n,sun));
    vec3 night=cold*(.123+.229*opening+.517*max(.0,dot(n,moon)));
    vec3 glint=mix(cold*spec,vec3(1.,.744,.406)*pin,daylight);
    glint+=.171*cold*rim;
    vec3 colour=c*mix(night,light,daylight);
    if (kind==1.) colour+=sqrt(c)*glint*.368;
    if (kind==2.) colour+=glint*.269+cold*(.024*opening+.027*rim);
    if (kind==3.) colour=vec3(2.844,1.03,.176)*(.98-.234*daylight);
    if (kind==6.) colour=caveScreen(q.xy-vec2(-8.,9.),view,length(cameraPosition-p));
    if (kind==4.) colour=c*(1.157-.57*daylight);
    vec2 slab=q.xz*vec2(.8333,1.25);
    slab.x+=.5*mod(floor(slab.y),2.);
    vec2 line=abs(fract(slab+.5)-.5);
    vec2 size=max(fwidth(slab),.005);
    if (kind==5.) {
      vec2 joint=1.-smoothstep(-.29*size,.039+.41*size,line);
      float grain=.87+.13*fract(71.183*fract(dot(floor(slab),vec2(.637,.71))));
      float forward=smoothstep(.69,.95,n.y);
      vec3 limestone=c*mix(vec3(1.176,1.301,1.484),vec3(1.611,1.622,1.708),daylight);
      colour=mix(colour,limestone,.921*forward)*grain*(1.-.343*max(joint.x,joint.y));
    }
    if (kind<3. || kind==5.) {
      float heat=.0;
      if (p.y>317.) {
        float e=length(q.xz)-8.56;
        float h=q.y-8.9;
        heat=1.58/(2.97+e*e+h*h);
        float nearArch=abs(length(vec2(q.x,q.y-6.702))-11.5)+abs(q.z-32.);
        colour+=cold*exp(-.847*nearArch)*.194;
        if (kind==1.) colour+=vec3(.341,.208,.094)*c*smoothstep(.32,.471,c.r);
      } else {
        vec3 d=q-vec3(-8.,8.47,-25.);
        heat=6.53/(4.12+dot(d,d));
        vec3 e=q-vec3(4.2,8.41,-18.7);
        heat+=4.27/(2.92+dot(e,e));
        vec2 foot=vec2(abs(q.x+8.)-2.8,q.z+5.173);
        vec2 middle=vec2(abs(q.x+8.)-3.4,q.z-13.827);
        heat+=5.97/(3.37+dot(foot,foot))+6.18/(3.69+dot(middle,middle));
        vec3 lamp=vec3(abs(q.x+8.)-5.4,q.y-7.31,q.z+24.653);
        heat+=4.78/(2.33+dot(lamp,lamp));
        float steps=smoothstep(-18.4,-18.018,q.z)*(1.-smoothstep(-4.15,-3.78,q.z));
        steps*=1.-smoothstep(1.96,2.18,abs(q.x+8.));
        colour=mix(colour,c*vec3(.827,.838,.895),steps*.764);
        float veranda=(1.-smoothstep(.269,.76,abs(q.y-5.89)))*smoothstep(-27.,-22.,q.z);
        colour+=c*vec3(.229,.192,.159)*veranda;
      }
      colour+=glow*heat*(.11+.848*c);
    }
    return colour*vRiser.y;
  }
`;

export function distantPaint() {
  const material = new MeshBasicMaterial({
    name:"moonrise.distant",vertexColors:true,side:DoubleSide,toneMapped:false,
  });
  patchMaterial(material,{lit:false,exposure:1});
  const patch = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.customProgramCacheKey = ()=>key+"|moonrise-distant";
  material.onBeforeCompile = function(shader, renderer) {
    patch.call(this,shader,renderer);
    shader.uniforms.uRiserDay=SECT_PULL.uSectPullAmount;
    shader.vertexShader = "attribute vec2 riser; varying vec2 vRiser; varying vec3 vRiserFrame;\n"+
      shader.vertexShader.replace("#include <project_vertex>",`
        #include <project_vertex>
        vRiser=riser*vec2(1.,.0078125);
        vRiserFrame=transformed;`);
    shader.fragmentShader = shader.fragmentShader
      .replace("void main() {",skyFinish+"\nvoid main() {")
      .replace("#include <opaque_fragment>",`
        outgoingLight=smallArchitecture(vSectWorld,vColor.rgb);
        #include <opaque_fragment>`);
  };
  return material;
}

export function* distantMesh(
  cut: BufferGeometry, material: MeshBasicMaterial, area: "abode"|"summit",
) {
  const { position, inlay } = cut.attributes;
  const packed = new Uint8Array(2*position.count);
  const src = inlay.array;
  for (let first=0;first<position.count;first+=2048) {
    const end = Math.min(first+2048,position.count);
    for (let j=first;j<end;j++) {
      packed[2*j]=src[4*j+2];
      packed[2*j+1]=Math.min(255,Math.round(src[4*j+3]*128));
    }
    yield;
  }
  cut.deleteAttribute("inlay");
  cut.deleteAttribute("normal");
  cut.setAttribute("riser",new BufferAttribute(packed,2));
  const mesh = new Mesh(cut,material);
  mesh.name = "moonrise.distant."+area;
  mesh.userData.proxyOf = area;
  if (area==="summit") {
    mesh.position.set(0,320,-1500);
    mesh.rotation.y = Math.atan2(185,165);
  } else {
    mesh.position.set(185,250,-1335);
    mesh.rotation.y = -Math.atan2(.65062418,.75939988);
  }
  mesh.updateMatrix();
  mesh.matrixAutoUpdate = false;
  return mesh;
}

// Sag of the eave and the ogee of the tile run are independent. The
// ribs touch all three corresponding stations of the reduced roof.
export function* canopy(
  s: Workshop, x: number, y: number, z: number,
  n: number, r: number, h: number, cap: number, colour: Pigment,
) {
  const run = Math.cos(Math.PI/n)*r, half = Math.sin(Math.PI/n)*r;
  const steps = n===4 ? 6:4;
  const rows = [[1,-.216,1],[1,0,1],[.6,.17*h,.36],[.32,.483*h,.08],[cap,h,0]];
  for (let k=0;k<n;k++) {
    s.place(x,y,z,tau*k/n);
    const point = (i: number,row: number[]):P=>{
      const u = 2*i/steps-1;
      const up = .082*r*row[2]*u*u;
      return [half*row[0]*u,row[1]+up,run*row[0]];
    };
    for (let j=1;j<rows.length;j++) for (let i=0;i<steps;i++) {
      const back=rows[j-1], front=rows[j];
      s.face(point(i,back),point(i+1,back),point(i+1,front),point(i,front),j===1 ? coal:colour,1,.83);
    }
    const rib: Knot[]=rows.slice(1).map(row=>[...point(steps,row),.105]);
    s.sweep(rib,4,coal,1.21,[1,0,0]);
    if (k%4===3) yield;
  }
  s.place();
}

export function* rimRail(
  s: Workshop, r: number, level: number, start: number, end: number, count: number,
) {
  s.place();
  const upper: Knot[]=[], lower: Knot[]=[];
  for (let i=0;i<=count;i++) {
    const a=start+(end-start)*i/count, x=r*Math.sin(a), z=r*Math.cos(a);
    upper.push([x,level+1.078,z,.114]);
    lower.push([x,level+.171,z,.175]);
    s.turn(x,level,z,[[.166,-.08,.47],[.134,1.217,.887],[0,1.344,1]],4,stone);
    if (i%24===23) yield;
  }
  s.sweep(upper,4,pale,.873,[0,1,0]);
  s.sweep(lower,4,slate,.762,[0,1,0]);
}