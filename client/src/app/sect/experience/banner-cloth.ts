/**
 * Recover the coordinates of the unbent fan cloth for the embroidery. The
 * baked atlas has about 12 texels across the sun on a landing banner. At the
 * closest pass those texels can be larger than the rays. Store the warp,
 * weft, section pitch and dye index alongside the existing flutter weights.
 */
import { BufferAttribute } from "three";
import { ARENA_HANGS, BANNER_HANGS, inHang, type BannerHang } from "@/lib/sect/idle";

// props._banner_cloth_mesh: swing from U.rng(seed % 4, "banner", "fan").
// Colours in materials.BANNER_COLOURS order, including arena.py's seeded
// forty-colour draw (the same sequence supplies ARENA_HEIGHTS).
const swing = [0.700304, 0.837868, 0.82611, 0.845373];
const dyes = new Map<BannerHang, { drift: number; dye: number; slot: number }>();
function register(hangs: readonly BannerHang[], colours: number[]) {
  hangs.forEach((h, i) => {
    const seed = hangs === BANNER_HANGS.gate && i >= 8 ? i % 2 : i % 4;
    dyes.set(h, { drift: 0.05 * h.length * swing[seed], dye: colours[i], slot: i });
  });
}
register(BANNER_HANGS.gate, [0, 0, 3, 3, 0, 0, 3, 3, 3, 3, 0, 0]);
register(BANNER_HANGS.mission, [0, 3]);
register(BANNER_HANGS.forge, [0, 7]);
register(ARENA_HANGS, [
  7, 5, 1, 4, 1, 3, 0, 5, 0, 4, 0, 3, 7, 1, 3, 1, 5, 1, 0, 6,
  4, 2, 3, 5, 7, 1, 4, 0, 1, 6, 5, 6, 2, 6, 1, 5, 1, 5, 4, 7,
]);

export function bannerCoordinates(world: Float32Array, hangs: readonly BannerHang[], arenaSway?: Float32Array) {
  const uv = new Int16Array(world.length / 3 * 4);
  for (let i = 0, j = 0; i < world.length; i += 3, j += 4) {
    const x = world[i], y = world[i + 1], z = world[i + 2];
    for (const h of hangs) {
      if (!inHang(h, x, y, z)) continue; // Pole, foot and brace retain the bake.
      const finish = dyes.get(h);
      if (!finish) continue;
      const { drift, dye } = finish;
      const u = (x - h.hook[0]) * h.out[0] + (z - h.hook[2]) * h.out[1];
      // Invert the vertical lift y/L = v - .01 v² before undoing the
      // horizontal swing. Displacement normal to the cloth drops out.
      const down = (h.hook[1] - y) / h.length;
      const v = 2 * down / (1 + Math.sqrt(1 - 0.04 * down));
      const pitch = ((h.length / h.width - 0.42) / 1.26 - 0.07) / 3;
      uv[j] = Math.round(((u - drift * v * v) / h.width) * 16384);
      uv[j + 1] = Math.round((v * h.length / h.width - 0.455) * 4096);
      uv[j + 2] = Math.round(pitch * 16384);
      uv[j + 3] = dye + 1;
      // A whole panel needs the same clock phase and support, including
      // its fixed apex. Reuse the fourth sway component on these fans.
      if (arenaSway) arenaSway[j + 3] = finish.slot;
      break;
    }
  }
  return new BufferAttribute(uv, 4);
}

export const EMBROIDERY_VERTEX = /* glsl */ `
  vSectBrocade = sectBrocade * vec4( 0.00006103515625, 0.000244140625, 0.00006103515625, 1.0 );
`;

