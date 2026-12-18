/**
 * Inlay and worn stone in the forge. The original trigram bars are real
 * geometry. Their bronze seating and the weather round the feet follow
 * the same surveyed centre as the bowl in forge-bronze.ts.
 */
export const BAND_VERTEX = /* glsl */ `
  vWireNormal = vec3(0.,1.,0.);
  if (vSectWorld.y > 99.) {
    vec3 origin = vec3(107.6764,104.5,-329.76886);
    vec3 axis = vec3(-.16922,.978136,.12089);
    vec3 rel = vSectWorld - origin;
    vec3 arc = normalize(rel - axis*dot(axis,rel))*13.;
    vec3 wire = rel-arc;
    vWireNormal = wire/max(.00001,length(wire));
    // The old broad six-sided tube crosses right through the front
    // projects. Reduce only its section at close range, not the orbit.
    float width = mix(.41,.68,smoothstep(61.,145.,length(vSectWorld-cameraPosition)));
    vSectWorld = origin+arc+width*wire;
    gl_Position = projectionMatrix*viewMatrix*vec4(vSectWorld,1.);
  }
`;

export const BAND_PARS = /* glsl */ `
varying vec3 vWireNormal;
uniform vec4 uForgeCasters[12];
vec3 inlay(vec3 c, vec3 p) {
  vec3 v = normalize(cameraPosition-p);
  vec3 delta = p-vec3(107.6764,104.5,-329.76886);
  vec3 d = cross(dFdx(p),dFdy(p));
  vec3 n = d/max(1.e-10,length(d));
  vec3 stone = (texture2D(tFinishScan,p.xz*.71).rgb-.5)*uFinishScan;
  vec3 result = vec3(0.);
  if(p.y>99.) {
    // Stop a short distance before each floating relic. Take the centres
    // from the live interaction boxes, so a held object keeps its mounts.
    float gap=8.;
    for(int i=0; i<12; i++) {
      vec4 node = uForgeCasters[i];
      gap = min(gap,distance(p,node.xyz)-max(.87,1.08*node.w));
    }
    float end = 1.-smoothstep(.25,.36,gap)+.83*(1.-smoothstep(.035,.083,abs(gap-.46)));
    vec3 wire = vWireNormal/max(.01,length(vWireNormal));
    float edge = pow(1.-abs(clamp(dot(v,wire),-1.,1.)),1.4);
    float bright = max(.0,dot(wire,vec3(-.8474,.454,.2753)));
    vec3 jade = vec3(.046,.432,.363)*(.68+.51*bright);
    jade += vec3(.19,.616,.48)*(.14+.66*edge);
    vec3 ferrule = vec3(.582,.263,.044)*(1.+.85*bright+.7*edge);
    vec3 filament = mix(jade,ferrule,end);
    result = gap < .06 ? vec3(-1.) : filament*(1.+.96*stone.b);
  } else {
    // Daylight still reaches the upper face of these translucent stones.
    float shoulder = 1.-smoothstep(.38,.55,abs(length(delta.xz)-13.));
    float fleck = smoothstep(.024,.16,stone.g-.68*stone.b);
    float weight = clamp(max(c.g,c.b),.0,2.);
    float bevel = smoothstep(.006,.04,p.y-95.)*(.24+.76*max(.0,n.y));
    vec3 flux = vec3(.041,.267,.223)*(.76+.58*shoulder+.28*weight);
    vec3 fill = mix(vec3(.017,.066,.06),flux,bevel);
    fill *= (1.-.49*fleck)*exp2(clamp(1.42*stone.r,-.87,.65));
    float sheen = pow(1.-clamp(dot(v,n),.0,1.),3.);
    result = fill+vec3(.104,.142,.128)*(bevel*.45+sheen);
  }
  return result;
}
`;

