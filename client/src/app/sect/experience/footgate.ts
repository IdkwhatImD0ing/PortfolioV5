import { Mesh, MeshBasicMaterial, type Object3D, Vector3, Vector4 } from "three";
import { cragShadows, CRAG_PARS } from "./crags";
import { finishScan } from "./finish-maps";
import { footgateGeometry } from "./footgate-geometry";
import { gardenLight } from "./footgate-ornament";
import { FOOTGATES, hasFootgate, retireFootgate, type FootArea } from "./footgate-sites";
import { ENV_GLSL, prepareBakedMaterial, SECT_ENV, SECT_LIVE, SECT_PULL } from "./materials";

export { retireFootgate } from "./footgate-sites";

const finish = /* glsl */ `
  varying vec3 vFootLocal;
  varying vec3 vFootNormal;
  varying vec4 vFootTrim;
  uniform vec4 uFootSite;
  uniform float uFootDay;
  uniform vec3 uFootLamp;
  #ifdef FOOT_DETAIL
    uniform sampler2D tFinishScan;
    uniform float uFinishScan;
  #endif

  // Distance along the shadow ray to the axis of each post, then test
  // the shaft or the wider stone foot at that height. A broad key and
  // low sun separate where they graze the ends of the landing.
  float footShaft(vec3 q, vec3 l, float angle) {
    float t = -dot(q.xz,l.xz)/dot(l.xz,l.xz);
    float h = q.y+t*l.y;
    float d = length(q.xz+t*l.xz);
    float blur = .023+angle*max(.0,t);
    float r = .32+.36*(1.-smoothstep(.64,1.12,h));
    float cover = (1.-smoothstep(r-blur,r+blur,d)) * smoothstep(.16,.5,t);
    return cover*(1.-smoothstep(7.3,7.68,h));
  }
  vec3 footLocal(vec3 v) {
    vec2 a = uFootSite.xy;
    return vec3(a.x*v.x-a.y*v.z,v.y,a.y*v.x+a.x*v.z);
  }
  float footShade(vec3 p, vec3 direction, float angle) {
    vec3 l = footLocal(direction);
    float shadow = .0;
    if (uFootSite.w>1.5) {
      // The lower pair of roofs interrupts the light at a different
      // height. They stop short of the taller, central columns.
      float t = max(.0,7.91-p.y)/max(.08,l.y);
      vec2 a = abs(p.xz+t*l.xz)-vec2(3.96,1.382);
      float f = .038+t*angle;
      float block = (1.-smoothstep(-f,f,max(a.x,a.y)))*smoothstep(.025,.25,t);
      t = max(.0,6.106-p.y)/max(.08,l.y);
      a = abs(abs(p.xz+t*l.xz)-vec2(4.41,0.))-vec2(2.13,1.382);
      f = .043+t*angle;
      block = max(block,(1.-smoothstep(-f,f,max(a.x,a.y)))*smoothstep(.025,.25,t));
      block = max(block,footShaft(p-vec3(2.567,0.,0.),l,angle));
      block = max(block,footShaft(p+vec3(2.567,0.,0.),l,angle));
      float wing = max(footShaft(p-vec3(5.134,0.,0.),l,angle),footShaft(p+vec3(5.134,0.,0.),l,angle));
      shadow = max(block,wing*(1.-smoothstep(5.43,5.72,p.y)));
    } else {
      float t = max(.0,7.715-p.y)/max(.08,l.y);
      vec2 eave = abs(p.xz+t*l.xz)-vec2(5.48,1.58);
      float blur = .048+angle*t;
      float e = (1.-smoothstep(-blur,blur,max(eave.x,eave.y)))*smoothstep(.02,.25,t);
      float pillar = max(footShaft(p-vec3(4.17,0.,0.),l,angle),footShaft(p+vec3(4.17,0.,0.),l,angle));
      shadow = max(e,pillar);
    }
    return shadow;
  }

  float footType(float id) { return 1.-step(.25,abs(vFootTrim.z-id)); }
  // Smith visibility and Trowbridge-Reitz distribution for the western
  // light. A width floor keeps a small cap or rounding from flashing at
  // the flight camera's grazing angles.
  float footGlint(vec3 n, vec3 v, vec3 l, float rough) {
    float nl = max(.0,dot(n,l)), nv = max(.013,dot(n,v));
    float nh = clamp(dot(n,normalize(v+l+vec3(.0,.00001,.0))),.0,1.);
    float a = max(.137,rough*rough);
    float a2 = a*a;
    float d = nh*nh*(a2-1.)+1.;
    float q = nl*sqrt(nv*nv*(1.-a2)+a2) + nv*sqrt(nl*nl*(1.-a2)+a2);
    return .5*nl*a2/(d*d*q);
  }
  vec3 footLight(vec3 base, vec3 n) {
    vec3 p = vFootLocal;
    vec3 v = normalize(cameraPosition-vSectWorld);
    vec3 l = uSectEnvSunDir;
    vec3 key = vec3(-.8474,.45399,.27534);
    float bronze = footType(1.);
    float tile = footType(6.);
    float endcap = footType(7.);
    float ceramic = footType(2.)+tile+endcap;
    float lacquer = footType(4.);
    float flag = footType(8.);
    float stone = footType(3.)+flag;
    vec2 st = vFootTrim.xy;
    vec2 fw = fwidth(st);
    float grain = .0, polish = .0, stain = .0, runoff = .0, bloom = .0;
    float sunBlock = footShade(p,l,.014);
    float keyBlock = footShade(p,key,.057);
    #ifdef FOOT_DETAIL
      vec2 uv = vec2(p.y+.37*p.z, p.x-.54*p.z);
      uv = mix(uv,vec2(p.x+.56*p.z,p.y),lacquer);
      uv = mix(uv,p.xz,flag);
      vec3 veins = texture2D(tFinishScan,uv*vec2(.63,.179)).rgb-.5;
      vec3 scrape = texture2D(tFinishScan,mat2(.91,.5,-.5,.91)*uv*1.47).rgb-.5;
      vec3 old = texture2D(tFinishScan,uv*vec2(.235,.119)).rgb-.5;
      grain = uFinishScan*mix(veins.g+.51*scrape.g,veins.r+.74*scrape.r,bronze+stone+ceramic);
      polish = uFinishScan*(veins.b+.48*scrape.r);
      stain = uFinishScan*smoothstep(.04,.24,-grain+.42*polish);
      bloom = uFinishScan*(.53*scrape.r+.67*old.r+.41*veins.r+.29*old.b);
      runoff = uFinishScan*smoothstep(.05,.19,.65*old.g+.88*veins.g)*smoothstep(.49,4.9,p.y);
      n = normalize(n+vec3(-n.z,0.,n.x)*lacquer*(.14*grain+.126*old.g)*uFinishScan);
      sunBlock = max(sunBlock,cragUmbra(vSectWorld,n));
    #endif

    // The cast tile body is modelled in section. Mortar laps interrupt
    // its specular band each course. Filter the thin shadow in the lap
    // to the mean coverage as the roof recedes.
    float seam = abs(fract(st.y+.5)-.5);
    float joint = 1.-smoothstep(.043-.46*fw.y,.046+.46*fw.y,seam);
    joint = tile*mix(joint,.089,smoothstep(.34,.94,fw.y));
    float lip = tile*(1.-smoothstep(.028,.175+fw.y*.28,fract(st.y+.186)))*(1.-smoothstep(.28,.77,fw.y));
    float rim = length(st-.5);
    float score = (1.-smoothstep(.042,.046+max(fw.x,fw.y),abs(rim-.347)))*endcap;
    float patina = bronze*stain;
    base = mix(base,vec3(.041,.089,.068),.66*patina);
    bronze *= 1.-.69*patina;
    base *= 1.-.62*joint+.31*lip+.41*score;
    float glazeLoss = smoothstep(.01,.21,bloom+.081*stain);
    base = mix(base,vec3(.092,.098,.046),ceramic*glazeLoss*.42);
    base *= 1.-.29*ceramic*stain;
    // Fading, copper run-off and scratches near the upper and lower
    // bronze seats interrupt the polished highlights on the timber.
    float seat = min(abs(p.y-1.32),abs(5.15-p.y));
    if (uFootSite.w>1.5) {
      // The four piers and the brass ferrules sit at two heights.
      float height = mix(1.01,.748,step(3.85,abs(p.x)));
      seat = min(abs(p.y-(.843+.22*height)),abs(p.y-(.843+4.27*height)));
    }
    float age = smoothstep(-.12,.22,bloom+.18*runoff);
    float fleck = smoothstep(.166,.245,bloom+.096*exp(-5.*seat));
    base *= 1.-lacquer*(.15*age+.27*runoff+.52*fleck);
    base += lacquer*age*vec3(.014,.009,.005);

    // Contact shadows spread over the landing around the square seats
    // and the two drums. Warm stone returns light up the lacquered posts.
    vec2 wall = vec2(abs(abs(p.x)-4.17),abs(p.z));
    if (uFootSite.w>1.5) {
      wall.x = min(abs(abs(p.x)-2.567),abs(abs(p.x)-5.134));
      wall *= vec2(1.22,1.26);
    }
    float distanceToSeat = length(max(wall-vec2(.592,.634),vec2(0.)));
    float distanceToDrum = length(max(wall-vec2(.251,1.35),vec2(0.)));
    float contact = exp(-6.44*min(distanceToSeat,distanceToDrum));
    float buried = 1.-smoothstep(.075,.45,p.y);
    float ao = vFootTrim.w * (1.-.58*contact*buried);
    ao *= 1.-lacquer*(.49*exp(-5.*seat)+.26*smoothstep(4.3,5.78,p.y));
    // Mortar underneath the slab rounds darkens the bevels too. More
    // water remains along those joints and the low edges off the path.
    vec2 edge = min(st,1.-st)*vec2(1.15,.78);
    float damp = clamp(.84*exp(-21.*max(.0,min(edge.x,edge.y)))+
      .32*smoothstep(1.77,5.28,abs(p.x))+.57*contact-1.36*bloom,.0,1.);
    ao *= 1.-flag*(.48*(1.-smoothstep(.6,.97,n.y))+.24*damp);
    base = mix(base,base*vec3(.55,.79,.62),.51*flag*damp);
    float sheltered = smoothstep(4.3,7.48,p.y)*(1.-smoothstep(7.64,7.9,p.y));
    if (uFootSite.w>1.5) {
      float seatY = mix(8.,6.18,step(2.821,abs(p.x)));
      sheltered = smoothstep(seatY-3.4,seatY-.39,p.y)*(1.-smoothstep(seatY-.08,seatY+.116,p.y));
    }
    sheltered *= (1.-smoothstep(1.2,1.71,abs(p.z)));
    vec3 sky = vec3(.281,.327,.412)*(.764+.37*n.y)*(1.-.39*sheltered);
    sky *= 1.-.38*lacquer-.125*flag;
    sky += vec3(.146,.079,.036)*(.5-.37*n.y)*(1.-smoothstep(.3,5.6,p.y));
    sky += vec3(.075,.032,.014)*sheltered;
    float sun = max(.0,dot(n,l))*(1.-.96*sunBlock);
    float fill = max(.0,dot(n,key))*(1.-.93*keyBlock);
    vec3 direct = vec3(1.,.64,.351)*(.93*sun) + vec3(.312,.222,.168)*fill;
    direct *= 1.+.41*lacquer+.67*ceramic;
    vec3 moon = normalize(vec3(1839.3,1708.2,-5940.5)-vSectWorld);
    float day = uFootDay;
    sky *= mix(vec3(.284,.337,.421),vec3(1.),day);
    direct = mix(vec3(.157,.192,.272)*max(.0,dot(n,moon))*(1.-.61*sheltered),
                 direct*uFootSite.z,day);
    vec3 c = base*(sky+direct)*(1.-.58*bronze)*ao*exp2(1.4*grain);

    vec3 r = reflect(-v,n);
    r = normalize(r + vec3(polish,-grain,.0)*(.049+.08*stone));
    float rough = clamp(.734-.21*bronze-.294*ceramic-.375*lacquer+.37*polish+.16*stain+.137*age*lacquer,.322,.93);
    float fresnel = pow(1.-clamp(dot(n,v),.0,1.),5.);
    vec3 f0 = mix(vec3(.024+.033*ceramic+.018*lacquer),.79*base+.22*sqrt(base),bronze);
    vec3 env = mix(sectEnvSky(r,rough),sky,.22+.48*rough);
    env *= .16+.84*smoothstep(-.42,.177,r.y);
    float glint = footGlint(n,v,l,rough)*(1.-.97*sunBlock);
    glint += .29*footGlint(n,v,key,rough)*(1.-keyBlock);
    vec3 gloss = f0 * vec3(1.,.613,.286)*glint;
    gloss *= .38+.53*lacquer+.91*ceramic-.29*bronze;
    c += ao * (gloss/(1.+2.9*gloss.r))*(1.-.77*joint-.63*lacquer*fleck)*day*uFootSite.z;
    c += mix(f0,vec3(.67),fresnel)*env*ao*(1.-.7*joint);
    if (uFootSite.w>.5) {
      // Warm paper light in the moonlit garden. The upper shade and
      // the apron see one another. Fade out the silk ribs as they fall
      // below one pixel, including at the seam of the cylinder.
      vec3 d = p-vec3(sign(p.x)*uFootLamp.x,uFootLamp.yz);
      vec3 lampN = footLocal(n);
      float facing = max(.0,dot(lampN,normalize(-d)));
      float energy = (.82+.18*facing)/(.48+dot(d,d));
      c += vec3(.89,.296,.076)*energy*ao*(.061+base*(.43+.62*facing));
      // The 2.6 m stone lanterns on the lawn (abode.DEPART_LANTERN_AT)
      // face the approach, 5.5 m from the centreline. The two hanging
      // lamps open down onto the same stone, partly shielded by brass.
      vec3 lawn = vec3(3.4*sign(p.x),1.82,5.5)-p;
      float path = max(.0,dot(lampN,normalize(lawn)))/(1.+dot(lawn,lawn));
      float pool = smoothstep(.38,.92,-normalize(d).y)*energy*facing;
      vec3 cool = vec3(.135,.157,.188)*(.6+.4*lampN.y);
      vec3 warm = vec3(1.,.493,.172)*(3.74*path+4.39*pool);
      if (uFootSite.w<1.5) c += base*ao*stone*(cool+warm)*(1.-smoothstep(.84,1.7,p.y));
      else {
        // A broader, cooler sky over the archive approach with warm
        // returns from the terrace below. Copper darkens in recesses,
        // leaving the raised parts of the chasing bright in reflection.
        float chase = .5+.5*clamp((grain-.38*polish)*6.,-1.,1.);
        float dull = (.37-.21*chase)*bronze;
        c *= 1.-dull-.14*sheltered-.06*ceramic;
        vec3 bounce = vec3(.116,.098,.084)*(.58+.42*lampN.y);
        c += base*ao*bounce*(1.-.72*bronze-.48*lacquer)*(1.-.65*sheltered);
        vec3 terrace = stone*(cool+vec3(1.,.443,.128)*2.77*pool);
        c += base*ao*(1.-day)*(terrace+.61*cool*ceramic);
      }
      float phase = atan(d.z,d.x+.00001)*2.546479;
      float width = max(.003,fwidth(phase));
      float rib = abs(fract(phase+.5)-.5);
      float visible = 1.-smoothstep(.054-.49*width,.054+.49*width,rib);
      float cage = 1.-.48*mix(visible,.108,smoothstep(.28,.97,width));
      float flame = exp(-22.*d.y*d.y)*max(.0,dot(v,n));
      vec3 glow = mix(vec3(.82,.131,.021),vec3(1.29,.813,.28),flame)*cage;
      c = mix(c,glow,footType(10.));
    }
    return sectGrade(max(vec3(0.),c));
  }
`;

