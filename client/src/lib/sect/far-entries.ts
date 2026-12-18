/** Two distance models for slow arrivals. Sample the same baked
 * visibility lobes as the near architecture, with a short palette and
 * no texture dependencies in the always-resident backdrop. */
import { AGX_PUNCHY_GLSL } from "./glsl";

export const DISTANCE_VARYING = /* glsl */ `
varying vec3 vCourse;
varying vec2 vDay;
`;

export const DISTANCE_LIGHT = AGX_PUNCHY_GLSL + /* glsl */ `
vec3 distanceLight(vec3 world) {
  int id=int(vCourse.x*255.+.5);
  vec3 pigment=vec3(.314,.021,.012);
  if(id==1) pigment=vec3(.022,.031,.043);
  if(id==2) pigment=vec3(.013,.087,.102);
  if(id==3||id==7) pigment=vec3(.494,.249,.062);
  if(id==4) pigment=vec3(.423,.378,.323);
  if(id==5) pigment=vec3(.016,.051,.078);
  if(id==6) pigment=vec3(.087,.069,.057);
  if(id==8) pigment=vec3(.113,.017,.009);
  if(id==9) pigment=vec3(.026,.189,.174);
  if(id==10) pigment=vec3(.046,.041,.038);
  if(id==11) pigment=vec3(.172,.047,.013);
  if(id==12) return vec3(1.91,1.1,.32);
  vec3 q=cross(dFdx(world),dFdy(world));
  vec3 n=q*inversesqrt(max(1.e-17,dot(q,q)));
  vec3 sun=vec3(-.94397,.12187,.30671);
  vec3 key=vec3(-.8474,.45399,.27534);
  float sky=vCourse.z,ao=.18+.82*vCourse.y;
  vec3 diff=(.056+.417*sky)*vec3(.623,.789,1.042);
  diff+=vec3(.091,.057,.039)*(.63-.54*n.y);
  diff+=vec3(2.546,1.324,.586)*max(.0,dot(sun,n))*vDay.x;
  diff+=vec3(.764,.55,.382)*max(.0,dot(key,n))*vDay.y;
  bool east=world.z< -986.;
  float angle=east?-.90250691:.70862627;
  vec2 axis=vec2(cos(angle),-sin(angle));
  vec2 d=world.xz-(east?vec2(65.,-1195.):vec2(5.,-905.));
  float stripe=dot(d,axis)*4.02;
  float uv=abs(fract(stripe)-.5);
  float footprint=fwidth(stripe);
  float tile=1.-smoothstep(.083,.196+footprint*.446,uv);
  tile=(tile-.26)*(1.-smoothstep(.451,1.06,footprint));
  if(id==5) pigment*=vec3(.91,1.05,.98)*(1.+.653*tile);
  if(east && id==5) pigment*=vec3(1.43,1.77,1.28);
  if(east && id==0) pigment*=vec3(1.17,1.64,1.53);
  if(east && (id==0 || id==2) && world.y>227.) {
    // The inset lacquer boards face the approach and catch a broad
    // bounce from the courtyard and its pale outer wall.
    diff+=vec3(.731,.397,.286);
  }
  if(id==4) diff+=vec3(.189,.11,.078);
  if(id==6 || id==10) {
    float r=length(d);
    float ring=abs(fract(.731*r)-.5);
    float joint=(1.-smoothstep(.0,.035+.034*min(1.,footprint),ring));
    float detail=.51+.22*sin(2.1*d.x+3.57*d.y)+.23*sin(4.63*d.x-.67*d.y);
    diff=mix(diff,vec3(1.,.759,.683),.257);
    pigment*=exp2(-.43*joint+.429*detail-.24);
    if(id==10) pigment*=.625;
  }
  vec3 energy=diff*pigment;
  if(id==3||id==7||id==2||id==0||id==5) {
    vec3 eye=normalize(cameraPosition-world);
    vec3 ray=reflect(-eye,n);
    float fresnel=pow(1.-clamp(dot(eye,n),.0,1.),3.);
    float sunBeam=pow(max(.0,dot(sun,ray)),27.)*vDay.x;
    vec3 peak=vec3(1.,.611,.312)*sunBeam+vec3(.113,.157,.227)*(.24+.82*sky);
    vec3 spec=id==3||id==7?vec3(.56,.296,.118):vec3(.04+.363*fresnel);
    energy+=spec*peak;
  }
  return sectAgxPunchy(2.2974*energy*ao);
}
`;
