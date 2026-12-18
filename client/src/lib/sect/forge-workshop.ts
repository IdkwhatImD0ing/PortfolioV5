/**
 * The side workshops share the kiln transport, including the measured sky
 * hemisphere and both shadow fractions. Coordinates q are the forge frame
 * in metres, z up. IDs are the continuation in forge-workshop.mjs.
 */
export const WORKSHOP_FINISH = /* glsl */ `
vec3 plunge(vec3 q, vec3 v, vec2 vat, float time) {
  vec2 fromSpout=vat-vec2(-1.603,.068);
  float d=max(.012,length(fromSpout));
  vec3 rip=texture2D(tFinishScan,vat*vec2(.832,1.289)+vec2(time*.047,.0)).rgb-.5;
  float contact=smoothstep(.0,.236,.599-abs(vat.y))*smoothstep(.0,.189,1.921-abs(vat.x));
  float radius=d+.043*rip.g;
  float pulse=cos(radius*34.-time*9.)*(.083+.046*cos(radius*9.-time*4.8))/(.734+d);
  float foam=1.-smoothstep(.04,.164,d+rip.x*.074);
  vec2 flow=(fromSpout*(pulse/d)+.579*rip.gb)*contact;
  vec2 waves=mat2(.961476,.274889,-.274889,.961476)*flow;
  waves.x*=sign(q.x);
  vec2 tilt=mat2(.5812382,.8137335,.8137335,-.5812382)*waves;
  vec3 n=normalize(vec3(tilt.x,1.,tilt.y));
  vec3 r=reflect(-v,n);
  float sky=smoothstep(.103,.432,r.y+.2*rip.r);
  float f=.024+.976*pow(1.-max(.0,dot(n,v)),5.);
  vec3 roof=vec3(.071,.046,.032)+vec3(.142,.09,.061)*max(r.x,.0);
  vec3 reflected=mix(roof,vec3(.716,.857,.976),sky);
  vec3 cold=mix(vec3(.019,.039,.033),vec3(.027,.09,.086),.68+.49*rip.b);
  return (cold+reflected*f)*(.16+.71*contact)+vec3(.38,.45,.456)*foam;
}

float screenLines(vec2 st) {
  // Integrate each bar across a pixel as the visitor pulls away. The
  // coarse members, hinge stile, sill and muntins remain real geometry.
  vec2 w=max(fwidth(st),vec2(.002));
  vec2 d=.5-abs(fract(st)-.5);
  vec2 inBar=clamp((.113-d)/w+.5,.0,1.);
  vec2 line=mix(inBar,vec2(.226),smoothstep(.39,1.,w));
  return max(line.x,line.y);
}

vec3 shopFinish(int id, vec3 p, vec3 q, vec3 n, vec3 v, vec2 dir, float ao, float sky, float fire) {
  vec3 sun=vec3(-.94397,.12187,.30671);
  vec3 key=vec3(-.8474,.45399,.27534);
  vec2 work=mat2(.961476,-.274889,.274889,.961476)*(vec2(abs(q.x),q.y)-vec2(13.6,2.6));
  vec2 vat=work-vec2(1.6,-2.1);
  vec2 shop=vec2((4.-q.y)*sign(q.x),abs(q.x)-28.86);
  bool trough=abs(q.x)<21.;
  bool iron=id==19 || id==20 || id==21 || id==22 || id==29;
  bool wood=(id>=14 && id<=18)||id==33;
  vec2 local=abs(dir.x)>abs(dir.y) ? vec2(q.y,q.z) : vec2(abs(q.x),q.z);
  if(abs(n.y)>.73) local=q.xy;
  vec3 raw=(texture2D(tFinishScan,local*.737).rgb-.5)*uFinishScan;
  vec3 grain=(texture2D(tFinishScan,local*vec2(1.71,.16)).rgb-.5)*uFinishScan;
  vec3 flank=(texture2D(tFinishScan,local*.186+vec2(.153,.37)).rgb-.5)*uFinishScan;
  float drip=smoothstep(.038,.24,grain.b+.816*raw.r-.29*flank.g);
  float worn=smoothstep(.19,.58,.238+raw.b+.489*grain.b-.477*flank.r+.17*n.y);
  float dirt=clamp(.56*(1.-ao)+.31*drip+.12*worn,.0,1.);
  float offset=(id==25||id==35)?q.x*3.864+q.y*5.213:.0;
  float shimmer=.915+.051*sin(uKilnTime*7.6+offset)+.067*sin(uKilnTime*11.47-offset+.74);
  vec3 albedo=vec3(.074,.033,.019);
  float rough=.61;
  vec3 hot=vec3(0.);
  if(id==13) albedo=vec3(.186,.049,.037);
  if(id==14) albedo=vec3(.083,.032,.013);
  if(id==15) albedo=vec3(.109,.011,.007);
  if(id==16) albedo=vec3(.168,.027,.026);
  if(id==17) albedo=vec3(.025,.009,.007);
  if(id==18) albedo=vec3(.021,.099,.09);
  if(id==19) albedo=mix(vec3(.631,.352,.076),vec3(.228,.101,.022),dirt);
  if(id==20) albedo=mix(vec3(.438,.213,.079),vec3(.031,.104,.083),clamp(.23+dirt-worn*.41,.0,1.));
  if(id==21||id==29) albedo=vec3(.056,.042,.031);
  if(id==22) albedo=vec3(.384,.391,.404);
  if(id==23||id==24) albedo=vec3(.311,.266,.197);
  if(id==25) hot=vec3(4.31,.728,.046)*shimmer;
  if(id==26) {
    float wave=.71+.19*cos(57.*q.z);
    float light=mix(.54,1.,smoothstep(.0,.86,dot(n,v)));
    hot=vec3(1.714,.394,.049)*light*wave;
    albedo=vec3(.371,.044,.016);
  }
  if(id==27) albedo=vec3(.319,.119,.043);
  if(id==30) albedo=vec3(.047,.049,.056);
  if(id==31) albedo=vec3(.111,.117,.125);
  if(id==32) albedo=vec3(.253,.259,.242);
  if(id==33) albedo=vec3(.271,.128,.036);
  if(id==34) albedo=vec3(.011,.009,.008);
  if(id==35) hot=vec3(3.194,.443,.019)*shimmer*(.68+.812*raw.r);
  if(id==36) albedo=vec3(.096,.042,.027);
  if(id==37||id==38) {
    float phase=shop.x+.66*shop.y;
    float u=id==37 ? phase*5.13 : shop.x*7.6;
    float bar=screenLines(vec2(u,q.z*(id==37 ? 5.79:7.27)));
    float reveal=clamp(.64+.37*sky+.53*raw.r-.147*grain.g,.0,1.);
    float sunWash=smoothstep(2.18,5.44,abs(shop.x));
    float room=exp(-.31*shop.x*shop.x)*exp(-.87*abs(2.835-q.z));
    albedo=mix(vec3(.469,.441,.358),vec3(.108,.009,.006),bar);
    hot=vec3(.121,.123,.131)*(.376+.541*sunWash);
    hot+=vec3(.482,.154,.051)*shimmer*room;
    hot*=reveal*(1.-.927*bar);
  }
  if(wood) {
    rough=.384+.23*drip;
    albedo=mix(albedo,vec3(.184,.053,.017),.34*worn);
    albedo*=exp2(.98*grain.g+.57*flank.r);
  }
  if(iron) rough=.241+.124*dirt+.21*drip;
  if(id==13) {
    float eave=exp(-abs(q.z-4.71)*1.891);
    float foot=exp(-abs(q.z-1.98)*3.);
    albedo*=1.-(.234+.493*drip)*(eave+foot);
    albedo=mix(albedo,vec3(.241,.167,.117),.321*worn);
  }
  if(id==31 && !trough) {
    vec2 stack=local*vec2(1.728,4.63);
    stack.x+=.5*floor(stack.y);
    albedo*=exp2((brickSeed(floor(stack))-.5)*.936);
    vec2 l=(.5-abs(fract(stack)-.5))/max(fwidth(stack),vec2(.005));
    albedo*=1.-.24*(1.-smoothstep(.0,.44,min(l.x,l.y)));
  }
  if(trough && (id==31||id==32)) {
    float brine=smoothstep(.219,.83,q.z+raw.r*.56+grain.g*.39);
    float leak=exp(-3.31*abs(vat.x+1.593));
    albedo*=1.-.521*brine-.256*leak;
    rough-=.271*brine;
  }
  albedo*=exp2(.58*raw.r+.43*flank.g)*(1.-.52*dirt);
  float lit1=max(.0,dot(sun,n))*vBeam.x, lit2=max(.0,dot(key,n))*vBeam.y;
  vec3 daylight=vec3(.271,.359,.495)*sky+vec3(.097,.074,.052)*ao;
  daylight+=vec3(2.717,1.438,.626)*lit1+vec3(.785,.564,.391)*lit2;
  float lamp=length(vec3(abs(shop.x)-2.56,shop.y+.68,q.z-4.004));
  float lantern=exp(-1.78*lamp);
  float mouth=exp(-abs(shop.x)*.746-abs(2.1-shop.y)*.647-abs(2.11-q.z)*.969);
  vec3 warmth=vec3(1.,.284,.052)*(3.814*lantern+(fire*6.32+.637*mouth)*shimmer);
  // Around a red wall even the shady woodwork picks up warm returns.
  float foot=clamp((q.z-1.)*.319,.0,1.);
  if (!trough) daylight+=vec3(.056,.038,.023)*(.47+.53*foot);
  vec3 result=albedo*(daylight+warmth)*(.26+.82*ao);
  vec3 r=reflect(-v,n);
  float glint=pow(max(.0,dot(r,sun)),2./(rough*rough))*vBeam.x;
  glint+=.48*pow(max(.0,dot(r,key)),2./(rough*rough))*vBeam.y;
  float fresnel=pow(1.-clamp(dot(n,v),.0,1.),4.3);
  vec3 metal=mix(iron ? albedo:vec3(.027),vec3(.71),fresnel);
  vec3 env=mix(vec3(.172,.114,.073),vec3(.391,.536,.742),smoothstep(-.21,.46,r.y));
  result+=metal*(sky*env*.63+vec3(1.78,1.17,.762)*glint+warmth*.627)*ao*(1.-.76*rough);
  vec3 finish=sectAgxPunchy((result+hot)*2.2974)+.284*hot;
  if(id==28) finish=plunge(q,v,vat,uKilnTime);
  return finish;
}
`;
