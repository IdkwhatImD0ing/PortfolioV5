import { type Color, type IUniform, MeshBasicMaterial, Vector4 } from "three";
import { CRAG_PARS, cragShadows } from "./crags";
import { finishScan } from "./finish-maps";
import { ENV_GLSL, getNoiseTexture, patchMaterial, SECT_ENV, SECT_LIVE, SECT_PULL } from "./materials";
import type { HotspotEntry } from "./prepare";
import { storeys } from "./scripture-plan";
import { SCROLL_SHADOW } from "./scripture-shadow";

const eaves = storeys.map(({z,eave,low,head})=>new Vector4(z,eave,low,head));

const varyings = /* glsl */ `
  varying vec3 vTimberNormal;
  varying vec3 vSector;
  varying vec4 vFinish;
  varying vec3 vIncident;
  varying vec3 vDirect;
  varying vec4 vRoom;
  varying vec2 vBayNormal;
`;
const transfer = /* glsl */ `
  uniform sampler2D tLibrary;
  uniform float uLibrary;
  attribute vec2 stamp;

  // Two RGB samples per unique vertex. Radiance follows the original
  // orientation of this octant. Solar and lunar visibility come from
  // the bit for the instance currently being drawn.
  void libraryTransfer() {
    int id = int(stamp.x)+gl_VertexID;
    int rows = textureSize(tLibrary,0).y/2;
    if (uLibrary<=0. || id>=512*rows) return;
    ivec2 q = ivec2(id%512,id/512);
    vec3 light = texelFetch(tLibrary,q,0).rgb;
    ivec3 mask = ivec3(255.*texelFetch(tLibrary,q+ivec2(0,rows),0).rgb + .5);
    vIncident = light*light*vec3(1.,.294118,1.587302);
    vDirect = vec3((mask >> int(stamp.y)) & ivec3(1));
  }
`;
const finish = /* glsl */ `
  uniform float uPavilionDay;
  uniform float uLibrary;
  uniform vec4 uEaves[7];
  uniform float uPulse0,uPulse1,uPulse2;
  uniform float uSchool0,uSchool1,uSchool2;
  #ifdef SCRIPTURE_ARCHIVE
    uniform sampler2D tFinishScan;
    uniform float uFinishScan;
  #else
    uniform sampler2D tLibraryGrain;
  #endif
  float label(float tag, float value) {
    return 1.-step(.25,abs(tag-value));
  }
  float lineWidth(float distance, float size, float fw) {
    float w = max(.0001,fw);
    return 1.-smoothstep(size-.5*w,size+.5*w,distance);
  }
  float edgeMotif(vec2 uv,vec2 fw) {
    vec2 p = vec2(fract(6.*uv.x)-.5,uv.y-.5);
    p *= 2.*step(.0,p.x)-1.;
    float x = min(abs(p.y-.284),max(abs(p.x-.17),abs(p.y)-.284));
    x = min(x,max(abs(p.y+.284),abs(p.x-.343)-.173));
    x = min(x,max(abs(p.x-.411),abs(p.y-.011)-.146));
    float w = max(fw.y,6.*fw.x);
    return mix(lineWidth(x,.031,w),.156,smoothstep(.244,.578,w));
  }
  float librarySpec(vec3 n, vec3 v, vec3 l, float a2) {
    float nl=max(.0,dot(n,l)), nv=max(.012,dot(n,v));
    float nh=clamp(dot(n,normalize(v+l+vec3(0.,.0001,0.))),0.,1.);
    float d=nh*nh*(a2-1.)+1.;
    float q=nl*sqrt(nv*nv*(1.-a2)+a2)+nv*sqrt(nl*nl*(1.-a2)+a2);
    return .5*nl*a2/(d*d*q);
  }

  // Optical depth of the little pool of air around each wick, clipped
  // to the first visible surface. Damps hot points at the rim of the
  // paper shade without painting light over the posts in front of it.
  float paperLight(vec3 toLamp, vec3 toEye) {
    float t = dot(toLamp,toEye);
    vec3 off = toLamp-toEye*max(t,.0);
    return smoothstep(-.19,.14,t)*exp2(-11.4*dot(off,off));
  }

  // A hanging scroll between the shelves, with layered ridges in a
  // wash of watered ink. The centre panel is only a few dozen pixels
  // wide, so integrate across each contour and the two rolled edges.
  vec3 hangingScroll(vec2 uv, vec2 fw, float grain, float floorId) {
    vec2 p = vec2(uv.x*1.62,uv.y);
    float w = clamp(max(1.62*fw.x,fw.y),.006,.28);
    float near = .174-.31*p.x+.057*sin(11.*p.x+3.2*floorId)+.13*grain;
    float far = .23-.45*abs(p.x-.19)+.135*sin(8.*p.x+floorId)+.174*grain;
    float ink = .31*smoothstep(-w,w,far-p.y) + .47*smoothstep(-w,w,near-p.y);
    ink += .4*lineWidth(abs(abs(p.x)-.216),.012,w);
    ink += .53*lineWidth(abs(abs(p.y-.021)-.414),.027,w);
    float seal = lineWidth(max(abs(p.x+.143),abs(p.y-.252)),.046,w);
    float bank = 1.-smoothstep(.218-w,.218+w,abs(p.x));
    vec3 wash = mix(vec3(.819,.684,.559),vec3(.777,.119,.039),seal);
    return mix(vec3(.319,.203,.091),wash*(1.-min(.897,ink)),bank);
  }

  vec3 scripture(vec3 base) {
    vec3 n = normalize(vTimberNormal);
    vec3 p = vSectWorld;
    vec3 q = vSector;
    vec3 eye = normalize(cameraPosition-p);
    vec3 sun = uSectEnvSunDir;
    vec3 key = vec3(-.8474,.45399,.27534);
    vec3 moon = normalize(vec3(1839.3,1708.2,-5940.5)-p);
    vec2 st = vFinish.xy;
    vec2 fw = fwidth(st);
    float tag = vFinish.z;
    float ao = vFinish.w;
    float gilding = label(tag,2.);
    float roof = label(tag,3.);
    float end = label(tag,4.);
    float paper = label(tag,5.);
    float fire = label(tag,6.);
    float plaster = label(tag,7.);
    float books = label(tag,9.);
    float window = label(tag,10.);
    float post = label(tag,11.);
    float lace = label(tag,12.);
    float blind = label(tag,13.);
    float glaze = roof+end+label(tag,14.);
    float organic = max(.0,1.-gilding-glaze-plaster-label(tag,8.)-fire);
    float photo = uLibrary;
    float grain = 0., speck = 0., mottling = 0., blockage = 0.;
    float day = uPavilionDay;
    vec3 dn = fwidth(n);
    float k = clamp(floor((q.y-.54)/5.5),0.,6.);
    float h = q.y - k*5.5-step(.5,k)*.6;
    vec4 hood = uEaves[int(k)];
    float span = hood.x;
    float depth = q.z-span;
    // Section through the curved roof edge (scripture-tiles, ring at
    // t=0). From a recess the top of the visible sky is low, even
    // though the west sun can shine directly on the balcony outside.
    float section = min(1.,2.41421356*abs(q.x)/max(q.z,1.));
    float u2 = section*section, u4 = u2*u2;
    float rise = hood.z-.262+.476*u4+.074*u2-h;
    float reach = max(.0,hood.y+.41*u4-q.z);
    float screen = (1.-glaze)*(1.-smoothstep(hood.z-.31,hood.z+.16,h));
    float aperture = clamp(rise*inversesqrt(.0016+rise*rise+reach*reach),0.,1.);
    float shelter = screen*(1.-aperture);
    float front = dot(vBayNormal,sun.xz);
    float outward = smoothstep(.41,.99,front);
    float wash = smoothstep(-.22,.36,rise*max(front,.024)-.69*reach);
    float lit = mix(1.,wash,screen);
    float inside = 1.-smoothstep(-.86,-.03,depth);
    float d0 = label(k,5.), d1 = label(k,3.), d2 = label(k,1.);
    float open = d0+d1+d2;
    float pulse = 1.-open + dot(vec3(d0,d1,d2),vec3(uPulse0,uPulse1,uPulse2));
    float hover = dot(vec3(d0,d1,d2),vec3(uSchool0,uSchool1,uSchool2));

    #ifdef SCRIPTURE_ARCHIVE
      blockage = cragUmbra(p,n);
      // Worn edges of timber, iron-red plaster and copper leaf age
      // differently. Use measured grain and a second, unaligned sample
      // for the mottling. Grain follows the length of a post or a beam.
      vec2 wood = vec2(q.y+.44*q.z,q.x-.22*q.z);
      wood = mix(wood,wood.yx,post);
      vec2 ceramic = vec2(q.x+.515*q.y,q.z-.724*q.y);
      vec2 grainCoord = mix(wood,ceramic,glaze+gilding) + 7.531*vBayNormal;
      vec3 stain = uFinishScan*(texture2D(tFinishScan,grainCoord*vec2(.593,.201)).rgb-.5);
      vec3 fine = uFinishScan*(texture2D(tFinishScan,mat2(1.711,.954,-.954,1.711)*grainCoord).rgb-.5);
      float marks = stain.g+.44*fine.g;
      speck = stain.r+.63*fine.r;
      mottling = stain.b+.41*fine.b;
      grain = mix(speck,marks,organic);
    #else
      // The low tier uses the small cloud noise texture already in
      // memory. Stretch it along the grain on columns and lintels.
      vec2 wood = vec2(q.y+.44*q.z,q.x-.22*q.z);
      vec2 coord = mix(mix(wood,wood.yx,post),q.xz-.37*q.y,glaze+gilding);
      speck = texture2D(tLibraryGrain,coord*vec2(1.48,.37)+vBayNormal).r-.5;
      grain = .71*speck;
      mottling = .47*speck;
    #endif
    // Overlapping ceramic laps. Leave the coverage average once their
    // widths shrink below a fragment. The end cap has a round relief.
    float lap = lineWidth(abs(fract(st.y)-.069),.033,fw.y);
    lap = mix(lap,.069,smoothstep(.28,.87,fw.y))*roof;
    vec2 uv = 2.*st-1.;
    float rho = length(uv);
    float ring = lineWidth(abs(rho-.728),.078,2.*max(fw.x,fw.y))*end;
    float border = lace*edgeMotif(st,fw);
    base = mix(base,vec3(.498,.244,.063),border);
    gilding += border*.76;
    float green = smoothstep(.144,.29,speck+.33*mottling+.061*(1.-ao));
    float worn = gilding*green;
    base = mix(base,vec3(.051,.127,.087),.74*worn);
    gilding *= 1.-.613*worn;
    base = mix(base,vec3(.135,.082,.041),.42*green*organic+.36*green*glaze);
    float bites = .12*smoothstep(.099,.257,-mottling+.438*grain);
    base *= exp2(1.64*grain-.28*lap+.2*ring-bites);
    base *= 1.+glaze*vec3(.31,.225,.18);
    // Sun bleaches exposed paint on the top rail and tile ends. The
    // deep red survives in the protected return under the roof.
    float wornRail = smoothstep(.81,1.07,depth)*(1.-smoothstep(1.06,1.36,h));
    float chalk = clamp(.39*grain+.62*mottling+.103*end+.132*wornRail,.0,.48);
    base += (1.-gilding)*chalk*vec3(.183,.135,.081);
    // Fired clay in the recess of each tile end, under a raised ring
    // of celadon. Filter the relief toward the mean at a distance.
    float relief = end*(1.-smoothstep(.19,.48,max(fw.x,fw.y)));
    float clay = end*.23+relief*(.24-.46*ring-.091*uv.y);
    base *= 1.-clay;
    base *= 1.-.25*plaster*smoothstep(.109,.338,speck);
    #ifdef SCRIPTURE_ARCHIVE
      float bump = .0054*lap+.0029*ring + .004*speck + .0036*organic*grain;
      vec3 dx = dFdx(p), dy = dFdy(p);
      vec3 e = cross(dy,n), f = cross(n,dx);
      float determinant = dot(dx,e);
      vec3 slope = e*dFdx(bump)+f*dFdy(bump);
      n = normalize(n-slope*sign(determinant)/max(abs(determinant),.000021));
    #endif

    // Both tiers have a bake addressed by that tier's unique vertices.
    // Until it arrives, approximate the field analytically.
    float fallback = (.86-.58*shelter-.19*inside)*(.76+.224*n.y);
    float sky = mix(fallback,.106+.962*vIncident.x,photo);
    float reflected = mix(.084-.033*inside,.041+1.53*vIncident.y,photo);
    float sunGate = (1.-.91*shelter)*(1.-.907*inside);
    vec3 visible = mix(vec3(sunGate,.86*sunGate,.49+.4*sunGate),vDirect,photo);
    visible.x *= 1.-.78*blockage;
    #ifdef SCRIPTURE_ARCHIVE
      visible.xy *= scrollShadow(p,clamp(.55*length(fwidth(p)),.026,.157));
    #endif
    float beam = visible.x*max(.0,dot(n,sun));
    float fill = visible.y*max(.0,dot(n,key));
    float silver = visible.z*max(.0,dot(n,moon));
    vec3 indirect = vec3(.257,.419,.681)*sky*(1.-.52*shelter)
                  + vec3(.847,.536,.342)*reflected;
    // The scene's moon grade has already reduced the overall exposure.
    // Retain the blue skylight under the red rafters and on the glaze.
    indirect *= mix(vec3(.437,.619,.913),vec3(1.),day);
    // The broad, higher key catches the courses above the balcony.
    // A narrow band of warm direct light can still pass underneath.
    vec3 solar = vec3(1.,.579,.319)*beam*(.43+.24*outward)
               + vec3(.981,.831,.668)*fill*lit*(.72+.34*outward);
    solar *= 1.+.23*roof+.07*wornRail;
    vec3 direct = mix(vec3(.411,.633,.942)*silver,solar,day)*(1.-.157*post);
    float room = exp(-.88*dot(vec2(.75*q.x,h-1.381),vec2(.75*q.x,h-1.381)));
    float balcony = 1.-smoothstep(.16,1.48,abs(depth));
    float warm = mix(inside*.351+.221*room*balcony,1.313*vIncident.b,photo);
    warm += inside*.142+.078*room*balcony;
    warm *= (1.-.052*day)*(.29+.954*open)*(.23+.77*pulse);
    warm += (1.-day)*(.061+.079*balcony*(.41+room))*(.57+.46*open);
    vec3 lamplight = mix(vec3(1.,.571,.222),vec3(1.,.468,.161),day)*warm;
    vec3 c = base*(direct+indirect+lamplight)*ao*(1.-.57*gilding);

    // Rough wax and glaze reflect the same sky as the flight. The
    // curves on the finial average their microfacets over each pixel.
    float nv = clamp(dot(n,eye),.0,1.);
    vec3 ray = reflect(-eye,n);
    float rough = clamp(.698-.291*gilding-.371*glaze-.232*post+.076*plaster
                        +.19*green+.27*mottling+.186*chalk,.215,.87);
    float a2 = clamp(rough*rough*rough*rough+.089*dot(dn,dn),.009,.98);
    vec3 f0 = mix(vec3(.022+.024*glaze),base*.695+.216*sqrt(base),gilding);
    vec3 film = mix(f0,vec3(.61),pow(1.-nv,5.));
    vec3 env = mix(sectEnvSky(ray,rough),indirect,.235+.36*rough);
    env *= (.112+.89*sky)*(.29+.71*smoothstep(-.61,.126,ray.y));
    env *= (1.+1.31*glaze+.61*post)*(1.-.68*shelter);
    env += .34*lamplight;
    vec3 peak = vec3(1.,.709,.366)*f0*(librarySpec(n,eye,sun,a2)*visible.x
      + .51*librarySpec(n,eye,key,a2)*visible.y*lit)*day;
    peak += vec3(.116,.209,.435)*f0*librarySpec(n,eye,moon,a2)*visible.z*(1.-day);
    c += (film*env+peak/(1.+2.783*peak.r))*ao*(1.-.472*plaster-.463*green)*(1.-.51*end);

    // The paper lamps are also actual emitters in the CPU transport
    // pass. A shared colour multiplier preserves the travelling light
    // from the three original, independently clickable reading rooms.
    float soft = exp(-.98*dot(uv*vec2(.884,1.),uv*vec2(.884,1.)));
    float flame = pow(max(.0,nv),1.7);
    if (fire>.5) {
      vec3 wick = mix(vec3(.423,.093,.019),vec3(1.814,.718,.147),flame);
      float ribs = abs(cos(4.*atan(uv.y,uv.x)));
      float fade = smoothstep(.047,.148,max(fw.x,fw.y));
      float edge = mix(lineWidth(ribs,.17,.16+fade),.097,fade);
      c = wick*(.893+.237*grain)*pulse*(1.-.31*edge);
    }
    vec3 amber = vec3(1.,.471,.151);
    if (paper>.5 || blind>.5) {
      // A finer silhouette occupies the paper behind the outer bars.
      // Filter out the diagonal strips as the lattice recedes.
      float w = 3.*fw.x+5.*fw.y;
      vec2 p = fract(st.x*3.+vec2(-1.,1.)*5.*st.y)-.5;
      float slat = lineWidth(min(abs(p.x),abs(p.y)),.049,w);
      slat = mix(slat,.177,smoothstep(.297,.718,w));
      // A single reading lamp lights both leaves from behind. The
      // distance to the page sets the footprint on stretched silk.
      // The jambs and the real timber bars stay in front of the pool.
      float seat = sin(vRoom.w+2.702*k+.82);
      float wick = .59+.23*cos(vRoom.w-.791*k);
      vec2 delta = vec2(q.x-.51*seat,h-.51*hood.w-.238*seat);
      float spread = wick*wick/(wick*wick+dot(delta,delta));
      float source = spread*sqrt(spread)*(.86+.25*seat);
      float tint = (.125+1.39*source)*(1.-.32*day);
      #ifndef SCRIPTURE_ARCHIVE
        // Four divisions instead of six. Account for the missing
        // horizontal fretwork at the top and bottom of the leaf.
        float fret = smoothstep(.53,.87,abs(uv.y));
        c *= .77-.32*fret;
        tint *= .93-.27*fret;
      #endif
      c += paper*vec3(1.,.533,.196)*tint*exp2(.83*grain);
      c += blind*amber*(.073+.183*soft)*pulse*(1.-.359*day);
      c *= 1.-.671*slat;
    }
    if (window>.5) {
      vec3 sheet = amber*(.191+.811*soft)*exp2(.394*grain)*pulse*(1.-.317*day);
      c = (c+sheet)*hangingScroll(uv,2.*fw,grain,k);
    }
    c += books*amber*(.088+.19*warm);
    if (open>.5) {
      vec3 sight = normalize(vRoom.xyz-q);
      float head = hood.w;
      vec3 outer = vec3((1.-2.*d1)*(1.697-.087*k)-q.x,head-.712-h,.527-depth);
      vec3 inner = vec3(-.239+.523*d1-q.x,.84*(head-.15)-.561-h,-1.056-depth);
      float haze = paperLight(outer,sight)+.812*inside*paperLight(inner,sight);
      c += haze*amber*pulse*(.231-.109*day);
    }
    c += hover*vec3(1.,.651,.236)*(.103+.189*(1.-nv))*
      max(inside,max(fire,blind));
    return max(c,vec3(.0));
  }
`;

