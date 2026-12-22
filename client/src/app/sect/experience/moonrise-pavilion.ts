import { type BufferGeometry, type IUniform, Mesh, MeshBasicMaterial, type Object3D } from "three";
import { finishScan } from "./finish-maps";
import { patchMaterial, SECT_PULL } from "./materials";
import { moonCollars } from "./moonrise-diadem";
import { moonSkirt } from "./moonrise-coping";
import { archStone, crescentMetal } from "./moonrise-arch";
import { marble } from "./moonrise-terrace";
import { moonHardware, socketHardware } from "./moonrise-cornice";

// One octant of the pavilion, with +z pointing out through the centre
// of the bay. The large silk pendants and the small lamps at the column
// heads are two separate rings, with different heights and radii.
const common = /* glsl */ `
  varying vec3 vSummit;
  uniform float uMoonDay;
  const vec3 silkTint = vec3(1.,.363,.086);
  const float bayTurn = .785398163;
  const float approach = .842479; // atan(185/165)
  vec2 rayAt(float a) { return vec2(sin(a),cos(a)); }
  vec2 inBay(vec2 p, vec2 axis) {
    return vec2(dot(p,vec2(axis.y,-axis.x)),dot(p,axis));
  }
  vec3 placePendant(vec2 axis,float radius,float height) {
    return vec3(axis.x*radius,height,axis.y*radius);
  }
  float bayAxis(vec2 p) {
    return floor(.5+(atan(p.x,p.y+.000001)-approach)/bayTurn);
  }
  float crestSpec(vec3 n, vec3 v, vec3 l, float a2) {
    float nv=max(.03,dot(n,v)), nl=max(.0,dot(n,l));
    vec3 halfRay = normalize(v+l+vec3(0.,.0001,.0));
    float nh=clamp(dot(n,halfRay),.0,1.);
    float a=1.+(a2-1.)*nh*nh;
    float g=nl*sqrt(nv*nv*(1.-a2)+a2)+nv*sqrt(nl*nl*(1.-a2)+a2);
    return .5*nl*a2/(a*a*g);
  }
  float fineLine(float gap,float radius,float aa) {
    return 1.-smoothstep(radius-aa,radius+aa,gap);
  }
  float silkBloom(vec3 d, vec3 v, float size) {
    float dist=dot(d,v);
    vec3 q=d-max(.0,dist)*v;
    return smoothstep(-.36,.11,dist)*exp2(-size*dot(q,q));
  }
`;

const roof = /* glsl */ `
  // The baked normals are geometric flats at the lip and change by a
  // full tile over a pixel near the summit. Broaden the little reflected
  // moon at distance, while preserving the curve of each glazed roll.
  vec3 silverTile(vec3 c, vec3 p, vec3 n, vec3 v, vec3 moon, float px) {
    float r=length(p.xz);
    vec2 radial=p.xz/max(.03,r);
    float top=step(13.33,p.y);
    float pitch=mix(mix(.228,.766,1.-smoothstep(4.64,9.45,r)),mix(.425,1.537,1.-smoothstep(.54,6.67,r)),top);
    vec3 sweep=normalize(vec3(pitch*radial.x,1.,pitch*radial.y));
    vec3 rolled=normalize(mix(sweep,n,.418));
    float up=max(.0,dot(sweep,moon));
    float ridge=smoothstep(.138,.83,abs(n.y)+.275*dot(n,sweep));
    vec3 reflected=reflect(-v,rolled);
    float rim=pow(1.-min(1.,abs(dot(sweep,v))),3.);
    float edge=pow(1.-min(1.,abs(dot(rolled,v))),3.);
    float lobe=crestSpec(rolled,v,moon,.057+.044*smoothstep(.012,.11,px));
    float sky=smoothstep(-.15,.56,reflected.y);
    float shell=dot(c,vec3(.24,.62,.14));
    float visible=smoothstep(.001,.077,shell);
    float seam=clamp(.45+.55*ridge+.39*dot(n,moon),.234,1.24);
    float foot=mix(10.328,13.59,top);
    float lip=1.-smoothstep(.01,.166,abs(p.y-foot));
    float awning=top+(1.-top)*smoothstep(4.746,6.671,r);
    vec3 cool=vec3(.511,.742,1.);
    vec3 base=mix(c,shell*cool,.487)*mix(.234,.516,awning)*seam;
    vec3 moonWash=cool*(.008+.083*up+rim*.069+edge*.071+sky*.021);
    float spec=pow(max(.0,dot(moon,reflected)),23.)*.441 + .114*lobe;
    vec3 glints=cool*spec + lip*vec3(.083,.103,.128)*(.2+.46*sky+.431*up);
    return base+(.19+.81*visible)*(moonWash*seam+glints)*(awning*.64+.36);
  }
`;

