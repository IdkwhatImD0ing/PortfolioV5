/**
 * Cut and chase the original arch in its own frame. Both the lettering
 * and the glowing lip stay on their native primitives. Keep the broad
 * stone beside the lamp reflective, with a cooler edge on the return.
 */
export const archStone = /* glsl */ `
  uniform sampler2D tInk;
  uniform sampler2D tJade;
  uniform float uInk;
  uniform float uJade;

  vec3 portalStone(vec3 c,vec3 p,vec3 n,vec3 v,vec3 moon,float px) {
    vec2 axis=rayAt(approach);
    vec2 across=vec2(axis.y,-axis.x);
    vec2 q=inBay(p.xz,axis);
    float z=q.y-32.;
    float h=p.y;
    vec2 radial=vec2(q.x,h-6.702255);
    float a=atan(radial.x,radial.y);
    float width=.3+3.7*pow(max(.0,cos(.77586207*a)),1.3);
    float edge=13.5-length(radial);
    float u=edge/width;
    float face=1.-smoothstep(.008,.018,abs(abs(z)-.75));
    float signx=2.*step(.0,q.x)-1.;
    float signz=2.*step(.0,z)-1.;
    vec3 upright=vec3(across.x*sin(a),cos(a),across.y*sin(a));
    vec3 along=vec3(across.x*cos(a),-sin(a),across.y*cos(a));
    vec3 front=vec3(axis.x,.0,axis.y)*signz;
    vec3 lamp=placePendant(axis,33.2,1.83)+placePendant(across,signx*15.6,.0)-p;
    float energy=5.78/(.584+dot(lamp,lamp));
    vec3 l=normalize(lamp+vec3(.0001,.0,.0));
    float warm=energy*max(.0,dot(n,l));
    float axisEdge=1.-smoothstep(.04,.21,abs(edge-.27));
    vec3 colour=c;
    if (h<1.385 && (abs(q.x)>12.98 || h<1.002)) {
      float plain=1.-smoothstep(.007,.22,c.r-c.b);
      vec3 mineral=mix(vec3(.128,.143,.169),c,plain);
      vec3 body=mineral*(.261+.413*max(.0,dot(n,moon)))*vec3(.74,.914,1.);
      colour=body+silkTint*(.017*energy+.156*warm);
    } else {
      float aa=clamp(.49*px,.007,.134);
      float block=abs(fract(a*3.948+.5)-.5)*3.028;
      float joints=fineLine(block,.025,aa);
      float groove=fineLine(abs(block-.091),.014,aa);
      // Frieze of opposed hooked clouds. Keep the field out of the
      // rounded borders, and taper it away before the horn ends.
      vec2 stamp=vec2(2.*a,(u-.131)*1.3547);
      float mip=clamp(log2(44.*px),.0,5.);
      vec2 texel=vec2(.008,.0);
      float rise=textureLod(tInk,stamp,mip).b;
      float left=textureLod(tInk,stamp-texel.xy,mip).b;
      float right=textureLod(tInk,stamp+texel.xy,mip).b;
      float high=textureLod(tInk,stamp-texel.yx,mip).b;
      float low=textureLod(tInk,stamp+texel.yx,mip).b;
      float ribs=face*smoothstep(.12,.22,u)*(1.-smoothstep(.78,.88,u))*smoothstep(.64,1.96,width);
      float scroll=ribs*uInk;
      vec3 stroke=(left-right)*along+(low-high)*upright;
      vec2 uv=vec2(a*3.2+.07*z,edge*.249+.164*z);
      float roughMip=clamp(log2(168.*px),.0,7.);
      vec3 grain=(textureLod(tJade,uv,roughMip).rgb-.5)*uJade;
      vec3 coarse=(textureLod(tJade,uv*.414+vec2(.164,.289),max(.0,roughMip-1.)).rgb-.5)*uJade;
      float vein=clamp(grain.x+.784*coarse.x,-.34,.41);
      float nearEdge=min(edge,width-edge);
      float bevel=1.-smoothstep(.034,.146,nearEdge);
      vec3 rounded=normalize(n+(1.-2.*step(.5,u))*upright*bevel*face*.47);
      float soft=1.-smoothstep(.011,.098,px);
      vec3 small=(along*grain.y+upright*grain.z)*(.089+.172*soft);
      n=normalize(rounded+.68*stroke*scroll+small);
      float nl=max(.0,dot(n,moon));
      float roll=1.-smoothstep(.009,.056,abs(nearEdge-.188));
      float glint=crestSpec(n,v,moon,.083);
      float rim=pow(1.-min(1.,abs(dot(n,v))),3.);
      // A narrow inlay follows the middle of the rim rather than
      // changing the silhouette of the stone.
      float stripe=fineLine(abs(nearEdge-.236),.023,aa);
      float chased=scroll*(.78*rise+.22*left);
      float sheen=.214+.577*nl+.224*rim+.124*glint;
      float wear=clamp(exp2(1.26*vein),.68,1.38);
      vec3 jade=mix(vec3(.148,.254,.287),vec3(.296,.382,.384),axisEdge+.34*rim);
      vec3 pale=vec3(.632,.812,1.);
      vec3 gloss=jade*sheen+.023*pale;
      gloss=mix(gloss,vec3(.428,.282,.121)*(.533+.483*nl+.241*glint),stripe*.897);
      vec3 unlit=gloss*wear*(1.-chased*.67-.343*joints-.131*groove);
      float relief=scroll*dot(stroke,normalize(moon+front*.721));
      vec3 scatter=pale*max(.0,.183*relief+.121*roll+.061*rim);
      float bleeding=exp(-2.47*max(.0,width-edge))*smoothstep(2.335,4.15,h);
      float returnBead=fineLine(abs(abs(z)-.456),.024,aa);
      float housing=(1.-face)*bleeding;
      float patina=(1.-.56*returnBead*housing)*(1.-.686*housing*joints);
      vec3 silver=bleeding*pale*(.164+.291*bevel+.101*coarse.y)*patina;
      float side=smoothstep(.18,.624,n.y);
      vec3 lampLit=silkTint*(.476*warm+.019*energy);
      colour=unlit+scatter+silver+lampLit+c*.085*side;
    }
    return colour;
  }

  vec3 portalBand(vec3 c,vec3 p,vec3 n,vec3 v,vec3 moon,float px) {
    vec3 mirror=reflect(-v,n);
    float sky=smoothstep(-.24,.641,mirror.y);
    float flash=exp(-81.*mirror.y*mirror.y);
    float side=pow(clamp(1.-abs(dot(n,v)),.0,1.),2.);
    vec3 silver=vec3(.506,.707,.906)*(.034+.208*sky+.176*flash+.156*side);
    return silver+c*.453+vec3(.619,.794,1.)*crestSpec(n,v,moon,.039)*.143;
  }
  vec3 rimLight(vec3 c,vec3 p,vec3 n,vec3 v,vec3 moon,float px) {
    float front=smoothstep(.12,.93,abs(dot(n,v)));
    vec3 glow=vec3(.213,.362,.528)*(.814+.186*front);
    return glow+c*vec3(.578,.741,.932);
  }
  vec3 moonTablet(vec3 c,vec3 p,vec3 n,vec3 v,vec3 moon,float px) {
    vec2 q=inBay(p.xz,rayAt(approach));
    float z=q.y-32.;
    if (abs(q.x)<2.54 && abs(z)<.54 && abs(p.y-15.09)<1.008) {
      float gilding=smoothstep(.004,.062,c.r-.88*c.b);
      float lift=.16+.94*gilding;
      float high=smoothstep(-.11,.738,n.y);
      vec3 bounced=vec3(.163,.087,.018)*lift*(.574+high*.65);
      float signEdge=smoothstep(2.073,2.161,abs(q.x))+smoothstep(.584,.781,abs(p.y-15.09));
      float sheen=crestSpec(n,v,moon,.094);
      float reduction=1.-.413*min(1.,signEdge);
      vec3 base=c*(.763+gilding*.864)+bounced*gilding;
      c=base*reduction+vec3(.016,.036,.055)*high+.046*sheen;
    }
    return c;
  }
`;