// The crescent arcs, twelve rays and outer ring in props.sm_moon_shape
// and props.sm_sun_shape. Keep the hue of the spun gold on dark cloth,
// ink and vermilion on imperial gold and moon white. Applied before
// scene lighting, so shadowing and the hover glint still follow the cloth.
export const EMBROIDERY_FRAGMENT = /* glsl */ `
{
  vec2 p = vSectBrocade.xy;
  float s = max( 0.1, vSectBrocade.z );
  float id = floor( vSectBrocade.w + 0.5 );
  vec3 silk = id < 1.5 ? vec3( 0.32, 0.016, 0.011 ) :
              id < 2.5 ? vec3( 0.52, 0.228, 0.031 ) :
              id < 3.5 ? vec3( 0.026, 0.174, 0.104 ) :
              id < 4.5 ? vec3( 0.016, 0.101, 0.098 ) :
              id < 5.5 ? vec3( 0.016, 0.039, 0.115 ) :
              id < 6.5 ? vec3( 0.652, 0.598, 0.472 ) :
              id < 7.5 ? vec3( 0.129, 0.024, 0.058 ) : vec3( 0.016, 0.014, 0.017 );
  bool pale = id == 2.0 || id == 6.0;
  float aa = max( 0.0006, 0.53 * max( fwidth( p.x ), fwidth( p.y ) ) );
  float axial = abs( p.y - s * clamp( floor( p.y / s + 0.5 ), 0.0, 3.0 ) );
  float side = abs( p.x ) - 0.424;
  float band = max( side, 0.035 - axial );
  band = min( band, min( 0.498 - abs( p.x ), 3.0 * s + 0.036 - p.y ) );
  if ( p.y < -0.034 ) band = abs( p.x ) - ( 0.325 + 0.76 * p.y );
  float piping = smoothstep( -aa, aa, band );
  float braid = smoothstep( -aa, aa, 0.006 - abs( band - 0.016 ) );
  float stitch = smoothstep( -aa, aa, 0.005 - abs( band + 0.019 ) );

  float r = max( 0.01, min( 0.3172, 0.366 * ( s - 0.07 ) ) );
  vec2 q = vec2( p.x, 0.5 * s - p.y ) / r;
  float lr = length( q ), feather = aa / r;
  float ring = 1.0 - smoothstep( -feather, feather, abs( lr - 1.04 ) - 0.039 );
  float moon = max( length( q + vec2( 0.0, 0.10 ) ) - 0.86,
                    0.74 - length( q - vec2( 0.0, 0.24 ) ) );
  moon = 1.0 - smoothstep( -feather, feather, moon );
  vec2 d = q - vec2( 0.0, 0.14 );
  float tooth = abs( fract( atan( d.y, d.x + 0.00001 ) * 1.909859 + 0.5 ) - 0.5 );
  float rays = max( 0.0, 1.0 - 4.0 * tooth ) * ( 1.0 - smoothstep( 0.07, 0.20, feather ) );
  float sun = 1.0 - smoothstep( -feather, feather, length( d ) - 0.34 - 0.22 * rays );

  float fold = sin( p.x * 14.0 + 0.94 * sin( 5.3 * p.y + id ) ) +
               0.45 * sin( p.x * 26.1 + 2.4 * p.y + id );
  vec3 gold = vec3( 0.584, 0.328, 0.099 ) * ( 0.82 + 0.27 * fold );
  vec3 edge = pale ? vec3( 0.029, 0.021, 0.019 ) : gold;
  vec3 thread = mix( silk, edge, clamp( 0.79 * piping + 0.53 * stitch - 0.35 * braid, 0.0, 1.0 ) );
  thread = mix( thread, edge, ring );
  thread = mix( thread, pale ? edge : vec3( 0.786, 0.68, 0.49 ), moon );
  thread = mix( thread, pale ? vec3( 0.364, 0.018, 0.011 ) : gold * 1.55, sun );
  // Sidelight in the folds. Fade fine threads over their pixel footprint.
  float weave = 0.041 * sin( 238.0 * p.x + 103.0 * p.y ) * ( 1.0 - smoothstep( 0.003, 0.009, aa ) );
  float light = 0.81 + 0.125 * fold + weave + 0.28 * min( diffuseColor.r + diffuseColor.g, 0.89 );
  float weight = step( 0.5, id ) * ( 1.0 - smoothstep( 0.047, 0.13, aa ) );
  diffuseColor.rgb = mix( diffuseColor.rgb, thread * light, weight );
}
`;

// Fold light for the actual hanging cloth. The crest remains analytic
// even on the low tier. The chart encodes three thread masks without
// touching the original atlas, colour-management settings or pick IDs.
export const SILK_PARS = /* glsl */ `
uniform sampler2D tBrocade;
uniform float uBrocade;
varying float vSectWeft;
`;

export const SILK_FOLD = /* glsl */ `
  vSectWeft = uSectSwayOn*(.38*sectSw+.28*sin(uSectTime*1.73+sectSway.w));
  if(vSectBrocade.w>.5) {
    vec2 p=vSectBrocade.xy;
    float roll=sin(12.8*p.x+1.24*sin(3.42*p.y+vSectWeft)+vSectWeft);
    transformed+=sectSway.xyz*(.059*roll*uSectSwayOn);
  }
`;

