import type { Paint } from "./gate-screen-geometry";
import {
  azurite, brass, bronze, cinnabar, ink, leaf, madder, malachite, nacre,
  pearl, pine, type SteleCarver, type XY, verdigris,
} from "./steles-carving";

const ivory: Paint = [203,190,155,0,113,1];
const down: Paint = [126,134,118,0,135];
const charcoal: Paint = [9,12,13,0,98];
const coral: Paint = [240,13,4,0,86];
const blossom: Paint = [189,71,56,0,142];
const bark: Paint = [69,38,14,0,154];
const boleLine: Paint = [36,15,4,0,136];
type Stroke = [number,number,number];
const centre=17.52;

/**
 * Two red-crowned cranes, one settling and the other lifting. In flight
 * the neck stays extended, black secondaries show under the inner wing,
 * the outer primaries and short tail are white, and both legs trail.
 * Cut from the back wing forward so the shoulder covers the quills.
 */
export function crane(w:SteleCarver, descending:boolean) {
  w.sign=descending ? -1 : 1;
  const k=descending ? -.94 : 1;
  const y=(x:number,h:number)=>centre+(descending ? .046 : -.052)+h*k+
    (x+3.23)*(descending ? -.064 : .024);
  const quill=(col:Paint,z:number,x:number,h:number,u:number,b:number,r:number,bow:number,height:number)=>
    w.blade(col,z,x,y(x,h),u,y(u,b),r,k*bow,height,true);
  const arc=(col:Paint,z:number,d:number,path:Stroke[],fine=false)=>
    w.reed(col,z,d,path.map(([x,h,r])=>[x,y(x,h),r]),fine);

  // Far wing. The right bird has already folded this wrist back.
  const wing=descending ? .61 : .94;
  for(let i=0;i<7;i++) {
    const t=i/6;
    quill(i<3 ? charcoal : down,.232+i*.003,-2.96-t*.56,-.04,-3.7-.79*t,
      (-.72-.13*t-.064*Math.sin(i*1.31))*wing,.102,.06,.064);
  }
  arc(down,.265,.41,[[-2.83,-.03,.061],[-3.23,-.24*wing,.143],[-3.78,-.57*wing,.077],[-4.29,-.72*wing,.016]]);

  // The legs and the line between the toes just clear the lower cloud.
  for(let j=0;j<2;j++) {
    const lift=j*.102, offset=j*.105;
    const x=-5.47+offset,h=-.26+lift+.044*(descending ? 1 : 0);
    const path:Stroke[]=[[-3.57,-.08+lift,.047],[-4.35,-.15+lift,.032],[x,h,.023]];
    arc(bronze,.239,.91,path,true);
    arc(charcoal,.258,.74,path.map(([u,v,r])=>[u,v,r*.65]),true);
    arc(brass,.252,1,[[x+.021,h,.023],[x-.094,h-.018,.027],[x-.29,h-.045-j*.046,.008]],true);
    if(!w.low) arc(bronze,.246,1,[[x-.044,h-.01,.021],[x-.28,h+.026,.005]],true);
  }
  for(let i=0;i<5;i++)
    quill(i<2 ? down : pearl,.26+.006*i,-3.45,-.06,-4.21-.073*Math.sin(i*.87),-.113+i*.064,.066,.016,.048);

  // Keep both crowns upright when the second bird banks down. The white
  // line follows the upper neck, with the black throat tapering into the
  // breast below. The dark end is buried in the shoulder.
  const dip=descending ? -.087 : .062;
  const head=-1.648+(descending ? -.16 : 0), h=.174+dip;
  arc(ink,.294,.83,[[-3.037,-.053,.069],[-2.765,.001,.131],[-2.59,.033,.096],[-2.15,.067+dip,.076],[head,h,.09]]);
  arc(pearl,.336,.74,[[-2.813,.001+.087*k,.05],[-2.54,.032+.061*k,.038],[-2.13,.067+dip+.055*k,.032],[head-.035,h+.077*k,.044]]);
  const hy=y(head,h);
  w.bead(charcoal,head,hy,.31,.176,.116,.102);
  w.bead(coral,head-.014,hy+.087,.362,.117,.056,.063);
  w.bead(leaf,head+.05,hy+.012,.41,.031,.032,.018,true);
  if(!w.low) w.bead(ink,head+.054,hy+.012,.424,.014,.017,.009,true);
  arc(brass,.346,.62,[[head+.102,h,.065],[head+.289,h+.026,.042],[head+.645,h+.075,.006]],true);
  if(!w.low) arc(boleLine,.374,.61,[[head+.148,h-.004,.013],[head+.587,h+.062,.005]],true);

  // Breast, belly and coverts. The broad flight feathers fan from a
  // common wrist, but the two wings have different extension and pitch.
  arc(ivory,.298,.51,[[-4.009,.018,.047],[-3.625,-.017,.164],[-3.138,-.019,.239],[-2.826,-.023,.186],[-2.616,.033,.031]]);
  for(let i=0;i<8;i++) {
    const t=i/7;
    quill(i%3===1 ? ink : charcoal,.285+.003*i,-2.963-.56*t,.144+.31*t,-3.63-.883*t,
      .127+.139*t,.12,.102,.088);
  }
  const elbow=descending ? -3.81 : -3.61;
  const spread=descending ? 1.16 : 1;
  for(let i=0;i<9;i++) {
    const t=i/8;
    const tip=elbow-spread*(.747+.897*t-.198*t*t);
    quill(i<2 ? down : i%3===1 ? pearl : ivory,.31+i*.002,elbow+.185,.51,tip,
      .239+.765*t+.036*Math.sin(i*1.63),.092,.079-.115*t,.058);
  }
  arc(pearl,.342,.46,[[-2.881,.053,.107],[-3.186,.238,.203],[elbow,.541,.172],[elbow-.57,.671,.094],[elbow-1.106,.842,.019]]);
  for(let i=0;i<8;i++) {
    const t=i/7;
    quill(i%3===0 ? down : ivory,.348+.003*i,-2.94-.731*t,.154+.431*t,-3.406-.913*t,
      .032+.367*t,.085,-.029,.067);
  }
  quill(ivory,.383,-2.718,.022,elbow-.351,.665,.104,-.093,.059);
  if(!w.low) {
    for(let j=0;j<4;j++)
      quill(j===3 ? down : pearl,.397,-2.946,-.048+.064*j,-3.559,-.153+.087*j,.052,-.047,.032);
  }
  w.sign=1;
}