const pendant = /* glsl */ `
  vec3 foldSilk(vec3 c, vec3 p, vec3 n, vec3 v, vec3 moon,float px) {
    float a=approach+bayTurn*floor(.5+(atan(p.x,p.z)-approach)/bayTurn-.5)+.5*bayTurn;
    vec2 radial=rayAt(a);
    vec2 panel=inBay(p.xz,radial);
    vec2 q=panel-vec2(.0,9.03);
    float h=p.y-8.681;
    float warm=exp(-1.461*dot(vec3(q,h),vec3(q,h)));
    float polish=crestSpec(n,v,moon,.039);
    float rim=pow(1.-min(1.,abs(dot(n,v))),2.);
    float up=smoothstep(-.13,.91,n.y);
    float gilded=smoothstep(.005,.019,c.r-.942*c.b);
    vec3 metal=mix(vec3(.039,.076,.096),vec3(.349,.212,.071),gilded);
    vec3 glow=(.29+1.03*up)*metal*(.056+.199*rim+.096*polish);
    vec3 painted=c*(.674+.114*warm)+glow;
    painted+=metal*silkTint*warm*(.146+.451*max(.0,-n.y));
    if (p.y>8.181 && p.y<9.231 && length(q)<.54) {
      float face=atan(q.x,q.y)/bayTurn;
      float across=fract(face+.5)-.5;
      float ribGap=(.5-abs(across))*.353;
      float aa=clamp(.52*px,.001,.072);
      float filigree=min(abs(.445-abs(h)),abs(.389-abs(h)));
      float band=1.-smoothstep(.006-aa,.025+aa,filigree);
      float rib=fineLine(ribGap,.024,aa);
      float inner=exp(-7.72*h*h-2.22*across*across);
      float weave=.92+.08*cos(69.*h)*(1.-smoothstep(.015,.052,px));
      vec3 silk=mix(vec3( .295,.051,.009),vec3(2.37,1.213,.287),inner);
      float panelMask=1.-clamp(.989*rib+.818*band,0.,.974);
      painted=mix(painted*.311,weave*silk,panelMask);
    }
    return painted;
  }
  vec3 insideLamp(vec3 c, vec3 p, vec3 n, vec3 v, vec3 moon,float px) {
    float reach=length(p.xz);
    if (reach>7.24 && reach<8.1) {
      float centre=exp(-22.1*pow(abs(p.y-9.928),2.));
      c=mix(vec3(.799,.141,.022),vec3(1.694,.662,.134),centre);
    } else if (reach<5.63) {
      c=mix(vec3(.86,.35,.067),vec3(2.97,1.72,.544),exp(-64.*abs(p.y-4.382)*abs(p.y-4.382)));
    }
    return c;
  }
`;