const SILK_CHART = /* glsl */ `
{
  vec2 p=vSectBrocade.xy;
  float id=floor(vSectBrocade.a+.5);
  float s=max(.1,vSectBrocade.z);
  vec2 chart=vec2(p.x+.5, p.y/(3.*s));
  vec3 mark=texture2D(tBrocade,chart).rgb*uBrocade;
  float aa=max(.0006,.53*max(fwidth(p.x),fwidth(p.y)));
  #ifdef ARENA_FAN
    aa*=1.23;
  #endif
  float body=1.-smoothstep(.48,.504,abs(p.x));
  body*=smoothstep(-.012,.012,p.y)*(1.-smoothstep(3.*s-.012,3.*s+.012,p.y));
  mark*=body;
  bool pale=id==2. || id==6.;
  vec3 dye=id<1.5?vec3(.286,.019,.01):
           id<2.5?vec3(.529,.249,.042):
           id<3.5?vec3(.023,.143,.096):
           id<4.5?vec3(.016,.084,.091):
           id<5.5?vec3(.016,.041,.122):
           id<6.5?vec3(.52,.469,.372):
           id<7.5?vec3(.114,.017,.043):vec3(.019,.015,.022);
  vec3 metal=pale?vec3(.117,.036,.018):vec3(.614,.357,.104);
  vec3 floss=pale?vec3(.241,.094,.039):vec3(.692,.592,.413);
  float line=abs(p.y-s*clamp(floor(p.y/s+.5),.0,3.));
  float distanceToEdge=min(.5-abs(p.x),line+.027);
  float ribbon=1.-smoothstep(.061-aa,.061+aa,distanceToEdge);
  // Narrow hems on the two streamers, triangle at the head and
  // three separate tails. None of the rigid rod or brace is dyed.
  if(p.y<-.034) {
    distanceToEdge=.05+1.119*(p.y+.455)-abs(p.x);
    ribbon=1.-smoothstep(.063-aa,.063+aa,distanceToEdge);
  } else if(abs(p.x)>.524) {
    distanceToEdge=.045-abs(abs(p.x)-.585);
    ribbon=1.;
  } else if(p.y>3.*s+.035) {
    float tail=round(p.x/.342);
    float w=clamp((p.y-3.*s-.035)/(.26*(3.*s+.07)*(1.-.14*abs(tail))),.0,1.);
    distanceToEdge=.157*(1.-.92*pow(w,1.3))-abs(p.x-.342*tail);
    ribbon=.8*(1.-smoothstep(.036-aa,.036+aa,distanceToEdge))+.47*smoothstep(.79,.89,w);
  }
  float border=1.-smoothstep(.007-aa,.007+aa,abs(distanceToEdge-.017));
  float seam=1.-smoothstep(.004-aa,.004+aa,abs(distanceToEdge-.079));

  float r=max(.015,min(.3172,.366*(s-.07)));
  vec2 emblem=vec2(p.x,.5*s-p.y)/r;
  float feather=aa/r;
  float ring=1.-smoothstep(-feather,feather,abs(length(emblem)-1.04)-.038);
  float m=max(length(emblem+vec2(.0,.10))-.86,.74-length(emblem-vec2(.0,.24)));
  float moon=1.-smoothstep(-feather,feather,m);
  vec2 sun=emblem-vec2(.0,.14);
  float cog=abs(fract(atan(sun.y,sun.x+.00001)*1.909859+.5)-.5);
  float rays=max(.0,1.-4.*cog)*(1.-smoothstep(.07,.2,feather));
  float star=1.-smoothstep(-feather,feather,length(sun)-.34-.22*rays);
`;