export const FOUNDRY_PAVING = /* glsl */ `
vec3 castCourt(vec3 c, vec3 p) {
  vec2 q=p.xz-vec2(107.6764,-329.76886);
  float r=length(q);
  float theta=atan(q.y,q.x+.00001);
  vec2 edge;
  vec2 id=sectSlab(vSectUv1,edge);
  vec3 key=sectHash3(id+53.);
  vec3 wide=texture2D(tSectGroundNoise,mat2(.0063,-.004,.004,.0063)*q).bga-.5;
  vec3 stain=texture2D(tSectDetail,q*vec2(.037,.059)).rgb-.5;
  vec3 pock=texture2D(tSectDetail,q*vec2(1.121,.818)).rgb-.5;
  vec3 fleck=texture2D(tSectDetail,q*vec2(.397,.236)+.133).rgb-.5;
  float fw=max(.007,length(fwidth(p.xz)));
  // The smiths work either side of the dais. Mirror the right bay
  // into the left, then undo the rotation of the bench from forge.py.
  vec2 forge=mat2(.5812382,.8137335,.8137335,-.5812382)*(p.xz-vec2(115.,-335.));
  vec2 work=mat2(.961476,-.274889,.274889,.961476)*(vec2(abs(forge.x),forge.y)-vec2(13.6,2.6));
  vec2 nose=work-vec2(-2.4,-1.4);
  vec2 vat=work-vec2(1.6,-2.1);
  float dist=length(max(abs(vat)-vec2(1.92,.69),0.));
  float joint=min(edge.x,edge.y);
  float hollow=(1.-smoothstep(.016,.045+fw*.48,joint))*.08/(.08+fw);
  float rim=exp(-joint*4.3);
  float weather=wide.r+.66*fleck.g+.43*pock.b+.78*stain.r;
  float grime=.37*stain.g+.47*wide.b+.73*fleck.b+.71*pock.r;
  float seat=exp(-max(0.,length(nose)-.52)*3.8);
  float slagPile=exp(-.91*length(nose));
  float castoff=1.-smoothstep(2.8,7.6,r+weather*2.);
  float path=exp(-.72*abs(length(forge+vec2(0.,9.))-17.9+.41*grime));
  float line=exp(-.47*abs(forge.x+.07*(forge.y+8.)+.41*weather));
  float tread=max(path,line);
  float track=exp(-.51*abs(work.y+2.7+.16*work.x));
  float spray=exp(-dist*(1.07+.72*grime));
  float drip=exp(-.74*abs(vat.x+1.83+.45*vat.y))*exp(-.39*abs(vat.y));
  float soak=max(.08*track,spray+.57*drip);
  float wet=smoothstep(.26,.74,soak+grime*.92+.26*weather+.21*rim);
  float splash=clamp(wet*.91+exp(-dist*5.),.0,1.)*clamp(soak+.059,.0,1.);
  float corner=1.-smoothstep(.025,.099+fw*.25,length(edge)+.05*pock.b);
  float chip=corner*smoothstep(.46,.72,key.r+.51*grime);
  float chipLight=corner*smoothstep(.27,.71,key.b-.64*weather);
  float aisle=exp(-.47*abs(r-10.3+weather));
  float ash=smoothstep(-.16,.23,weather+castoff*.45+.07*rim-.26*aisle);
  float slag=smoothstep(.08,.41,.75*stain.b+fleck.r+.62*pock.b+.46*key.r-.16);
  float a=abs(r-13.);
  float apron=exp(-.88*abs(r-8.3))*(1.-smoothstep(95.1,95.9,p.y));
  float scuff=clamp(.06+ash*.33+slag*.14+.29*castoff+.27*apron+.2*rim,0.,.84);
  float lap=1.-smoothstep(26.,54.,r);
  // A few continuous washes bridge the blocks and clog the mortar
  // along the walk. At a distance leave only broad tonal variations.
  float eroded=clamp(.39*ash+.56*tread+.43*soak+1.4*grime+.26,.0,1.);
  float irregularity=1.-.56*eroded;
  float mineral=smoothstep(-.34,.27,.72*wide.r+1.06*stain.r+.33*fleck.b-.11*grime+.046);
  float loss=mix(.921,1.065,mineral)*mix(.948,1.02,wide.g+.5);
  vec3 cold=c*exp2(.62*fleck.r+.48*pock.b+.31*wide.g-.259*key.x);
  vec3 runoff=mix(vec3(.94,.91,.87),vec3(.77,.635,.47),.33+.56*slag+.13*wide.g);
  cold*=runoff*mix(vec3(1.),vec3(.47,.425,.387),scuff)*loss;
  cold*=1.+.091*tread+.09*eroded*rim;
  cold*=1.+(.31*eroded-.12*irregularity)*hollow-.33*chip+.07*chipLight;
  if(p.y<95.13) {
    cold*=mix(vec3(1.),vec3(.32,.239,.178),slagPile*(.64+.32*slag));
    cold*=1.-.81*seat;
    cold*=mix(vec3(1.),vec3(.264,.301,.312),splash);
    cold*=1.-.41*exp(-dist*8.);
    vec3 ray=normalize(p-cameraPosition);
    float sky=pow(clamp(1.+ray.y,.0,1.),4.);
    cold+=vec3(.072,.085,.109)*sky*splash*min(1.,c.g*4.9)*(.74+.54*pock.r);
  }
  vec3 result=mix(c,cold,lap);
  // The three stone sockets in architecture-geometry.ts sit on a 2.16 m
  // radius. Their outer bevel meets the platform 1.06 m from each axis.
  if (r<6.1 && p.y>95.99) {
    float foot=min(min(length(q-vec2(-1.9661,-.89444)),length(q-vec2(.20844,2.1499))),length(q-vec2(1.75766,-1.25547)));
    float d=max(.0,foot-1.06);
    float shade=.54*exp(-d*8.2)+.22*exp(-d*1.51);
    float fall=clamp(1.26-.28*r,.0,1.);
    result*=1.-.36*fall;
    result*=1.-shade;
    // Warm rust runout crossing the low joints below the bronze shoes.
    float rust=exp(-2.2*d)*slag*(.53+.47*rim);
    result*=mix(vec3(1.),vec3(.96,.51,.31),rust);
  }
  float light=clamp(.19+2.04*c.g,.24,1.);
  if (a<1.64) {
    // Iron sectors with hammered gold margins. The inlay itself uses
    // the exported 3D bars. Luminous seams spill onto their channels.
    float thetaN=theta*5.092958;
    float seam=abs(fract(thetaN+.538)-.5)*2.56;
    float bolt=length(vec2(seam-.184,a-.754));
    float nail=1.-smoothstep(.049,.058+fw*.44,bolt);
    float gap=1.-smoothstep(.02,.024+fw*.56,seam);
    float brass=smoothstep(.659-fw*.42,.67+fw*.51,a);
    float v=1.-smoothstep(.012,.024+fw*.55,abs(a-.856));
    float inset=1.-smoothstep(.038,.083+fw*.51,abs(a-.576));
    float patina=clamp(.39+.32*key.z+1.22*weather,.0,1.);
    vec3 iron=mix(vec3(.055,.042,.032),vec3(.042,.071,.065),patina);
    vec3 metal=mix(iron,vec3(.235,.121,.039),(.81-.58*patina)*brass);
    metal*=exp2(.74*fleck.r+.62*pock.b+.41*wide.r);
    metal=metal*(1.-.68*gap)*(1.-.31*inset)+vec3(.294,.141,.033)*(.79*nail+.68*v);
    metal*=light;
    metal+=vec3(.007,.047,.034)*(.73+.33*inset)*(1.-brass);
    float race=1.-smoothstep(.916-fw*.31,.93+fw*.48,a);
    result*=1.-.36*exp(-max(.0,a-.906)*9.);
    result=mix(result,metal,race);
  }
  return mix(c,result,uSectDetailOn);
}
`;