function pulse(c: Color) {
  const r = Math.max(c.r,.001);
  return { get value() { return c.r/r; } };
}

export function scriptureMaterial(
  low: boolean, lamps: Color[], targets: ReadonlyMap<string,Pick<HotspotEntry,"uniform">>,
  scrolls: IUniform<Float32Array>,
) {
  const focus = (id: string): IUniform<number> => targets.get(id)?.uniform ?? {value:0};
  const mat = new MeshBasicMaterial({ name:"library.timber",vertexColors:true });
  patchMaterial(mat,{ lit:false,exposure:1,highlight:focus("library") });
  const compile = mat.onBeforeCompile, cache = mat.customProgramCacheKey();
  const waves = lamps.map(pulse);
  mat.customProgramCacheKey = () => cache+(low ? "|libraryLow":"|library");
  mat.onBeforeCompile = (shader,renderer)=>{
    compile.call(mat,shader,renderer);
    Object.assign(shader.uniforms,SECT_ENV,{
      uPavilionDay:SECT_PULL.uSectPullAmount,uEaves:{ value:eaves },
      uPulse0:waves[0],uPulse1:waves[1],uPulse2:waves[2],
      uSchool0:focus("school:0"),uSchool1:focus("school:1"),uSchool2:focus("school:2"),
    });
    const light = finishScan(low ? "scriptureLow" : "scripture");
    shader.uniforms.tLibrary = light.tFinishScan;
    shader.uniforms.uLibrary = light.uFinishScan;
    if (!low) {
      Object.assign(shader.uniforms,finishScan("joinery"),cragShadows(SECT_LIVE),{
        uScrollPlane:scrolls,
      });
    } else shader.uniforms.tLibraryGrain = { value:getNoiseTexture() };
    shader.vertexShader = "attribute vec4 inlay;\n"+varyings+transfer+shader.vertexShader
      .replace("#include <project_vertex>",`
        #include <project_vertex>
        vSector = position;
        vFinish = inlay;
        vDirect = vec3(1.);
        vIncident = vec3(.687,.074,.018);
        libraryTransfer();
        vec3 tn = normal;
        vRoom = vec4(cameraPosition,0.);
        vBayNormal = vec2(0.,1.);
        #ifdef USE_INSTANCING
          tn = mat3(instanceMatrix)*tn;
          mat4 localRoom = modelMatrix*instanceMatrix;
          vBayNormal = localRoom[2].xz;
          vRoom = vec4((cameraPosition-localRoom[3].xyz)*mat3(localRoom),float(gl_InstanceID)*2.581);
        #endif
        vTimberNormal = mat3(modelMatrix)*tn;
      `);
    const pars = low ? "":"#define SCRIPTURE_ARCHIVE\n#define CRAG_SHADOW\n"+CRAG_PARS+SCROLL_SHADOW;
    shader.fragmentShader = shader.fragmentShader
      .replace("void main() {",varyings+pars+ENV_GLSL+finish+"\nvoid main() {")
      .replace("#include <color_fragment>","#include <color_fragment>\ndiffuseColor.rgb=scripture(vColor.rgb);");
  };
  return mat;
}