export const SILK_FINISH = SILK_CHART + /* glsl */ `
  vec3 dx=dFdx(vSectWorld),dy=dFdy(vSectWorld);
  vec3 n=cross(dx,dy);
  n*=inversesqrt(max(dot(n,n),1.e-18));
  vec3 warp=dx*dFdy(p.y)-dy*dFdx(p.y);
  warp*=inversesqrt(max(dot(warp,warp),1.e-20));
  float bend=12.8*p.x+1.24*sin(3.42*p.y+vSectWeft)+vSectWeft;
  float fine=28.*p.x+2.1*p.y+.73*sin(6.1*p.y+id+vSectWeft);
  float fold=.786*sin(bend)+.275*sin(fine);
  float attenuation=1.-smoothstep(.013,.059,aa);
  vec3 bumped=n-warp*attenuation*(.44*cos(bend)+.227*cos(fine));
  n=bumped*inversesqrt(max(dot(bumped,bumped),1.e-18));
  vec3 eye=normalize(cameraPosition-vSectWorld);
  vec3 light=vec3(-.943968,.121869,.306714);
  float facing=clamp(dot(n,eye),0.,1.);
  float front=max(.0,dot(n,light));
  float back=max(.0,-dot(n,light));
  float forward=clamp(dot(-eye,light),.0,1.);
  float silhouette=pow(1.-facing,3.);
  float gleam=pow(clamp(1.-abs(dot(warp,eye+light))*.67,.0,1.),9.);
  float threadFade=1.-smoothstep(.002,.0061,aa);
  float thread=sin(427.*p.y+9.*fold)*sin(363.*p.x+1.68*fold)*threadFade;
  float pearl=mark.g*(.73-.16*step(5.5,id));
  float gold=clamp(.27*ribbon+.53*border+.34*seam+mark.r*.83,.0,1.);
  vec3 silk=dye*(1.+.19*mark.b+.071*thread);
  silk=mix(silk,metal,max(gold,ring));
  silk=mix(silk,floss,max(pearl,moon));
  silk=mix(silk,pale?vec3(.379,.021,.012):metal*1.39,star);
  float yarn=clamp(gold+ring+star+moon+pearl,.0,1.);
  vec3 shine=vec3(.69,.782,1.)*(.023+.012*gleam)*silhouette;
  vec3 incandescent=vec3(1.,.69,.399)*silkLight;
  // Uneven folds catch edges of the sun. The back face transmits more
  // through the dyed ground than through the thick raised stitches.
  vec3 energy=vec3(.624,.743,.961)+incandescent*(1.18*front+
              (.407+.91*forward*forward)*back*(1.-.78*yarn));
  vec3 cloth=silk*energy*(.79+.216*fold*attenuation+.049*thread);
  cloth+=shine+(.031+.101*gleam)*silhouette*silk;
  cloth+=yarn*(pale?.28:1.)*(.051+.208*gleam+.167*front)*vec3(.88,.638,.232);
  float focus=step(.5,id)*(1.-smoothstep(.069,.149,aa));
  outgoingLight=mix(outgoingLight,max(vec3(.0),cloth),focus);
}
`;

export const FAN_PARS = /* glsl */ `
varying vec4 vSectBrocade, vFanNormal;
uniform sampler2D tBrocade;
uniform float uBrocade;
`;