const lightPair = /* glsl */ `
  vec3 pairLight(vec3 d,vec3 n,vec3 v,vec3 paint, float gloss, float scale) {
    float d2=dot(d,d);
    vec3 l=d*inversesqrt(d2+.003);
    float nl=dot(n,l);
    float edge=crestSpec(n,v,l,.028+.134/(1.+d2));
    // Wrap through the width of the silk and retain a small reflected
    // contribution from the soffits even at grazing angles.
    vec3 diffuse=paint*(.079+.928*max(.0,nl+.061));
    float gleam=gloss*(.043*edge+.098*pow(max(.0,dot(reflect(-v,n),l)),14.));
    return silkTint*(diffuse+gleam)*scale/(.621+d2);
  }
`;
const lacquer = lightPair + /* glsl */ `
  uniform float uInk;
  uniform sampler2D tInk;
  vec3 celestialWood(vec3 c,vec3 p,vec3 n,vec3 v,vec3 moon,float px) {
    float side=bayAxis(p.xz);
    vec2 axis=rayAt(approach+bayTurn*side);
    vec2 bay=inBay(p.xz,axis);
    vec2 left=rayAt(approach+bayTurn*(side-.5));
    vec2 right=rayAt(approach+bayTurn*(side+.5));
    vec2 corner=mix(left,right,step(.0,bay.x));
    vec3 a=placePendant(left,9.03,8.69)-p;
    vec3 b=placePendant(right,9.03,8.69)-p;
    vec3 upper=placePendant(corner,7.688,9.928)-p;
    vec3 wick=vec3(1.742,4.385,5.076)-p;
    float h=p.y;
    float z=bay.y;
    float x=bay.x;
    float r=length(p.xz);
    vec2 delta=p.xz-7.*corner;
    float stem=length(delta);
    float post=smoothstep(3.17,3.33,h)*(1.-smoothstep(8.57,8.79,h))*
      smoothstep(.26,.305,stem)*(1.-smoothstep(.329,.353,stem));
    vec3 shaft=vec3(delta.x,.000001,delta.y)/max(.001,stem);
    n=normalize(mix(n,shaft,.92*post));
    float red=smoothstep(.002,.064,c.r-max(c.g*1.83,c.b*1.26));
    float blue=smoothstep(.001,.042,c.b-.664*c.r);
    float warm=smoothstep(.004,.069,c.r-c.b*1.6);
    float metal=warm*(1.-red)*smoothstep(.036,.166,c.g);
    float nv=abs(dot(n,v));
    float rim=pow(1.-clamp(nv,.0,1.),3.);
    float open=smoothstep(5.33,8.31,r);
    float awning=1.-.88*smoothstep(10.1,10.81,h);
    float cover=smoothstep(2.98,3.56,h)*(1.-smoothstep(8.39,9.78,h));
    vec3 ground=vec3(.293,.318,.339);
    vec3 paint=mix(vec3(.064,.038,.021),vec3(.016,.081,.095),blue);
    paint=mix(paint,vec3(.172,.023,.012),red);
    paint=mix(paint,vec3(.498,.258,.041),metal);
    paint=mix(paint,ground,(1.-warm)*(1.-smoothstep(2.86,3.42,h)));
    paint=mix(paint,vec3(.316,.032,.011),post);
    float gloss=.146+.758*post+.568*metal;
    float sun=max(.0,dot(n,moon));
    float sky=.036+.057*open+.032*clamp(n.y+.6,.0,1.);
    vec3 shade=paint*sky*vec3(.59,.754,1.)+vec3(.003,.004,.007)*(.39+open);
    shade+=vec3(.47,.682,1.)*sun*open*(.11*paint+.024*rim+.081*rim*post);
    shade+=vec3(.32,.561,.843)*crestSpec(n,v,moon,.031)*gloss*open*.033;
    shade+=vec3(.022,.046,.076)*rim*gloss*open*(.512+.488*cover);
    vec3 glow=pairLight(a,n,v,paint,gloss,4.747)+pairLight(b,n,v,paint,gloss,4.747);
    glow+=pairLight(wick,n,v,paint,gloss,2.415);
    glow+=pairLight(upper,n,v,paint,gloss,1.234);
    float veil=.346*silkBloom(wick,v,8.19);
    veil+=.061*(silkBloom(a,v,2.23)+silkBloom(b,v,2.23))+.073*silkBloom(upper,v,5.13);
    float lum=dot(c,vec3(.32,.535,.145));
    float old=clamp(.42+.68*smoothstep(.012,.194,lum),.38,.978);
    vec3 ambient=mix(c,vec3(lum)*vec3(.84,.94,1.19),.247)*(.157+.119*blue);
    vec3 panel=ambient+shade+glow*old*awning+silkTint*veil;
    // The rolled blind is just outboard of the head beam. A second,
    // softer curtain of gauze, 25 cm farther in, hangs below its roll.
    float blind=min(abs(side+2.),abs(side))<.5 ? 1.:.0;
    if (blind>.5 && abs(x)<2.251 && h<8.17 && h>4.435 && post<.01) {
      float openSide=1.-smoothstep(1.458,2.35,abs(x));
      float edgeShade=.58+.42*openSide;
      float light=.542+.458*openSide;
      if (abs(z-6.567)<.022 && h>5.542) {
        float reed=(h-5.541)*17.;
        float occlusion=mix(.8,1.,smoothstep(5.57,5.855,h));
        occlusion*=1.-.495*smoothstep(7.536,8.264,h);
        float warp=.5+.5*sin(floor(reed)*237.13);
        float gap=abs(fract(reed)-.5);
        float crisp=1.-smoothstep(.011,.059,px);
        float grain=.883+.117*(.5+.5*sin(h*37.44+x*.32));
        float slat=mix(.811,1.-.457*smoothstep(.379,.5,gap),crisp)*mix(1.,.723+.277*warp,crisp);
        float edge=min(abs(abs(x)-2.133),abs(h-5.792));
        float stripe=fineLine(edge,.022,clamp(px*.52,.001,.057));
        float centre=exp(-.31*x*x-.628*(h-6.25)*(h-6.25));
        vec3 soft=vec3(.352,.153,.056)*(.28+centre*.814);
        vec3 reedFace=vec3(.49,.228,.087);
        vec3 fill=pairLight(a,n,v,reedFace,.02,3.88)+pairLight(b,n,v,reedFace,.02,3.88);
        // Two related wash paintings. Cap the footprint at the
        // edge of the screen so neither scene wraps into its top hem.
        vec2 paperUV=vec2(.5+x/4.5,(8.147-h)/2.61);
        float fade=smoothstep(.0,.037,min(.5-abs(.5-paperUV.x),.5-abs(.5-paperUV.y)));
        float mip=clamp(log2(57.*px),.0,5.);
        vec2 pigment=textureLod(tInk,clamp(paperUV,.022,.978),mip).rg;
        float bamboo=mix(pigment.r,pigment.g,step(-.5,side));
        float inkShade=exp2(-uInk*fade*3.573*max(.0,bamboo-.056));
        panel=(fill+soft*1.243)*slat*grain*edgeShade*occlusion*(1.-.726*stripe)*inkShade;
      }
      if (abs(z-6.317)<.089) {
        float fold=.746+.254*cos(x*13.9626);
        float distanceDown=smoothstep(4.47,5.798,h);
        float linen=fineLine(abs(h-4.596),.021,clamp(px*.53,.003,.072));
        vec3 paper=mix(vec3(.531,.612,.676),vec3(.921,.596,.344),distanceDown);
        panel=paper*.27*light*fold*(1.-.428*linen)*(1.-.4*distanceDown);
      }
    }
    return panel;
  }
`;