// Two concentric rows of repoussé lotus petals. A warm carnelian on
// arrival and a pale moonstone toward the court give the same setting
// different centres on either side.
export function sunMoon(w:SteleCarver) {
  const front=w.side>0;
  w.turn(0,centre,[
    [.775,.218,madder,.38],[.77,.29,bronze,.62],[.743,.324,leaf,1],
    [.717,.338,brass,.91],[.69,.298,malachite,.68],[.579,.269,pine,.86],
    [.501,.307,bronze,.73],[.481,.333,leaf,.98],[.457,.304,azurite,.67],
    [.182,.339,brass,.97],
  ]);
  for(let j=0;j<12;j++) {
    const a=j*Math.PI/6,dx=Math.cos(a),dy=Math.sin(a);
    w.blade(j%2===0 ? brass : leaf,.311,dx*.17,centre+dy*.17,dx*.49,centre+dy*.49,.085,.022,.086);
    if(!w.low || front) {
      const b=a+Math.PI/12;
      w.blade(front ? verdigris : nacre,.277,.475*Math.cos(b),centre+.475*Math.sin(b),
        .696*Math.cos(b),centre+.696*Math.sin(b),.095,0,.067);
    }
    if(!w.low) w.stud(brass,dx*.6,centre+dy*.6,.304,.038);
  }
  w.bead(leaf,0,centre,.345,.237,.237,.129);
  w.bead(front ? cinnabar : nacre,0,centre,.419,.175,.175,.114);
}