// The stiffener and the cross-bands carry two layers. The translucent
// ground lets more of the western sun through than the raised embroidery.
// Warp, couched gold and the pale satin of a crane have different lobes.
export const FAN_FINISH = SILK_CHART + /* glsl */ `
  vec3 eye = normalize(cameraPosition-vSectWorld);
  vec3 n = vFanNormal.xyz*inversesqrt(max(dot(vFanNormal.xyz,vFanNormal.xyz),1.e-9));
  vec3 weft = vec3(n.z,0.,-n.x);
  weft *= inversesqrt(max(dot(weft,weft),1.e-9));
  vec3 warp = cross(weft,n);
  float seed = 1.18*id+71.7*(s-1.);
  float resolve = 1.-smoothstep(.018,.057,aa);
  float neck = smoothstep(-.028,.0,p.y);
  float throat = p.x/(.075+max(.0,p.y+.455));
  float ridge = mix(9.1*throat,31.6*p.x+2.31*p.y+.81*sin(3.16*p.y+seed),neck);
  float tip = smoothstep(3.*s,3.*s+.14,p.y);
  float fold = sin(ridge+seed);
  float hem = 1.-smoothstep(.009-aa,.009+aa,abs(distanceToEdge-.067));
  float cord = 1.-smoothstep(.008-aa,.008+aa,abs(distanceToEdge-.044));
  float narrow = 1.-smoothstep(.004-aa,.004+aa,abs(distanceToEdge-.008));
  float sleeve = 1.-smoothstep(.019-aa,.019+aa,abs(p.y+.035));
  float gather = exp(-6.7*abs(p.y+.035));
  float seamSlope = (cord-.72*hem)*sign(p.x);
  float fluting = cos(13.2*p.x+1.37*sin(2.79*p.y+seed)+seed);
  float pleat = .102*cos(ridge+seed)*(.79+1.18*gather)+.095*fluting;
  vec3 micro = n-weft*(pleat+.147*seamSlope)*resolve;
  n = micro*inversesqrt(max(1.e-7,dot(micro,micro)));
  float face = dot(n,eye)<.0?-1.:1.;
  n *= face;
  float facing = clamp(dot(n,eye),0.,1.);
  // Signed cross-panel curvature is in radians per width of cloth.
  // Occlude a tight inward fold. Its other side sees the open sky.
  float bend = face*vFanNormal.w;
  float trough = smoothstep(.1,2.46,bend);
  float lip = smoothstep(.07,2.72,-bend);

  // Keep a simple floral medallion on each field while the optional chart
  // loads. The crest and the stitched borders never depend on that image.
  vec2 petal = vec2(p.x,(p.y/s-1.5)*s);
  petal.y -= s*step(2.*s,p.y);
  float polar = atan(petal.y,petal.x+.00001);
  float flower = .191+.056*cos(8.*polar);
  float petalLine = 1.-smoothstep(.015-aa,.015+aa,abs(length(petal)-flower));
  float heart = 1.-smoothstep(.067-aa,.067+aa,length(petal));
  mark.r += (1.-uBrocade)*body*clamp(petalLine+.86*heart,0.,1.);

  float pearl = clamp(mark.g*(pale?.87:1.06),.0,1.);
  float braid = clamp(.289*ribbon+.64*border+.45*seam+.24*cord+.72*narrow+.90*mark.r,0.,1.);
  float gold = max(braid,ring);
  float yarn = clamp(gold+star+moon+pearl,.0,1.);
  float weave = (1.-smoothstep(.001,.0059,aa))*sin(394.*p.y+1.3*fold)*sin(412.*p.x);
  vec3 ground = dye*(1.+.23*mark.b+.067*weave);
  vec3 thread = mix(ground,metal,gold);
  thread = mix(thread,floss,max(pearl,moon));
  thread = mix(thread,pale?vec3(.494,.019,.008):metal*1.44,star);

  vec3 lightDir = vec3(-.94397,.12187,.30671);
  vec3 keyDir = vec3(-.8474,.45399,.27534);
  vec2 incident = vec2(dot(n,lightDir),dot(n,keyDir));
  vec2 through = max(vec2(0.),-incident)*fanLight;
  vec2 front = max(vec2(0.),incident)*fanLight;
  float opposed = max(0.,-dot(eye,lightDir));
  float gauze = (1.-.88*yarn)*(1.-.69*sleeve)*(1.-.48*ribbon);
  vec2 direct = front+through*((.39+.52*opposed)*gauze);
  vec3 sky = mix(vec3(.401,.451,.578),vec3(.874,.956,1.16),smoothstep(-.41,.56,n.y));
  vec3 light = sky+vec3(1.27,.816,.401)*direct.x+vec3(.78,.584,.418)*direct.y;

  // A broad reflection crosses the folds along the weft. Embroidery
  // picks up a narrower, warm highlight along its laid threads.
  vec3 halfRay = eye+keyDir;
  halfRay *= inversesqrt(max(dot(halfRay,halfRay),1.e-9));
  float axis = dot(weft,halfRay), loom = dot(warp,halfRay);
  float silkRay = exp2(-18.*axis*axis-4.*loom*loom);
  float flossRay = exp2(-4.2*axis*axis-13.*loom*loom);
  float horizon = reflect(-eye,n).y;
  float diffuseSky = smoothstep(-.42,.44,horizon);
  float lightEdge = exp2(-23.*(horizon-.074)*(horizon-.074));
  float rim = pow(1.-facing,2.7);
  float bias = dot(weft,eye)-.115;
  float satin = exp2(-42.*bias*bias)*(.44+.56*lip);
  float satinRim = exp2(-54.*(bias+.63)*(bias+.63));
  float contact = 1.-.66*exp(-34.*abs(p.y+.036))-.27*exp(-12.*abs(p.y+.432));
  contact *= 1.-resolve*(.41*hem+.15*tip*exp(-11.*max(.0,p.y-3.*s)));
  contact *= .975+(.093*fold+.047*fluting)*resolve-.13*gather*abs(fold);
  contact *= .912+.174*lip-.339*trough;
  vec3 cloth = thread*light;
  cloth += (.43*ground+vec3(.026,.032,.047))*(satin+.57*satinRim)*(1.-.69*yarn);
  cloth += vec3(.56,.706,1.)*(.009*diffuseSky+.031*lightEdge+.059*rim)*(1.-.67*yarn);
  cloth += (.067*silkRay*fanLight.y+.016*lightEdge)*(.61*ground+vec3(.41,.52,.71));
  float sparkle = exp2(-76.*(bias+.18)*(bias+.18));
  float glint = .034+.199*front.x+.126*front.y+.19*flossRay+.103*lightEdge+.278*satin+.142*sparkle;
  cloth += (pale?.17:1.)*yarn*glint*vec3(.979,.719,.34);
  cloth += (pale?.18:1.)*max(pearl,moon)*vec3(.107,.124,.14)*(.4+silkRay+.31*satin);
  cloth *= max(.18,contact);
  float focus = step(.5,id)*(1.-smoothstep(.069,.149,aa));
  outgoingLight = mix(outgoingLight,max(vec3(0.),cloth),focus);
}
`;