const silver = /* glsl */ `
  vec3 cupMetal(vec3 c,vec3 p,vec3 n,vec3 v,vec3 moon,float px) {
    float angle=bayTurn*bayAxis(p.xz)+approach;
    float h=p.y;
    vec2 offset=inBay(p.xz,rayAt(angle));
    float close=1.-smoothstep(18.57,19.12,h);
    float r=max(.0001,length(p.xz));
    vec3 axis=vec3(p.x,.0,p.z)/r;
    if (h>18.91) n=normalize(mix(n,axis,.49*(1.-abs(n.y))));
    float rim=pow(1.-min(1.,abs(dot(n,v))),2.);
    float polished=crestSpec(n,v,moon,.039);
    vec3 mirror=reflect(-v,n);
    float up=smoothstep(-.34,.523,mirror.y);
    float edge=exp(-67.*mirror.y*mirror.y);
    float mica=.014+.161*up+.053*rim+.04*edge+.087*polished;
    vec3 cold=vec3(.572,.738,1.);
    vec3 backdrop=c*.261+mica*cold;
    vec3 wick=vec3(1.742,4.385,5.076)-p;
    if (close>.0) {
      vec2 corner=rayAt(angle+bayTurn*(step(.0,offset.x)-.5));
      vec3 source=placePendant(corner,9.03,8.69)-p;
      vec3 alloy=vec3(.331,.157,.036);
      vec3 soft=pairLight(wick,n,v,alloy,.732,3.265)+pairLight(source,n,v,alloy,.852,4.149);
      backdrop=mix(backdrop,c*.2+alloy*mica+.26*silkTint*silkBloom(wick,v,6.57)+soft,close);
    }
    if (h>12.336 && h<13.117) {
      float edge=fineLine(abs(h-12.723),.034,.021);
      float stripe=smoothstep(.0,.726,cos(atan(p.x,p.z)*64.));
      backdrop=mix(c*.108+vec3(.011,.029,.04)*(.33+.42*stripe+up),vec3(.16,.072,.021),edge*.762);
    }
    return backdrop;
  }
`;


