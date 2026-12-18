/**
 * The curved 玉简. Cords, jade and characters are three separate surfaces.
 * The original cut faces already reserve each brush stroke in the stone.
 * Measure the strip edges in the unfolded scroll, then do transport in
 * world space. Measure the light along the bow with capture-gate.mjs.
 */
import { gateProbeGlsl } from "./gate-probe";
import { SCAN_PARS } from "./surface-response";

export const SLIP_SPACE = /* glsl */ `
vec3 pavilionSpace(vec3 p) {
  vec2 v=p.xz-vec2(-125.,-1045.);
  return vec3(mat2(.73279349,-.6804511,-.6804511,-.73279349)*v,p.y-205.);
}
`;

export const SLIP_PARS = SCAN_PARS + SLIP_SPACE + /* glsl */ `
uniform sampler2D tGateReflection;
uniform float uGateParallax, uSlipProbe;
` + gateProbeGlsl(1) + /* glsl */ `
vec3 jadeProbe(float u) {
  float x=u-10.,d=39.465-sqrt(35.255*35.255-u*u);
  return vec3(-125.+.73279349*x+.6804511*d,218.,-1045.-.6804511*x+.73279349*d);
}
vec3 slipView(vec3 p, vec3 r, float u, float rough) {
  float x=clamp((u+9.)/6.,.0,3.);
  float i=min(2.,floor(x));
  vec3 lo=glossProbe(r,p-jadeProbe(i*6.-9.),rough,vec2(0.,3.*i));
  vec3 hi=glossProbe(r,p-jadeProbe(i*6.-3.),rough,vec2(0.,3.*(i+1.)));
  vec3 sky=mix(vec3(.452,.39,.256),vec3(.471,.396,.35),smoothstep(-.12,.27,r.y));
  return mix(sky,mix(lo,hi,smoothstep(.0,1.,x-i)),uSlipProbe);
}

vec3 scrollLight(vec3 original,vec3 world,int matID) {
  vec3 p=pavilionSpace(world);
  float u=p.x+10.;
  float h=p.z-13.;
  vec2 bowed=vec2(u,39.255+p.y);
  float angle=atan(bowed.x,bowed.y);
  float row=angle*51.999536;
  float k=floor(row+.5);
  float across=(row-k)*.678;
  float stop=1.-smoothstep(10.946,11.071,-u);
  float rim=max(.0,.29333-abs(across));
  float fw=max(fwidth(.678*row),.002);
  float upper=4.5-abs(h);
  vec3 eye=normalize(cameraPosition-world);
  vec3 g=cross(dFdx(world),dFdy(world));
  vec3 n=g*inversesqrt(max(dot(g,g),1.e-19));
  vec3 ax=vec3(.73279349,0.,-.6804511);
  vec3 face=vec3(.6804511,0.,.73279349);
  vec3 tangent=cos(angle)*ax+sin(angle)*face;
  vec3 thickness=cos(angle)*face-sin(angle)*ax;
  float horizon=clamp(dot(eye,n),.0,1.);
  vec3 sun=vec3(-.94397,.12187,.30671);
  float pass=max(.0,-dot(sun,thickness));
  float fresnel=pow(1.-horizon,5.);
  // The veins turn into the thickness of the sheet. Stagger the cut in
  // each successive strip and retain a few common axes across the set.
  float part=fract(sin(8.2321*k+6.5)*429.718);
  vec2 slice=vec2(u+.92*h+1.734*part,h-.35*u+3.681*part);
  vec3 broad=(texture2D(tFinishScan,.259*slice).bgr-.5)*uFinishScan;
  vec3 fibres=(texture2D(tFinishScan,vec2(.28*slice.x,1.732*slice.y)+.217*broad.rb).grb-.5)*uFinishScan;
  vec3 drift=(texture2D(tFinishScan,vec2(.061*u+.029*h,.082*h)).bgr-.5)*uFinishScan;
  vec3 pores=(texture2D(tFinishScan,vec2(u,h)*1.562).rgb-.5)*uFinishScan;
  float cloudy=clamp(1.54*broad.r+.731*drift.b+.94*fibres.g+.283*pores.r,-.73,.73);
  float fissure=.84*broad.g+.65*fibres.r+.5*drift.b;
  float gold=exp2(1.16*broad.r+.751*pores.b-.314);
  float stain=smoothstep(.083,.287,fissure);
  float grit=smoothstep(-.058,.25,.743*broad.b+fibres.r);
  float polished=smoothstep(.0,.22,abs(across));
  float edge=exp(-18.*rim)*stop*(1.-smoothstep(.066,.18,fw));
  float wetted=exp(-4.28*max(.0,upper));
  float bevel=(1.-smoothstep(.006,.038+.37*fw,rim))*stop;
  float lope=fwidth(u);
  float thread=1.-smoothstep(.0,.046+.62*lope,abs(abs(h)-2.816));
  float acrossCord=1.-smoothstep(.221,.433,abs(across));
  float pad=(.47+.53*acrossCord)*thread;
  vec3 t=normalize(n+tangent*(.083*broad.b+.096*fibres.g+stop*.186*across)+
                     vec3(.0,.073*broad.g+.055*pores.b,.0));
  vec3 ray=reflect(-eye,t);
  float rough=.313-.121*polished+.081*grit-.062*bevel;
  if(matID==2) rough=.195+.143*grit;
  vec3 scene=slipView(world,ray,u,rough);
  float beam=pow(max(.0,dot(ray,sun)),69.);
  vec3 glint=vec3(1.,.572,.253)*beam;
  vec3 c=original;
  if(matID==1) {
    // Malachite inclusions within a translucent celadon. The top and
    // bottom channels block some sky, with a thinner warm transmission
    // lobed towards the sun-facing bevel, at the left of each slip.
    vec3 celadon=mix(vec3(.01,.121,.109),vec3(.171,.344,.232),.44+.514*cloudy);
    celadon*=1.-stain*vec3(.571,.362,.186);
    float density=.71+.37*part-.26*cloudy;
    float side=mix(.27,1.,1.-smoothstep(-.164,.115,across));
    float stress=1.-.446*wetted-.492*pad;
    vec3 dyed=original*vec3(.317,.513,.531);
    c=mix(dyed,celadon,.512)*exp2(.681*cloudy-.18*grit)*stress;
    vec3 through=mix(vec3(.176,.357,.264),vec3(.73,.538,.205),pass*.829);
    c+=through*(.114+.636*edge*side)*exp2(-1.18*density)*stress;
    // A polished strip is convex between its hand-lapped edges. The
    // broad image weakens across cloudy stone, and a narrow reflection
    // survives on the shoulders, where a wet stone is buffed most.
    float radial=1.-smoothstep(.0,.214+fw*1.03,rim);
    float roll=1.-smoothstep(.02,.24,abs(across));
    float waviness=.38*cloudy+.29*stain+.087*cos(2.47*row-.634*slice.y);
    float polish=.624+radial*(.84+.63*side)+waviness;
    c*=exp2(.479*cloudy-.246*roll-.24*wetted);
    c+=scene*(.094+.226*fresnel+.216*bevel)*(.951-.431*grit)*stress*polish;
    c+=vec3(.023,.071,.051)*(1.42*side*edge+.61*radial)*stress*stop;
    c+=glint*.351;
  } else if(matID==2) {
    // Incised characters filled with gold leaf. Pigment carries a small
    // warm emission at the darkest passage of the flight.
    vec3 leaf=vec3(.913,.548,.164);
    float angleLight=.77+.438*part;
    c=original*vec3(.629,.544,.437)*(.887+.537*gold);
    c+=leaf*(.154+scene*.441+glint)*angleLight;
    c*=1.05-.213*stain;
  } else {
    float twist=.5+.5*cos(u*102.+h*121.);
    twist=mix(twist,.5,smoothstep(.011,.046,fw));
    vec3 red=vec3(.179,.013,.006)*(.638+.647*twist)*gold;
    c=original*.33+red+scene*(.032+.082*fresnel);
  }
  return c;
}
`;