// A small flight of swallows on the moon-facing side. The short tawny
// throat, long primaries and forked tail distinguish these silhouettes
// from those of the much larger white cranes on the way in.
function migratingBirds(w:SteleCarver,side:number) {
  const swallow=(x:number,h:number,size:number,angle:number,bank:number)=>{
    const c=Math.cos(angle)*size,s=Math.sin(angle)*size;
    const p=(u:number,v:number):XY=>[x+c*u-s*v,centre+h+s*u+c*v];
    const cut=(col:Paint,z:number,u:number,v:number,a:number,b:number,r:number,k:number)=>{
      const from=p(u,v),to=p(a,b);
      w.blade(col,z,from[0],from[1],to[0],to[1],r*size,k*size,Math.min(.084,r*.8)*size);
    };
    cut(verdigris,.225,.072,0,-.642,-.637*bank,.132,.18);
    cut(nacre,.226,-.126,.03,-.924,.217,.06,.066);
    cut(nacre,.226,-.126,-.03,-.887,-.186,.054,-.052);
    cut(pearl,.243,-.443,0,.301,-.016,.128,-.027);
    cut(nacre,.268,.075,.011,-.697,.778,.135,-.224);
    cut(azurite,.298,.086,.023,-.672,.755,.082,-.25);
    if(!w.low && size>.61) {
      cut(verdigris,.289,-.044,-.006,-.549,.537,.075,-.127);
      cut(brass,.31,.174,-.003,-.381,.487,.026,-.122);
    }
    const head=p(.221,.043);
    w.stud(cinnabar,...p(.219,-.046),.316,.068*size);
    w.bead(ink,...head,.289,.127*size,.104*size,.098*size,true);
    cut(brass,.287,.28,.086,.494,.062,.047,.0);
    if(!w.low) w.stud(leaf,...p(.253,.081),.289+size*.091,.021*size);
  };
  swallow(-3.223,.02*side,1.036,.103*side,side>0 ? .79 : 1);
  swallow(-5.161,.068*side,.556,-.215*side,.62);
  if(side>0) swallow(-1.732,-.114,.472,.216,.72);
}

// Lobed cloud tails lie close to the back of the panel. Keep most of
// the negative space in front of the beaks and under the outstretched wing.
export function clouds(w:SteleCarver) {
  const front=w.side===1;
  for(const s of [-1,1]) {
    w.sign=s;
    const k=s>0 ? -1 : 1;
    const stroke=(col:Paint,x:number,y:number,scale:number,points:XY[],r=.029)=>
      w.scroll(col,.225,r,points.map(([u,v])=>[x+scale*u,centre+k*(y+scale*v)]));
    const scroll:XY[]=[[0,0],[.78,.031],[1.06,.078],[1.22,.205],[1.33,.252],[1.46,.238],
      [1.535,.343],[1.662,.391],[1.797,.368],[1.849,.313],[1.885,.218],
      [1.971,.247],[2.114,.235],[2.176,.153],[2.161,.071],[2.08,.006],[1.954,.003],
      [1.895,.061],[1.939,.126],[2.014,.119]];
    stroke(verdigris,-6.574,.596,.956,scroll,.039);
    stroke(bronze,-6.563,.513,1,[[0,0],[.643,.016],[1.03,.053],[1.397,.122],[1.516,.195],
      [1.588,.271],[1.696,.304],[1.75,.243],[1.716,.185],[1.65,.195]]);
    stroke(brass,-2.787,.586,.76,scroll,.03);
    stroke(malachite,-6.501,-.435,.604,scroll,.027);
    stroke(verdigris,-2.929,-.88,.91,scroll,.032);
    if(!front) migratingBirds(w,k);
  }
  w.sign=1;
}