const hardware = /* glsl */ `
  varying vec3 vCoveNormal;
  varying vec2 vCove;
  vec3 brackets(vec3 c,vec3 p) {
    vec3 q=p-vec3(.0,320.,-1500.);
    vec3 n=normalize(vCoveNormal);
    vec3 v=normalize(cameraPosition-p);
    vec3 moon=normalize(vec3(1839.3,1708.2,-5940.5)-p);
    float a=approach+bayTurn*bayAxis(q.xz);
    vec2 left=rayAt(a-.5*bayTurn),right=rayAt(a+.5*bayTurn);
    vec2 corner=dot(left,q.xz)>dot(right,q.xz) ? left:right;
    float metal=vCove.x;
    float sky=smoothstep(-.39,.89,n.y);
    float ridge=smoothstep(10.025,12.015,q.y);
    float open=max(ridge,1.-smoothstep(6.76,9.519,q.y));
    float shine=.163+metal*.736;
    vec3 b=pairLight(placePendant(left,9.03,8.69)-q,n,v,c,shine,5.795);
    b+=pairLight(placePendant(right,9.03,8.69)-q,n,v,c,shine,5.795);
    b+=pairLight(placePendant(corner,7.688,9.928)-q,n,v,c,shine,1.117);
    vec3 copper=mix(c,vec3(.488,.214,.044),.092*metal);
    vec3 colour=mix(vec3(.546,.713,1.),vec3(.962,.806,.681),uMoonDay);
    float glint=crestSpec(n,v,moon,.038);
    vec3 reflected=reflect(-v,n);
    float rim=pow(1.-min(1.,abs(dot(n,v))),3.);
    vec3 ambient=c*(.193+.161*sky+.63*ridge*max(.0,dot(n,moon)));
    vec3 accent=.163*glint*shine*open*mix(copper,vec3(.892),.36);
    vec3 gold=shine*(.093*rim+.275*smoothstep(.19,.84,reflected.y))*copper;
    vec3 returnLight = ridge*(.16+.183*sky)*vec3(.73,.815,1.)*c;
    vec3 base=(ambient+gold+accent)*colour+returnLight;
    vec3 spill=(1.-ridge)*b*(1.-.584*uMoonDay);
    return (base+spill)*vCove.y;
  }
`;