// Warm paper and the posts around it. The front leaves are shorter than
// the five windows on each storey. Inset the frame before softening the
// light seen through the paper. The open lattice is actual geometry.
export const PAVILION = SCAN_PARS + SLIP_SPACE + /* glsl */ `
vec3 pavilionLight(vec3 original,vec3 world,int matID) {
  vec3 p=pavilionSpace(world);
  vec3 g=cross(dFdx(world),dFdy(world));
  vec3 n=g*inversesqrt(max(dot(g,g),1.e-19));
  if(matID==2) {
    // The dark channel is cut into the paving. Keep script lit between
    // its narrow protective rims and break up the uniform cyan.
    vec2 offset=p.xy-vec2(-10.,-3.);
    float r=length(offset);
    float width=r>7.4?.45:.225;
    float roll=abs(r-(r>7.4?9.:6.4));
    float wear=1.-smoothstep(.016,.094,abs(width-roll));
    vec3 scale=(texture2D(tFinishScan,p.xy*.466).rgb-.5)*uFinishScan;
    float bright=smoothstep(.142,.281,original.g);
    float grain=exp2(.83*scale.g+.79*scale.r);
    float weak=1.-.356*smoothstep(.08,.241,scale.b);
    float plate=.928-.405*wear;
    vec3 enamel=original*vec3(.664,.721,.571)*grain*plate*weak;
    vec3 metal=vec3(.212,.107,.043)*grain+.053*bright;
    return mix(enamel,metal,.652*wear)+bright*vec3(.027,.116,.099);
  }
  vec2 point=p.xy-vec2(12.,29.5);
  float edge=1.0471975512*floor(.5+atan(point.x,-point.y)/1.0471975512);
  vec2 normal=vec2(sin(edge),-cos(edge));
  float x=dot(vec2(-normal.y,normal.x),point);
  float y=dot(normal,point);
  float level=step(7.56,p.z);
  vec2 st=vec2(x,p.z);
  vec2 q=st-vec2(.0,mix(3.69,10.2,level));
  vec2 radius=mix(vec2(1.385,1.227),vec2(1.26,.937),level);
  if(abs(edge)<.1) radius=mix(vec2(1.53,.94),vec2(1.402,.728),level);
  vec2 border=radius-abs(q);
  float enter=smoothstep(.0,.48,min(border.x,border.y));
  float lower=1.-level;
  float region=.5+.5*sin(edge*1.618+level*2.831);
  vec2 fall=q-vec2(.517-.96*region,-.15-.43*lower);
  float shine=.251+1.013/(.48+1.164*dot(fall,fall));
  vec3 grain=(texture2D(tFinishScan,st*.477).rgb-.5)*uFinishScan;
  vec3 fibre=(texture2D(tFinishScan,st*vec2(.833,.163)).bgr-.5)*uFinishScan;
  float paper=exp2(.841*fibre.r+.493*grain.r);
  float depth=mix(4.98,4.58,level);
  float face=1.-smoothstep(.091,.27,abs(y-depth));
  float lamp=(.192+.704*region)*shine*(1.-.276*level);
  float oil=.0;
  vec3 l=vec3(abs(p.x-12.)-3.86,p.y-23.26,p.z-5.36);
  oil=.738/(.56+dot(l,l));
  vec3 amber=vec3(.956,.486,.142);
  if(matID==1) {
    float shade=(.55+.45*enter)*(.91+.12*region);
    vec3 flax=vec3(.09,.054,.023)+amber*(.65*lamp+.19*oil);
    return (.133*original+flax)*shade*paper;
  }
  // Red lacquer, plaster and joinery share most of a single atlas.
  float column=1.-smoothstep(.146,.414,abs(abs(x)-2.602+.132*level));
  float w=abs(abs(x)-radius.x);
  float lantern=lamp*face*(.291*enter+.051*exp(-2.81*w));
  float glazing=smoothstep(.0,.186,min(border.x,border.y)+.133);
  float threshold=step(1.57,p.z);
  float fade=1.-smoothstep(5.79,6.984,y);
  float facing=clamp(dot(n,normalize(cameraPosition-world)),.0,1.);
  float skim=pow(1.-facing,3.);
  float drop=1.-smoothstep(.0,.632,min(abs(p.z-5.87),abs(p.z-12.1)));
  float coat=exp2(.647*grain.g+.62*fibre.r-.893*drop);
  vec3 b=original*coat*(.926-.19*column);
  b+=vec3(.138,.013,.006)*(.13+.287*column)*threshold;
  b+=amber*(oil*.282+lantern*(.315+.42*glazing));
  b+=vec3(.068,.044,.034)*skim*fade;
  return mix(original,b,smoothstep(1.37,1.81,p.z));
}
`;