function plum(w:SteleCarver,x:number,y:number,r:number,angle:number,white:boolean) {
  for(let i=0;i<5;i++) {
    const a=angle+i*Math.PI*.4, h=r*(.98+.072*Math.sin(i*3.67+angle));
    w.blade(white ? pearl : blossom,.361,x-.08*r*Math.cos(a),y-.08*r*Math.sin(a),
      x+h*Math.cos(a),y+h*Math.sin(a),.417*r,.063*r,.29*r,true);
  }
  w.stud(leaf,x,y,.389,r*.209);
  if(!w.low && r>.157) {
    for(let i=0;i<5;i++) {
      const a=angle+.279+i*Math.PI*.4;
      w.stud(brass,x+.397*r*Math.cos(a),y+.397*r*Math.sin(a),.407,r*.083);
    }
  }
}

/** An older, crooked branch on the west, a younger one on the east.
 * Keep the stems above the original cracked ice on the arriving face. */
export function plumBranch(w:SteleCarver,east:boolean) {
  w.sign=east ? 1 : -1;
  const x=11.1735, y=13.2;
  const trunk:Stroke[]=east
    ? [[2.99,-.51,.139],[2.39,-.369,.131],[1.89,-.416,.112],[1.16,-.258,.091],
      [.816,-.032,.094],[.484,.026,.071],[-.14,.25,.059],[-.627,.251,.039],[-1.18,.466,.014]]
    : [[2.98,.34,.119],[2.23,.079,.105],[1.782,.128,.101],[1.28,-.158,.098],
      [.849,-.098,.079],[.344,-.157,.064],[-.062,-.06,.041],[-.591,-.229,.031],[-1.35,-.178,.013]];
  const fork:Stroke[][]=east ? [
    [[1.919,-.4,.074],[1.72,-.06,.061],[1.316,.174,.04],[1.236,.52,.012]],
    [[1.658,-.01,.041],[1.917,.205,.037],[2.413,.29,.014]],
    [[1.092,-.196,.052],[.49,-.241,.047],[.253,-.389,.028],[-.364,-.47,.011]],
    [[.502,.019,.039],[.412,.291,.026],[.084,.487,.01]],
    [[-2.98,-.357,.059],[-2.449,-.146,.048],[-2.24,.067,.042],[-1.836,.115,.027],[-1.357,.001,.009]],
    [[-2.449,-.146,.033],[-2.025,-.202,.021],[-1.749,-.442,.009]],
  ] : [
    [[2.265,.088,.074],[2.042,-.181,.051],[1.459,-.431,.023],[1.016,-.41,.01]],
    [[1.297,-.125,.05],[.964,.231,.046],[.512,.425,.013]],
    [[.961,.209,.041],[.516,.169,.034],[.019,.371,.019],[-.524,.394,.009]],
    [[.333,-.147,.036],[.11,-.389,.031],[-.329,-.469,.012]],
    [[-2.985,-.159,.071],[-2.469,-.232,.055],[-2.163,.051,.044],[-1.663,.185,.027],[-1.262,.489,.011]],
    [[-2.189,.056,.042],[-2.311,.392,.029],[-2.631,.477,.009]],
  ];
  for(const path of [trunk,...fork]) {
    w.reed(bark,.31,.73,path.map(([u,v,r])=>[x+u,y+v,r]),true);
    if(!w.low || path===trunk) {
      w.reed(bronze,.353,.91,path.map(([u,v,r])=>[x+u,y+v+r*.54,r*.23]),true);
    }
  }
  const buds:Stroke[]=east ? [[2.39,.289,.199],[1.944,.224,.11],[1.263,.427,.153],[.742,-.154,.129],
    [.208,-.368,.218],[.194,.417,.127],[-.369,.223,.189],[-.903,.352,.113],[-1.789,.098,.17],
    [-2.203,.053,.131],[-2.558,-.24,.166],[-1.808,-.426,.107]]
    : [[2.353,.148,.191],[1.786,-.273,.163],[1.106,-.398,.116],[1.046,.192,.187],[.402,.371,.13],
      [.027,-.383,.16],[-.21,.389,.12],[-.709,-.209,.218],[-1.515,.288,.159],
      [-1.959,.101,.103],[-2.486,.403,.134],[-2.441,-.213,.197]];
  buds.forEach(([u,v,r],i)=>{
    const rise=v<0 ? 1 : -1;
    w.blade(malachite,.308,x+u,y+v,x+u-.287,y+v+rise*.153,.074,.046,.054);
    if(!w.low && r>.137) {
      const a=x+u+Math.cos(i*3.34)*.229, b=y+v+rise*.221;
      w.blade(verdigris,.309,x+u,y+v,a,b,.066,.019,.063);
      w.bead(i%3 ? blossom : pearl,a,b,.349,.057,.073,.044,true);
    }
    if(w.low && r<.149) w.bead(blossom,x+u,y+v,.36,r*.57,r*.57,r*.43,true);
    else plum(w,x+u,y+v,r,i*1.782,east ? i%3!==0 : i%4===1);
  });
  w.sign=1;
}