function corniceMaterial(lit: IUniform<number>, portal=false, low=false) {
  const mat = new MeshBasicMaterial({name:portal ? "summit.clasps":"summit.cornice",vertexColors:true});
  patchMaterial(mat,{lit:false,exposure:1,highlight:lit});
  const compile = mat.onBeforeCompile;
  const key = mat.customProgramCacheKey;
  mat.customProgramCacheKey = ()=>key.call(mat)+(portal ? "|moon-crescent":"|moon-cornice");
  mat.onBeforeCompile = function(shader,renderer) {
    compile.call(this,shader,renderer);
    shader.uniforms.uMoonDay = SECT_PULL.uSectPullAmount;
    if (portal) {
      const stone = low ? null:finishScan("stone");
      shader.uniforms.tJade = stone?.tFinishScan ?? {value:null};
      shader.uniforms.uJade = stone?.uFinishScan ?? {value:0};
    }
    shader.vertexShader = `
      attribute vec4 inlay;
      varying vec2 vCove;
      varying vec3 vCoveNormal;
    ` + shader.vertexShader.replace("#include <project_vertex>",`
      #include <project_vertex>
      vec3 localN = normal;
      #ifdef USE_INSTANCING
        localN = mat3(instanceMatrix)*localN;
      #endif
      vCoveNormal = mat3(modelMatrix)*localN;
      vCove = inlay.zw;
    `);
    shader.fragmentShader = shader.fragmentShader
      .replace("void main() {",common+lightPair+(portal ? crescentMetal:hardware)+"\nvoid main() {")
      .replace("#include <color_fragment>",`
        #include <color_fragment>
        diffuseColor.rgb = brackets(vColor.rgb,vSectWorld);`);
  };
  return mat;
}

const finishes = {
  jade: [archStone,"portalStone"],
  bezel: [archStone,"portalBand"],
  litRim: [archStone,"rimLight"],
  tablet: [archStone,"moonTablet"],
  marble: [marble,"marbleLight"],
  landing: [marble,"terracePaper"],
  ring: [marble,"moonSilver"],
  timber: [lacquer,"celestialWood"],
  enamel: [roof,"silverTile"],
  silk: [pendant,"foldSilk"],
  paper: [pendant,"insideLamp"],
  metal: [lightPair+silver,"cupMetal"],
};
type Coat = keyof typeof finishes;

// This wrapper is installed once per material after preparing the glTF.
// Leave the source's live atlas, weathering, fog and hotspot logic intact.
function finishSummit(mat: MeshBasicMaterial, coat: Coat, low: boolean) {
  const [functions,apply] = finishes[coat];
  const compile = mat.onBeforeCompile;
  const key = mat.customProgramCacheKey;
  mat.customProgramCacheKey = ()=>key.call(mat)+"|moon-"+coat;
  mat.onBeforeCompile = function(shader,renderer) {
    compile.call(this,shader,renderer);
    shader.uniforms.uMoonDay = SECT_PULL.uSectPullAmount;
    if (coat==="marble") {
      const pools = low ? null:finishScan("moonlight");
      shader.uniforms.tPools = pools?.tFinishScan ?? {value:null};
      shader.uniforms.uPools = pools?.uFinishScan ?? {value:0};
      // Keep the earlier lamp edit for the rafters and outlying parts.
      // Its diffuse spill is included explicitly on these four tiers.
      shader.fragmentShader = shader.fragmentShader.replace(
        "sectLanternBounce( outgoingLight, vSectWorld )",
        "mix(outgoingLight,sectLanternBounce(outgoingLight,vSectWorld),smoothstep(324.47,324.92,vSectWorld.y))",
      );
    }
    if (coat==="jade") {
      const stone = low ? null:finishScan("stone");
      shader.uniforms.tJade = stone?.tFinishScan ?? {value:null};
      shader.uniforms.uJade = stone?.uFinishScan ?? {value:0};
    }
    if (coat==="timber" || coat==="jade") {
      const ink = finishScan("summit");
      shader.uniforms.tInk = ink.tFinishScan;
      shader.uniforms.uInk = ink.uFinishScan;
    }
    shader.vertexShader = "varying vec3 vSummit;\n"+shader.vertexShader.replace("#include <project_vertex>",`
      #include <project_vertex>
      vSummit = (modelMatrix*vec4(transformed,1.)).xyz;
    `);
    shader.fragmentShader = shader.fragmentShader
      .replace("void main() {",common+functions+"\nvoid main() {")
      .replace("#include <opaque_fragment>",`
        {
          vec3 p = vSummit-vec3(.0,320.,-1500.);
          vec3 dx = dFdx(vSummit), dy = dFdy(vSummit);
          vec3 n = normalize(cross(dx,dy)+vec3(.0,1.e-10,.0));
          vec3 v = normalize(cameraPosition-vSummit);
          vec3 moon = normalize(vec3(1839.3,1708.2,-5940.5)-vSummit);
          float px = max(.0001,.5*(length(dx)+length(dy)));
          vec3 sheen = ${apply}(outgoingLight,p,n,v,moon,px);
          outgoingLight = mix(max(vec3(.0),sheen),outgoingLight,uMoonDay);
        }
        #include <opaque_fragment>`);
  };
  mat.needsUpdate = true;
}