// Translucent nephrite and enamel occupy the luminous geometry on the
// projects. Sample their veining in object space so it follows the turn.
export const GEMS = /* glsl */ `
varying vec3 vLocalGem;
vec3 nephrite(vec3 c, vec3 p) {
  vec3 ray=normalize(p-cameraPosition);
  vec3 face=cross(dFdx(p),dFdy(p));
  vec3 n=face*inversesqrt(max(1.e-15,dot(face,face)));
  float rim=pow(1.-clamp(-dot(n,ray),.0,1.),2.8);
  vec2 uv=vec2(vLocalGem.x+.589*vLocalGem.z, vLocalGem.y-.32*vLocalGem.z);
  vec3 grain=(texture2D(tFinishScan,uv*1.039).rgb-.5)*uFinishScan;
  vec3 frost=(texture2D(tFinishScan,uv*.467+.127).rgb-.5)*uFinishScan;
  float hair=smoothstep(.07,.23,grain.r+.73*frost.b);
  float bloom=clamp(.197+.23*frost.g+.24*grain.g,.06,.42);
  float daylight=.16+.84*max(.0,dot(n,vec3(-.8474,.454,.27534)));
  float lum=max(c.r,max(c.g,c.b));
  vec3 emission=c/(1.+1.21*lum);
  vec3 tint=mix(vec3(.003,.026,.019),vec3(.106,.42,.285),daylight);
  vec3 highlight=reflect(ray,n);
  float gleam=pow(clamp(dot(highlight,vec3(-.8474,.454,.27534)),.0,1.),42.);
  float sky=smoothstep(-.12,.53,highlight.y);
  vec3 result=(.83*tint+emission*vec3(.61,1.,.79)*(.075+bloom))*(1.-.69*hair);
  result+=vec3(.065,.141,.118)*exp2(2.13*frost.b)*max(.0,-highlight.y)*(.43+.57*daylight);
  return result+vec3(.32,.51,.431)*((.11+sky)*rim+3.*gleam)+vec3(.126,.164,.161)*sky;
}
`;