// Ginkgo in autumn on the reverse wings. A central cleft and alternating
// shallow flutes catch the light on each fan. The two sprays grow from
// opposite ends of their housings and have different pitches.
export function ginkgo(w:SteleCarver,x:number,east:boolean) {
  const y=13.2;
  const stem:XY[]=[[-2.947,-.357],[-2.257,-.211],[-1.731,.013],[-1.232,-.033],
    [-.57,.141],[.023,.092],[.625,.154],[1.213,-.02],[1.903,-.051],[2.831,.278]];
  w.scroll(bronze,.224,.051,stem.map(([u,v])=>[x+u,y+v]));
  const fan=(index:number,u:number,v:number,angle:number,size:number,col:Paint)=>{
    const [a,b]=stem[index];
    w.blade(brass,.228,x+a,y+b,x+u,y+v,.023,.019,.034);
    const base=w.point(x+u,y+v,.233,0,0,1,col,.77);
    const n=w.low ? 6 : 10;
    for(let i=0;i<=n;i++) {
      const t=2*i/n-1;
      const phi=angle+t*.964+(east ? -.106 : .083)*Math.cos(index*3.1);
      const dx=Math.cos(phi),dy=Math.sin(phi);
      const r=size*(1-.172*Math.exp(-55*t*t)+.028*Math.sin(i*2.34));
      const fold=i%2 ? 1 : -1;
      const vertex=(f:number,z:number,depth:number,ao:number,nx:number)=>
        w.point(x+u+r*f*dx,y+v+r*f*dy,z,nx*dx-depth*dy,nx*dy+depth*dx,1,col,ao);
      const s=vertex(.61,.294+.009*fold,.45*fold,.91,-.22);
      vertex(1,.258+.015*fold,.37*fold,.88,.57);
      vertex(1.008,.215,.0,.62,3.67);
      if(i) {
        w.tri(base,s-3,s);
        w.quad(s-3,s-2,s+1,s);
        w.quad(s-2,s-1,s+2,s+1);
      }
    }
  };
  fan(1,-2.164,.027,1.908,.448,east ? brass : verdigris);
  fan(2,-1.71,-.213,-1.811,.318,malachite);
  fan(3,-1.169,.107,1.112,.408,east ? nacre : brass);
  fan(4,-.692,-.171,-1.066,.394,brass);
  fan(5,.048,.233,1.523,.321,verdigris);
  fan(6,.626,-.094,-1.981,.427,east ? brass : nacre);
  fan(7,1.284,.124,1.413,.426,brass);
  fan(8,1.978,-.133,-1.049,.416,east ? malachite : brass);
  if(!w.low) {
    for(const [u,v] of [[-1.359,-.126],[-1.263,-.163],[1.751,.062],[1.653,.119]])
      w.stud(leaf,x+u,y+v,.258,.062);
  }
}