export const crescentMetal = /* glsl */ `
  varying vec3 vCoveNormal;
  varying vec2 vCove;
  uniform sampler2D tJade;
  uniform float uJade;
  vec3 brackets(vec3 c,vec3 p) {
    vec3 q=p-vec3(.0,320.,-1500.);
    vec2 axis=rayAt(approach);
    vec2 u=inBay(q.xz,axis);
    vec3 n=normalize(vCoveNormal);
    vec3 v=normalize(cameraPosition-p);
    vec3 moon=normalize(vec3(1839.3,1708.2,-5940.5)-p);
    vec3 reflected=reflect(-v,n);
    float jade=step(1.5,vCove.x);
    float metal=step(.5,vCove.x)-jade;
    float sky=smoothstep(-.19,.532,reflected.y);
    float upper=max(.0,n.y);
    float key=max(.0,dot(n,moon));
    float rim=pow(1.-min(1.,abs(dot(n,v))),3.);
    float px=.5*(length(dFdx(q))+length(dFdy(q)));
    vec3 result=c;
    if (vCove.x>2.5) {
      float r=length(u);
      float bottom=step(32.,r);
      float middle=step(18.,r)-bottom;
      float upperStep=1.-bottom-middle;
      float sectors=42.+32.*middle+78.*bottom;
      // Stagger the perpends on either side of the deep reveal.
      float turn=atan(u.x,u.y)*.159154943;
      float joint=turn*sectors+.5*bottom*step(-1.23,q.y);
      float gap=abs(fract(joint+.5)-.5)*2.04;
      float aa=clamp(.53*px,.006,.083);
      float cut=fineLine(gap,.017,aa);
      float lip=fineLine(abs(gap-.032),.012,aa);
      float scale=clamp(log2(179.*px),.0,7.);
      vec2 sampleAt=vec2(turn*sectors*.5,.282*q.y)+.04*q.y;
      vec3 pitting=(textureLod(tJade,sampleAt,scale).rgb-.5)*uJade;
      float body=clamp(1.+.814*pitting.r+.414*pitting.g,.64,1.33);
      float worn=.957-.513*cut+.163*lip;
      float k=.213+.423*key+.127*sky+.164*upper;
      vec3 cool=mix(vec3(.64,.793,1.),vec3(1.031,.866,.69),uMoonDay);
      vec3 mineral=body*c*k*cool+cool*.019*rim;
      vec3 arm=placePendant(vec2(axis.y,-axis.x),u.x<.0?-1.:1.,.0);
      vec3 a=placePendant(axis,33.2,1.83)*bottom;
      a+=placePendant(axis,26.4,1.5695)*middle;
      a+=placePendant(axis,-11.8,3.7695)*upperStep;
      a+=arm*(15.6*bottom+6.4*middle+4.4*upperStep)-q;
      vec3 spill=pairLight(a,n,v,c,.161,4.84)*(1.-.79*uMoonDay);
      result=worn*vCove.y*(mineral+spill);
    } else {
      float shine=.159+.791*metal+.226*jade;
      float glint=crestSpec(n,v,moon,.087-.042*metal);
      float wax=smoothstep(.112,.96,abs(n.y));
      vec3 across=placePendant(vec2(axis.y,-axis.x),u.x<.0?-15.6:15.6,.0);
      vec3 lamp=placePendant(axis,33.2,1.83)+across-q;
      vec3 copper=pairLight(lamp,n,v,c,shine,6.82);
      float bevel=exp(-54.*reflected.y*reflected.y);
      float orbit=length(vec2(u.x,q.y-6.702255));
      float a=atan(u.x,q.y-6.702255);
      float width=.3+3.7*pow(max(.0,cos(.77586207*a)),1.3);
      float silver=exp(-2.14*max(.0,orbit-13.5+width))*smoothstep(2.34,4.26,q.y);
      vec3 cold=vec3(.66,.811,1.);
      vec3 ambient=mix(vec3(.116,.162,.231),vec3(.388,.491,.591),upper);
      vec3 keyLight=cold*(.056+.579*key);
      vec3 sheen=cold*(.257*glint+.061*rim+.143*bevel+.166*sky);
      float ageLod=clamp(log2(221.*px),.0,7.);
      vec2 seam=vec2(a*8.2+.163*u.y,orbit*.718+.049*u.y);
      vec3 age=(textureLod(tJade,seam,ageLod).rgb-.5)*uJade;
      float stain=clamp(.811+1.33*age.x+.52*age.y,.39,1.08);
      vec3 pearl=vec3(.191,.614,.734)*(.074+.116*rim)*jade;
      vec3 alloy=mix(c,vec3(.071,.166,.123),metal*smoothstep(.096,.881,.788-stain));
      vec3 base=alloy*(ambient+keyLight+.297*silver*cold);
      float foot=1.-smoothstep(1.1,2.84,q.y);
      base*=1.-.163*foot;
      vec3 surface=mix(vec3(.213+.281*wax),sqrt(c),metal);
      vec3 light=base*stain+(copper*.47+pearl)+sheen*shine*surface;
      result=vCove.y*light;
    }
    return result;
  }
`;