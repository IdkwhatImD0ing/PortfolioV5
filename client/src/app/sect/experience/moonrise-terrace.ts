/**
 * Receivers of the final moonlight. The original bake supplies the
 * marble tone and contact shadows. Only vertical surfaces use analytic
 * spill alone. The four horizontal levels can additionally resolve the
 * projected shadows of the posts, crest, beams and warm sources.
 */
export const marble = /* glsl */ `
  uniform sampler2D tPools;
  uniform float uPools;

  vec2 lightAcross(vec3 d, vec3 n, vec3 v, float reach) {
    float square=dot(d,d);
    vec3 l=d*inversesqrt(.0001+square);
    float horizontal=dot(d.xz,d.xz);
    float window=max(0.,1.-horizontal/(reach*reach));
    float illum=window*window/(.482+square);
    float face=max(.0,dot(n,l));
    float reflection=pow(max(.0,dot(l,reflect(-v,n))),18.);
    return vec2(.057+.93*face,reflection)*illum;
  }

  vec3 marbleLight(vec3 c,vec3 p,vec3 n,vec3 v,vec3 moon,float px) {
    float r=length(p.xz);
    float night=(1.-smoothstep(39.11,39.47,r))*(1.-smoothstep(4.474,4.921,p.y));
    vec3 colour=c;
    vec2 st=.5+p.xz/80.;
    vec2 dx=dFdx(st),dy=dFdy(st);
    if (night>.0) {
      vec2 axis=rayAt(approach);
      vec2 q=inBay(p.xz,axis);
      float h=p.y;
      float side=step(.0,q.x)*2.-1.;
      vec3 first=placePendant(axis,33.2,1.83);
      vec3 second=placePendant(axis,26.4,1.5695);
      vec3 third=placePendant(axis,-11.8,3.7695);
      vec3 arm=placePendant(vec2(axis.y,-axis.x),side,.0);
      vec3 rise=first+arm*15.6-p;
      vec3 middle=second+arm*6.4-p;
      vec3 last=third+arm*4.4-p;
      float lantern=min(length(rise.xz),min(length(middle.xz),length(last.xz)));
      // The square feet reach 49.5 and 42.3 cm. Account for contact
      // between their real footprint and the paving before filtering
      // the soft shadows of the lanterns and the top arch.
      float localBase=step(length(rise.xz),lantern+.001);
      float footRadius=.425+.07*localBase;
      float seal=smoothstep(footRadius-.071,footRadius+.518,lantern);
      float housing=smoothstep(footRadius-.032,footRadius+.718,lantern);
      vec2 glow=3.972*lightAcross(rise,n,v,5.1);
      glow+=3.696*lightAcross(middle,n,v,4.8);
      glow+=3.696*lightAcross(last,n,v,4.8);
      glow*=.044+.956*housing;
      if (r<17.35) {
        float sector=approach+bayTurn*bayAxis(p.xz);
        vec3 a=placePendant(rayAt(sector-.5*bayTurn),9.03,8.69)-p;
        vec3 b=placePendant(rayAt(sector+.5*bayTurn),9.03,8.69)-p;
        glow+=9.36*(lightAcross(a,n,v,8.2)+lightAcross(b,n,v,8.2));
        glow+=2.53*lightAcross(vec3(1.742,4.385,5.076)-p,n,v,4.3);
      }
      float under=max(.0,dot(n,moon));
      float upward=smoothstep(.68,.96,n.y);
      float align=min(min(abs(h),abs(h-1.)),min(abs(h-2.2),abs(h-2.9)));
      float floorFace=upward*(1.-smoothstep(.005,.039,align));
      float receiver=smoothstep(.48,.85,n.y)*floorFace;
      vec3 shadow=vec3(.827,mix(.424,.969,smoothstep(5.85,12.6,r)),.872);
      if (receiver>.0 && uPools>.0) {
        vec3 map=textureGrad(tPools,st,dx,dy).rgb;
        shadow=mix(shadow,map,uPools*receiver);
      }
      // The lamp pools in the legacy bake have a strongly clipped gold
      // channel. Estimate the pale body of the stone before re-lighting it.
      float orange=smoothstep(.023,.18,c.r-1.144*c.b);
      float grey=clamp(c.b*1.113+.037,.053,.247);
      vec3 body=mix(c,grey*vec3(.85,.955,1.),orange*.916);
      float value=dot(body,vec3(.223,.648,.129));
      float occluded=smoothstep(.003,.141,value);
      vec3 porcelain=vec3(.229,.286,.414)*(.47+.53*shadow.g);
      vec3 sunlight=vec3(.454,.531,.616)*shadow.r*(.415*upward+1.607*under);
      float flank=.63*(1.-upward);
      vec3 horizon=(.113+.138*under)*flank*vec3(.633,.844,1.);
      vec3 cool=body*(porcelain+sunlight+horizon);
      vec3 mirror=reflect(-v,n);
      float glint=pow(max(.0,dot(moon,mirror)),49.);
      float edge=pow(clamp(.99-dot(n,v),.0,1.),3.);
      vec3 sky=vec3(.465,.698,1.);
      float glaze=.317+.683*occluded;
      cool+=sky*glaze*upward*(.026*edge*shadow.g+.173*glint*shadow.r);
      float spill=dot(glow,vec2(.82,.37))*(.234+.766*shadow.b);
      float warm=spill*(.17+.83*occluded);
      vec3 pools=silkTint*warm/(.817+.782*warm);
      float radial=max(.0,abs(r-30.52)-.92);
      float moonEdge=length(vec2(abs(q.x)-11.96,q.y-32.));
      vec3 silver=sky*exp(-1.29*radial*radial)*(.023+.051*upward)*glaze;
      silver+=sky*exp(-.261*moonEdge*moonEdge)*(.162+.124*upward)*glaze;
      float foot=1.-smoothstep(.016,.08,min(abs(h),abs(h-2.2)));
      vec2 toe=max(vec2(.0),abs(vec2(abs(q.x)-12.,q.y-32.))-vec2(1.16,1.33));
      float stop=smoothstep(.0,.627,length(toe));
      float hold=.28+.72*min(seal,stop);
      vec3 marble=(cool+pools+silver)*mix(1.,hold,foot*upward);
      colour=mix(c,marble,night);
    }
    return colour;
  }

  vec3 terracePaper(vec3 c,vec3 p,vec3 n,vec3 v,vec3 moon,float px) {
    vec2 xy=inBay(p.xz,rayAt(approach));
    float h=xy.y>30. ? 1.83:xy.y>0. ? 1.5695:3.7695;
    float fibre=.5+.5*cos(61.*(p.y-h))*(1.-smoothstep(.012,.066,px));
    float core=exp(-37.*abs(p.y-h)*abs(p.y-h));
    return mix(c,vec3(2.914,1.243,.184)*(.382+.618*core)*(.881+.119*fibre),.743);
  }
  vec3 moonSilver(vec3 c,vec3 p,vec3 n,vec3 v,vec3 moon,float px) {
    return c*vec3(.527,.609,.793);
  }
`;