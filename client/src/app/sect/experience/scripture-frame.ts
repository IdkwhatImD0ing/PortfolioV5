import {
  bark, bronze, cedar, cinnabar, darkStone, earth, enamel, gilt, key, lime,
  patina, shoulder, type Storey, upright, walnut,
} from "./scripture-plan";
import type { Timber } from "./scripture-timber";

/** One timber bay, taking the thickness of its corner column into
 * account. The jambs sit on a short masonry bed. Inside the plaster
 * panels the actual opening runs through to the fitted screens. */
export function frame(w: Timber, s: Storey) {
  const { k, z, apse, floor, post, width, window, head } = s;
  w.place(0,floor);
  const r = post;
  const n = w.low ? 8:16;
  w.block(apse,.089,z,2.18*r,.187,2.18*r,darkStone,.69,.021);
  w.turn(apse,0,z,[
    [1.09*r,.18,.62],[1.11*r,.237],[1.01*r,.278,.9],[.91*r,.312,.74],
  ],n,darkStone);
  w.turn(apse,0,z,[
    [.86*r,.296,.55],[.99*r,.37,.72],[r,.58],[.99*r,1.3],[.936*r,head-.32,.91],
    [.916*r,head+.24,.63],
  ],n,upright);
  w.turn(apse,0,z,[[1.005*r,.327],[1.055*r,.351],[1.052*r,.437],[.97*r,.454]],n,patina);
  if (!w.low) {
    w.turn(apse,0,z,[[1.056*r,.41],[1.08*r,.424],[1.046*r,.436]],n,bronze);
    w.turn(apse,0,z,[[.942*r,head-.186],[.987*r,head-.143],[.986*r,head-.075],[.931*r,head-.062]],n,enamel);
  }

  // Recessed jambs against a run of narrow red plaster panels. The
  // darker edges are real vertical rails with their own projection.
  const pane = apse-width-.206;
  for (const sign of [-1,1]) {
    const x = sign*(width+.143+pane*.5);
    w.panel(x,.074,z-.076,pane,head-.048,lime,.92,5,7);
    w.block(x,.149,z,pane,.27,.234,earth,.69,.016);
    w.block(x,.373,z-.027,pane,.12,.294,walnut,.75);
    w.block(x,head-.225,z-.019,pane,.115,.28,cinnabar,.74);
    const near = sign*(width+.076);
    w.block(near,head*.51,z+.054,.196,head*1.038,.402,upright,.94,.011);
    w.link(sign*(width+.026),.186,sign*(width+.026),window+.084,z+.264,.043,.041,cedar,.94);
    w.block(sign*(width-.034),.5*window,z-.104,.087,window,.267,bark,.68);
    if (!w.low) {
      for (const u of [-1,1]) {
        const rail = x+u*.301*pane;
        w.link(rail,.38,rail,head-.214,z-.044,.041,.095,earth,.87);
      }
      w.link(near,.202,near,window,z+.262,.029,.041,earth,1.03);
      w.turn(near,window-.165,z+.261,[[.034,0],[.033,.018],[0,.034]],7,bronze,true);
    }
  }
  w.rail(0,.106,z+.024,2*width+.187,.208,.453,walnut,.79,.024);
  w.panel(0,window-.01,z-.049,2*width,head-window+.066,earth,.57,8,2);
  w.rail(0,window+.06,z+.063,2*width+.51,.15,.471,walnut,.81,.02);
  w.rail(0,window+.148,z+.266,2*width+.71,.065,.244,cedar,.89,.011);
  if (!w.low) {
    w.link(-width-.178,window+.018,width+.178,window+.018,z+.304,.023,.021,bronze,.91);
    w.panel(0,window+.188,z+.042,2*width,.172,key,.93,6);
    for (const side of [-1,1]) for (const j of [0,1]) {
      const x = side*(width-.348-.192*j);
      w.block(x,window+.046,z+.309,.099,.084,.118,patina,.77,.013);
      w.turn(x,window+.046,z+.366,[[.026,0],[.02,.024],[0,.03]],7,bronze,true);
    }
  }
  // The full front architrave lies behind the original title board.
  w.band(head-.135,z+.28,.184,z-.454,earth,.79,6);
  w.band(head+.038,z+.358,.111,z-.19,walnut,.84,8);
  w.band(head+.141,z+.373,.036,z+.201,bronze,.8,8);
  w.band(head+.176,z+.285,.089,z-.17,enamel,.84,8);
  w.band(head+.251,z+.10,s.low-head+.773,z-.4,bark,.56,6);
  if (k) balcony(w,s);
  if (!k) return;

  // Between skirt and balcony the roof disappears into a continuous
  // timber collar. The inner portion of the skirt meets the back wall.
  w.band(-1.079,z+.034,.724,z-.337,bark,.6,6);
  w.band(-.685,z+.174,.179,z-.263,cinnabar,.82,6);
}