export function footMaterial(low: boolean, area: FootArea,
                             arrival?: { yaw:number; lamp:readonly [number,number,number] }) {
  const angle = arrival?.yaw ?? FOOTGATES[area].pose[3];
  const mode = arrival ? 2:area==="abode" ? 1:0;
  const light = new Vector4(Math.cos(angle),Math.sin(angle),area === "mission" ? .39 : 1,mode);
  const mat = new MeshBasicMaterial({ name: area+".footgate", vertexColors: true });
  prepareBakedMaterial(mat);
  const patch = mat.onBeforeCompile, key = mat.customProgramCacheKey();
  mat.customProgramCacheKey = () => key + (low ? "|footgateLow" : "|footgate");
  mat.onBeforeCompile = (shader,renderer) => {
    patch.call(mat,shader,renderer);
    Object.assign(shader.uniforms,SECT_ENV);
    shader.uniforms.uFootSite = { value: light };
    shader.uniforms.uFootLamp = { value:new Vector3(...(arrival?.lamp ?? gardenLight)) };
    shader.uniforms.uFootDay = SECT_PULL.uSectPullAmount;
    if (!low) Object.assign(shader.uniforms,finishScan("joinery"),cragShadows(SECT_LIVE));
    shader.vertexShader = "attribute vec4 inlay; varying vec4 vFootTrim; varying vec3 vFootNormal; varying vec3 vFootLocal;\n" +
      shader.vertexShader.replace("#include <project_vertex>",
        "#include <project_vertex>\nvFootTrim=inlay; vFootLocal=position; vFootNormal=mat3(modelMatrix)*normal;");
    const pars = ENV_GLSL + (low ? "" : "#define FOOT_DETAIL\n#define CRAG_SHADOW\n" + CRAG_PARS);
    shader.fragmentShader = shader.fragmentShader
      .replace("void main() {",pars+finish+"\nvoid main() {")
      .replace("#include <opaque_fragment>",
        "outgoingLight=footLight(vColor.rgb,normalize(vFootNormal));\n#include <opaque_fragment>");
  };
  return mat;
}

export function addFootgate(root: Object3D, low: boolean, area = "gate") {
  if (!hasFootgate(area) || !retireFootgate(root,area)) return;
  const [x,y,z,angle] = FOOTGATES[area].pose;
  const mesh = new Mesh(footgateGeometry(low,area),footMaterial(low,area));
  mesh.name = area+".footgate";
  mesh.position.set(x,y,z);
  mesh.rotation.y = angle;
  mesh.updateMatrix();
  mesh.matrixAutoUpdate = false;
  root.add(mesh);
}