export function* pavilionLamps(root: Object3D,targets: Map<string,Mesh[]>,low: boolean,focus?: IUniform<number>,arcFocus?: IUniform<number>) {
  const temple = targets.get("summit");
  if (!temple) return;
  const table = new Map<MeshBasicMaterial,Coat>();
  function select(mesh: Mesh, tag: Coat) {
    const mat = mesh.material as MeshBasicMaterial;
    if (mat.isMeshBasicMaterial) table.set(mat,tag);
  }
  for (const mesh of temple) {
    const name = (mesh.material as MeshBasicMaterial).name;
    if (name==="baked.summit_A0") select(mesh,"timber");
    if (name==="baked.summit_A0.detail.tiles.surface.glaze") select(mesh,"enamel");
    if (name==="baked.summit_A0.surface.metal" || name==="baked.summit_A0.surface.glaze") select(mesh,"metal");
    if (name==="baked.summit_A0.glow.lantern") select(mesh,"paper");
  }
  const arch = targets.get("summit-arch") ?? [];
  for (const mesh of arch) {
    const name = (mesh.material as MeshBasicMaterial).name;
    if (name==="baked.summit_A0") select(mesh,"jade");
    if (name==="baked.summit_A0.surface.metal") select(mesh,"bezel");
    if (name==="baked.summit_A0.glow.rune_silver") select(mesh,"litRim");
  }
  // The flying birds use the same atlas. They never enter the lamp
  // field below 325 m and need neither version of the marble shader.
  const cranes = targets.get("summit-cranes") ?? [];
  root.traverse(node=>{
    const mesh = node as Mesh;
    if (!mesh.isMesh || cranes.includes(mesh)) return;
    const mat = mesh.material as MeshBasicMaterial;
    if (mat.name==="baked.craft.summit") select(mesh,"silk");
    if (mat.name==="baked.summit_A0.detail.paving") select(mesh,"marble");
    if (mat.name==="baked.summit_A0.glow.paper_screen_lit") select(mesh,"landing");
    if (mat.name==="baked.summit_A0.glow.rune_silver" && !arch.includes(mesh)) select(mesh,"ring");
    if (mat.name==="baked.summit_A0.surface.metal" && !temple.includes(mesh) && !arch.includes(mesh)) select(mesh,"tablet");
    if (mat.name==="baked.summit_A0" && !temple.includes(mesh) && !arch.includes(mesh)) select(mesh,"marble");
    if (mat.name==="baked.summit_A0.glow.lantern") select(mesh,"paper");
  });
  if (!table.size) return;
  const trim = yield* moonHardware(low);
  const clasp = arch.length ? yield* moonCollars(low):null;
  const sill = yield* moonSkirt(low);
  yield;
  return ()=>{
    for (const [mat,tag] of table) finishSummit(mat,tag,low);
    root.add(socketHardware(trim,corniceMaterial(focus ?? {value:0})));
    function place(g: BufferGeometry, name: string, lit: IUniform<number>) {
      const mesh = new Mesh(g,corniceMaterial(lit,true,low));
      mesh.name = name;
      mesh.position.set(0,320,-1500);
      mesh.rotation.y = Math.atan2(185,165);
      mesh.updateMatrix();
      mesh.matrixAutoUpdate = false;
      root.add(mesh);
    }
    if (clasp) place(clasp,"summit.clasps",arcFocus ?? {value:0});
    place(sill,"summit.course",{value:0});
  };
}
