import { INLAY } from "./gate-blade-inlay";

// gate.weapon_pose plants both swords 12 degrees in towards the flight.
// q = (across, up from the paving, depth towards the viewer).
export const bladeSpace = /* glsl */ `
mat3 swordBasis(float side) {
  return mat3(.9781476,.0,side*.2079117, .0,1.,.0, -side*.2079117,.0,.9781476);
}
vec3 bladeSpace(vec3 p,mat3 frame) {
  return (p-vec3(16.*sign(p.x),40.,22.))*frame;
}
float bladeLine(float d,float r,float w) {
  float a = 1.-smoothstep(r-.5*w,r+.5*w,abs(d));
  return min(1.,2.*r/max(w,.001))*a;
}
// The iron eye is a separate stroke on top of the luminous skull.
// Its axis follows D_DRAGON_EYE in gate._dragon_head_pts.
vec2 ironPupil(vec2 q) {
  vec2 p=q-vec2(.28776,3.7967);
  return mat2(.949,.314,-.314,.949)*p/vec2(.056,.043);
}
`;

export const chaseVarying = "varying vec4 vBladeChase;\n";

export const bladeMetal = chaseVarying + bladeSpace + INLAY + /* glsl */ `
// Wider across the draw-file scratches than along them. The apparent
// diameter of the light grows on a wire smaller than the pixel.
float bladeSun(vec3 n,vec3 v,vec3 l,vec3 t,vec2 width) {
  float nl=clamp(dot(n,l),.0,1.);
  float nv=clamp(dot(n,v),.045,1.);
  vec3 h=v+l;
  h*=inversesqrt(max(dot(h,h),1.e-12));
  float nh=clamp(dot(n,h),.0,1.);
  float ht=dot(h,t);
  float hb=dot(h,cross(n,t));
  vec2 xy=vec2(ht,hb)/width;
  float d=dot(xy,xy)+nh*nh;
  float a2=width.x*width.y;
  float g=nl*sqrt(nv*nv*(1.-a2)+a2)+nv*sqrt(nl*nl*(1.-a2)+a2);
  return .5*nl/max(3.141593*a2*d*d*g,1.e-8);
}

// Cross a face of polished steel with twisted laminates (huawengang).
// Each core is a stack of planes, sampled at the depth of the grind.
// Suppress the bands as their spacing falls below the pixel footprint.
float foldedSteel(float x,float y,float w,float band,float drift) {
  float at=x/band+.037*sin(y*2.9)+.13*drift;
  float core=floor(at);
  float d=2.*fract(at)-1.;
  float cut=.21+.11*sin(3.24*y+core)+.28*drift;
  float twist=y*(6.8+.33*core)+2.17*core+.41*sin(4.13*y);
  float a=cos(twist),b=sin(twist);
  float depth=d*a+cut*b;
  float rate=10.*w*length(vec2(2.*a/band,8.*(cut*a-d*b)));
  float cover=(1.-smoothstep(.63,.997,abs(d)))*(1.-smoothstep(1.24,3.47,rate));
  return sin(10.*depth+.52*sin(depth*16.4))*cover;
}

vec3 bladeAlloy(vec3 old,vec3 world) {
  float side=sign(world.x);
  mat3 frame=swordBasis(side);
  vec3 q=bladeSpace(world,frame);
  float u=q.x, x=abs(u), y=q.y, z=abs(q.z);
  vec3 e=normalize(cameraPosition-world);
  vec3 fn=cross(dFdx(q),dFdy(q));
  fn*=inversesqrt(max(dot(fn,fn),1.e-20));
  float w=max(.001,max(length(dFdx(q)),length(dFdy(q))));
  vec2 st=q.xy+q.z*vec2(.632,-.315);
  float mottle=(texture2D(tFinishScan,mat2(.319,.155,-.068,.227)*st).r-.5)*uFinishScan;
  float buff=(texture2D(tFinishScan,1.29*st).r-.5)*uFinishScan;
  float filed=(texture2D(tFinishScan,st*vec2(1.86,.128)).r-.5)*uFinishScan;
  float grit=(texture2D(tFinishScan,st*vec2(3.71,2.17)).r-.5)*uFinishScan;
  float age=.67*mottle+.54*buff+.47*grit;
  float patina=smoothstep(.051,.222,age);
  float tag=vBladeChase.w;
  bool wire=tag>.5;
  bool obsidian=tag>5.5;
  vec3 axis=wire ? vBladeChase.xyz/127. : fn;
  vec3 dn=fwidth(vBladeChase.xyz/127.);
  bool dao=side>.0;
  bool inGuard=tag<-.5;
  bool blade=!wire && !inGuard && y>2.72 && y<(dao ? 11.18 : 11.096);
  bool title=y<2.72;
  float grip=dao ? 11.78 : 12.05;
  float weather=exp2(.97*age+.31*mottle);
  vec3 l=uSectEnvSunDir;
  float stitch=1.-smoothstep(.006,.051,w);
  vec3 f0=vec3(.927,.565,.181);
  float rough=.269+.093*patina;
  float ao=1.;
  vec3 spill=vec3(.0);
  float line=.0;
  float scuff=grit*.68+buff*.42+filed*.69;
  bool silk=wire && tag>2.5 && tag<5.5;
  vec3 col=vec3(.0);
  // Braided turn over the original silk, and separate tapering fibres
  // around the hanging bundle. A narrow transverse glint catches light.
  if (silk) {
    vec3 cloth=tag<3.5 ? vec3(.041,.159,.143) : vec3(.371,.026,.012);
    if (tag>4.5 && !dao) cloth=vec3(.203,.018,.011);
    vec3 n=frame*normalize(axis);
    float face=clamp(dot(n,e),.0,1.);
    float sheen=pow(1.-face,3.);
    float light=max(.0,dot(n,l));
    float end=smoothstep(.01,.17,y-grip)*smoothstep(.0,.251,14.13-y);
    float yarn=sin(98.*y+47.*u+38.*q.z)*stitch;
    ao=(tag>4.5 ? .78 : .62+.38*end)*exp2(.23*yarn+.88*filed);
    col=(cloth*(vec3(.214,.226,.271)+uSectEnvSunColor*(.61*light))+
      (cloth+vec3(.121,.097,.055))*(.31*sheen+.054))*ao*weather;
  } else if (blade) {
    // The actual hones are 130 mm wide on the jian, and 150..270 mm
    // wide on the dao. Preserve the latter's curved fuller and chamfer.
    float t=clamp((y-2.35)/8.90,.0,1.);
    float k=clamp((11.4-y)/9.05,.0,1.);
    float edge=.52+.16*pow(t,.8)-x;
    float heel=dao ? z-.05 : edge-.13;
    float hone=(dao ? step(.0,u):1.)*(1.-smoothstep(-.005,.005,heel));
    float tip=dao ? (1.-smoothstep(.0,.047,z))*step(.0,u) : 1.-smoothstep(.0,.13,edge);
    float ridge=dao ? z*4.5 : 1.;
    float fillet=bladeLine(heel,dao?.0032:.011,max(.004,w*ridge))*(dao?step(.0,u):1.);
    float nearEdge=bladeLine(dao ? z:edge,dao?.006:.018,max(.003,w*(dao?.2:1.)));
    nearEdge*=dao ? step(.0,u):1.;
    float centre=u+.44+.18*k*k;
    float channel=dao ? 1.-smoothstep(.056,.087,abs(centre)) : .0;
    float polish=clamp(.73*hone+.22*tip+.43*fillet,.0,1.);
    f0=dao ? vec3(.144,.183,.223) : vec3(.494,.579,.663);
    f0=mix(f0,vec3(.749,.816,.91),polish);
    f0+=vec3(.116,.078,.037)*channel;
    float roll=dao ? (.14-.073*k+.18*(u-.19)) : sign(u)*(.299-.037*t+.188*(x-.32));
    float draw=sign(u)*tip*(dao?.27:.356);
    float high=smoothstep(.0,.071,abs(heel))-.5;
    float tilt=sin(y*1.21+side*.63)*.051-.017+.074*mottle-.052*high;
    vec3 slope=vec3(roll+draw+.166*scuff,tilt+.063*grit,sign(q.z));
    float forged=dao ? smoothstep(-.643-.18*k*k,-.571-.18*k*k,u) : 1.;
    // Keep the original 45 mm deep walls of the fuller's two shoulders.
    if (dao && abs(centre)>.046 && abs(centre)<.091) forged=.0;
    if (abs(fn.z)<.23 && z>.122) forged=.0;
    axis=mix(fn,slope,forged);
    float socket=exp(-5.*abs(y-2.832));
    float cap=exp(-3.*abs(y-(dao?10.40:11.10)));
    float layers=foldedSteel(dao ? centre-.062 : x-.081,y,w,dao ? .32+.14*k : .224,mottle);
    layers*=(1.-polish)*(1.-channel)*(dao ? .83*smoothstep(-.148,-.075,centre) : .53);
    float etch=(1.-.7*polish)*(.38*grit+.59*filed+.23*mottle)+.167*layers;
    // Low relief between the bright edge and the temper line. Directional
    // scratches disappear once several of them fall inside one pixel.
    float lap=sin(119.*u+1.36*y+.9*sin(y*3.)+4.*filed)*stitch;
    axis.x+=.016*lap+.024*layers;
    rough=mix(dao?.221:.176,.135,polish)+.13*patina+.089*abs(etch)+.027*layers;
    ao=exp2(-.53*socket-.41*cap+.079*lap+1.32*etch-.27*patina*(1.-polish));
    ao*=1.-.27*channel;
    line=.81*nearEdge+.49*fillet;
    if (dao && centre<-.143) {
      // The blunt back is ground lengthwise. Run the grain along the
      // spine and preserve the 45 mm chamfer on either side.
      float shoulder=.155-.05*k;
      float wall=1.-smoothstep(.001,.011,centre+.20);
      float arris=bladeLine(z-shoulder,.012,w);
      float groove=bladeLine(z-shoulder+.043,.008,w);
      vec3 crown=vec3(-1.,.03978*k+.092*age,.214*q.z/shoulder+.13*filed);
      axis=mix(axis,crown,wall);
      axis.z+=sign(q.z)*(.181*arris-.21*groove);
      f0=mix(vec3(.141,.183,.216),vec3(.451,.523,.612),.52*arris+.38*(1.-wall));
      ao*=exp2(.54*filed-.71*groove-.34*wall);
      rough=.246+.089*patina-.083*arris;
      line=.19*arris;
    }
    if (dao && q.z>.026 && y<8.83 && y>2.87) {
      vec3 cut=bladeCut(q.xy,w);
      float r=abs(cut.z);
      float key=bladeLine(r-.024,.006,max(.005,w));
      float lip=exp(-61.*r);
      float rim=bladeLine(r-.039,.007,max(.006,w));
      float resolved=1.-smoothstep(.026,.112,w);
      float lit=clamp(dot(cut.xy,(l*frame).xy),.0,1.);
      ao*=1.-.87*lip;
      axis.xy+=cut.xy*(.53*lip-.38*key+.115*rim)*resolved;
      f0=mix(f0,vec3(.697,.411,.157),key*(.59+.33*resolved));
      spill=vec3(.003,.016,.011)*exp(-28.*r)+vec3(.151,.084,.022)*key*(.25+lit);
      vec2 pupil=ironPupil(q.xy);
      if (dot(pupil,pupil)<1.74) {
        axis=vec3(pupil*.48,1.);
        f0=vec3(.069,.081,.077);
        rough=.148+.056*patina;
      }
    }
    if (!dao) {
      float top=1.-.4*smoothstep(10.5,11.25,y);
      float bed=.004+.081*smoothstep(3.5,4.4,y)*top;
      float key=bladeLine(x-bed-.021,.009,w)*smoothstep(3.44,3.9,y);
      axis.x+=sign(u)*.118*key;
      f0=mix(f0,vec3(.188,.112,.044),key);
      spill=vec3(.017,.13,.107)*exp(-24.*abs(x-bed))*smoothstep(3.47,4.1,y);
    }
  } else {
    // The recessed lettering and side couplets retain the original relief.
    // Give the cut edge a different finish from the broad gold face.
    if (title) {
      ao=.51+.49*max(abs(fn.x),abs(fn.z));
      rough=.381+.159*patina;
    } else if (wire) {
      if (obsidian) f0=vec3(.031,.037,.048);
      else if (tag>1.5) f0=vec3(.357,.141,.047);
      else f0=vec3(.981,.642,.219);
      rough=obsidian ? .157 : .218+.129*patina;
      ao=.67+.33*min(1.,abs(axis.z)+.31);
    } else {
      // A broad cushion under each raised gold border breaks up the flat
      // reflection. Only smooth the round surfaces, never the facet edges.
      if (inGuard && abs(fn.z)<.07) {
        // The continuous outer rail terminates in a hard chamfer.
        axis=mix(axis,vBladeChase.xyz/127.,.91);
        float channel=exp(-23.*abs(z-.122));
        float edge=bladeLine(z-.163,.016,w);
        f0=mix(vec3(.46,.19,.047),f0,smoothstep(.072,.169,z));
        axis.z+=sign(q.z)*(.46*edge-.22*channel);
        ao*=1.-.49*channel;
      }
      if (inGuard && abs(fn.z)>.83) {
        if (dao) {
          axis+=vec3(.47*u,.44*(y-10.82),.0);
          float d=length(vec2((x-.299)*.73,y-10.884));
          ao*=1.-.68*exp(-13.*abs(d-.076));
          ao*=1.-.36*exp(-8.*abs(y-11.20));
        } else {
          axis+=vec3(.216*u,.88*(y-11.49+.23*x*x),.0);
          float d=length(vec2(x,y-11.48));
          ao*=1.-.66*exp(-13.*abs(d-.225));
          ao*=1.-.47*exp(-14.*abs(y-11.721+.292*x*x));
        }
      }
      if (dao && y>11.307 && y<11.456) {
        f0=vec3(.113,.115,.098);
        ao*=.56+.44*max(.0,dot(frame*fn,l));
      }
      if (!dao && y>14.46 && x<.62) {
        vec3 dome=vec3(u,.87*(y-15.01),q.z*2.51);
        axis=mix(axis,dome,.977);
        vec2 halo=vec2(u,y-15.);
        float d=length(halo);
        float petals=(halo.x*halo.x-halo.y*halo.y)/max(.001,d*d);
        float rim=d-.297-.061*petals*petals;
        float edge=bladeLine(rim,.017,w);
        axis.xy+=halo*(1.83*edge-.77*bladeLine(rim-.037,.018,w));
        f0=mix(f0,vec3(.249,.096,.031),edge);
        ao*=1.-.56*exp(-18.*abs(rim));
        ao*=1.-.69*exp(-25.*abs(length(vec2(u,y-15.))-.189));
      }
      if (dao && y>14.314 && y<15.407) {
        vec2 spoke=vec2(u,(y-14.825)*.92);
        float radial=length(spoke)-.46;
        // Restore the ellipse normal around the low-poly circumference
        // while retaining the sharp ridge in the cross-section.
        vec2 outward=spoke*vec2(1.,.92);
        outward/=max(.001,length(outward));
        float wall=length(fn.xy)*sign(dot(fn.xy,outward));
        axis.xy=mix(axis.xy,outward*wall,.933);
        axis.z+=sign(q.z)*.26*smoothstep(.086,.142,z);
        ao*=.61+.39*smoothstep(-.09,.023,radial);
      }
      ao*=1.-.47*exp(-14.*abs(y-grip))-.42*exp(-15.*abs(y-14.02));
      rough=.30+.084*patina;
    }
    if (!obsidian) {
      axis+=vec3(.188*age,.132*buff+.145*grit,.106*mottle);
      float loss=clamp(patina*(.56+.71*(1.-ao))+.31*smoothstep(.154,.32,scuff),.0,.88);
      f0=mix(f0,vec3(.057,.157,.127),loss);
      ao*=weather;
    }
  }
  if (!silk) {
    if (dot(axis,axis)<1.e-8) axis=vec3(.0,.0,1.);
    vec3 n=frame*normalize(axis);
    float nv=clamp(dot(n,e),.0,1.);
    float variance=wire ? min(.104,.027*dot(dn,dn)) : .0;
    rough=clamp(sqrt(rough*rough+variance),.147,.54);
    vec3 b=abs(n.y)>.94 ? frame[0] : vec3(.0,1.,.0);
    vec3 tangent=normalize(b-n*dot(b,n));
    vec2 widths=rough*rough*(blade ? vec2(.81,1.92) : vec2(1.));
    float shine=bladeSun(n,e,l,tangent,widths);
    vec3 refl=reflect(-e,n);
    vec3 radiance=vec3(.0);
    if (uSteel<1.) radiance=sectEnvSky(refl,rough);
    if (uSteel>.0) {
      vec3 room=bladeMirror(world,refl,rough);
      radiance=mix(radiance,room*(1.14+.95*smoothstep(.16,.64,room.r)),uSteel);
    }
    float openFace=clamp(dot(n,l),.0,1.);
    float direct=shine/(1.+.46*shine);
    radiance+=uSectEnvSunColor*(direct+openFace*(blade?.044:wire?.273:.128));
    if (obsidian) radiance+=uSectEnvSunColor*min(10.,.74*shine);
    vec3 f=f0+max(vec3(.0),vec3(1.-rough)-f0)*pow(1.-nv,5.);
    col=radiance*f*ao*(1.-.49*rough)+spill;
    float edgeLight=min(1.31,.39+.48*openFace+.61*radiance.g);
    col+=vec3(.504,.553,.61)*line*ao*edgeLight;
    if (!wire) col+=max(vec3(.0),old)*(title?.42:blade?.061:.173);
  }
  return max(vec3(.0),col);
}
`;