function balcony(w: Timber, s: Storey) {
  const { edge, z, k } = s;
  const face = edge-.102, span = face*shoulder;
  w.band(-.392,edge-.13,.118,z-.41,earth,.78,9);
  w.band(-.288,edge-.052,.204,z-.19,cedar,.85,8);
  w.band(-.206,edge-.039,.085,edge-.106,walnut,.81,8);
  w.band(-.094,edge+.02,.084,z-.482,walnut,.93,9);
  w.band(-.109,edge+.042,.033,edge-.06,patina,.93,9);
  w.band(-.019,edge+.007,.024,z-.435,cedar,.95,9);
  const fields = k>3 ? 3:4;
  const pitch = 2*span/fields;
  for (let j=0; j<fields; j++) {
    const x = span-j*pitch, end = x-pitch;
    const mid = .5*(end+x);
    const corner = !j;
    const wide = corner ? .171:.129;
    // Projecting joists below each baluster give the upper walkway
    // enough visible bearing. The outer tip is wrapped in bronze.
    const u = x*.944;
    w.block(u,-.434,edge-.675,.182,.187,1.349,earth,.91,.021);
    w.block(u,-.538,edge-.759,.152,.093,1.104,walnut,.76);
    w.block(u,-.425,edge-.003,.202,.196,.054,patina,.85);
    if (!w.low) {
      w.turn(u,-.425,edge+.022,[[.033,0],[.031,.016],[0,.031]],7,bronze,true);
      w.block(u,-.398,edge-.481,.192,.034,.889,cedar,.89);
      w.block(mid,-.429,edge-.643,.104,.144,1.075,bark,.65);
    }
    w.block(x,.514,face,wide,1.016,wide,upright,.98,.02);
    w.block(x,.123,face,wide*1.18,.204,wide*1.18,cinnabar,.96,.017);
    const cap = .869+(corner ? .163:.122);
    w.block(x,cap-.031,face,1.23*wide,.098,1.23*wide,patina,.9,.022);
    w.turn(x,cap,face,[[wide*.528,0],[wide*.556,.05],[wide*.379,.097],[0,corner ? .19:.137]],
      w.low ? 5:9,corner ? bronze:cedar);

    // Inset screen between rails. The posts are dowelled through the
    // lower plank. A small opening above it keeps the silhouette light.
    const gap = pitch-.153;
    const n = w.low ? 4:7;
    for (let h=1; h<n; h++) {
      const x = mid+(h/n-.5)*gap;
      w.link(x,.296,x,.69,face,.028,.053,h%2 ? earth:walnut,.86);
    }
    if (!w.low) {
      w.rail(mid,.646,face+.009,gap,.043,.099,cedar,.91,.009,false);
      w.rail(mid,.324,face+.009,gap,.034,.107,walnut,.93,.007,false);
    }
    w.rail(mid,.853,face+.029,gap+.038,.117,.193,cinnabar,1.05,.026,false);
    w.rail(mid,.705,face,gap+.031,.063,.128,earth,.94,.014,false);
    w.rail(mid,.236,face,gap+.031,.12,.137,cinnabar,.92,.02,false);
    w.rail(mid,.126,face,gap+.026,.093,.104,walnut,.77,.013,false);
    if (!w.low) {
      w.panel(mid,.181,face+.071,gap-.026,.102,key,.67,3);
      for (const d of [-1,1]) w.link(x+d*wide*.47,.824,x+d*wide*.47,.887,face+.128,.019,.023,gilt,.81);
    }
  }
}
