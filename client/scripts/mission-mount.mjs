/**
 * Fitted to areas/mission.py. Local x/z describe one jade slab, positive d
 * points out from the red wall. The same raised contours cast onto the
 * optical chart and the joinery behind the stone. All metal uses the
 * accounts mesh so the original role targets remain independent.
 */
export const slots=Array.from({length:7},(_,i)=>({
  x:(i<4?i-1.5:i-5)*5.8, z:i<4?5.75:2.84, top:i<4,
}));

// The chamfered mitres surround the existing notched gilder's line.
// The inner arris overlaps the jade by 26 mm and buries in its face.
function rabbet(g,x,z) {
  const ring=(d,r,cut)=>{
    const u=2.6+r,h=1.1+r;
    return [[u-cut,-h],[u,-h+cut],[u,h-cut],[u-cut,h],[-u+cut,h],
      [-u,h-cut],[-u,-h+cut],[-u+cut,-h]].map(([a,b])=>[x+a,-30-d,z+b]);
  };
  const section=[
    [.128,.138,.23], [.401,.138,.23], [.451,.109,.22],
    [.461,.077,.19], [.523,.05,.17], [.532,.012,.16],
    [.459,-.026,.14], [.31,-.026,.14],
  ].map(s=>ring(...s));
  const woods=["sill","lacquer","enamel","sill","cypress","enamel","iron"];
  for(let i=0;i<woods.length;i++) g.ring(woods[i],section.slice(i,i+2),false);
}

// A rolled cloud end with a narrow raised crest. Sweep a pointed
// section instead of laying disconnected strokes over the jade.
function cloud(g,x,z,k,j,path) {
  const sweep=path.map(([a,b,r],i)=>{
    const before=path[Math.max(0,i-1)],after=path[Math.min(i+1,path.length-1)];
    const u=after[0]-before[0],v=after[1]-before[1],l=Math.hypot(u,v);
    const p=(offset,d)=>[x+k*(a+v*r*offset/l),-30-d,z+j*(b-u*r*offset/l)];
    const profile=[p(-.85,.399),p(-1,.471),p(0,.484+r*.77),p(1,.471),p(.85,.399)];
    return k*j>0?profile:profile.reverse();
  });
  g.ring("brass",sweep);
}

function spandrel(g,x,z,k,j) {
  // The longest inscription reaches |x|=2.15. Carry the scroll inward
  // only along the margins, leaving a clear field around both lines.
  cloud(g,x,z,k,j,[
    [2.63,.477,.078],[2.515,.57,.092],[2.456,.724,.098],
    [2.354,.824,.116],[2.24,.848,.084],[2.101,.816,.061],
    [1.998,.824,.046],[1.954,.883,.035],[1.979,.944,.029],
    [2.049,.943,.021],[2.073,.886,.01],
  ]);
  cloud(g,x,z,k,j,[
    [2.342,1.15,.081],[2.316,.988,.108],[2.391,.886,.097],
    [2.421,.724,.062],[2.362,.618,.045],[2.291,.622,.029],
    [2.279,.686,.018],[2.334,.706,.009],
  ]);
  const u=x+k*2.384,b=z+j*.864;
  g.bar("enamel",[u,-30.443,b],[u,-30.568,b],.145,8,.85);
  g.bar("brass",[u,-30.556,b],[u,-30.636,b],.077,8,.58);
}

export function mounting(g) {
  for(const [i,{x,z}] of slots.entries()){
    rabbet(g,x,z);
    for(const k of [-1,1]){
      const a=x+2.063*k;
      // The hangers are retained by the upper strap. The stone's
      // weight bears on a square shoulder let into the lower rail.
      g.box("sill",a,-30.148,z,.318,.254,2.537,.023);
      g.box("enamel",a,-30.338,z-1.294,.479,.501,.124,.018);
      g.box("brass",a,-30.534,z-1.239,.382,.154,.044,.014);
      g.box("lacquer",a,-30.329,z-1.372,.273,.377,.143,.017);
      g.box("iron",a,-30.317,z+1.349,.21,.341,.208,.026);
      g.bar("brass",[a,-30.476,z+1.351],[a,-30.543,z+1.351],.071,8,.72);
      for(const j of [-1,1]) spandrel(g,x,z,k,j);
    }
    // Slim beaded stiles separate the mortises of neighbouring cases.
    for(const k of [-1,1]){
      if(k<0 && i!==0 && i!==4) continue;
      const a=x+k*2.9;
      g.box("sill",a,-30.157,z,.224,.437,2.786,.028);
      g.box("lacquer",a,-30.36,z,.152,.199,2.548,.026);
      g.box("enamel",a,-30.324,z-.99,.28,.377,.201,.036);
      g.box("brass",a,-30.393,z-.927,.296,.297,.044,.012);
    }
  }
}

/** The wall spans 23.8 m between two posts on 25 m centres. A rebated
 * jamb closes the last 18 cm and carries the ends of both tablet rails.
 * The upper slats at the sides hang under small projecting aprons. */
export function jambs(g) {
  for(const side of [-1,1]){
    g.box("cypress",11.983*side,-30.024,4.235,.496,.504,6.055,.042);
    g.box("lacquer",11.894*side,-30.301,4.243,.263,.216,5.975,.032);
    g.box("sill",11.816*side,-30.393,4.239,.146,.113,5.857,.021);
    for(const z of [1.412,4.369,7.121]) {
      g.box("enamel",11.967*side,-30.248,z,.502,.543,.283,.04);
      g.box("brass",11.966*side,-30.454,z+.098,.541,.204,.037);
      g.bar("brass",[11.916*side,-30.492,z],[11.916*side,-30.596,z],.076,8,.72);
    }
    const centre=side*10.268;
    g.box("sill",centre,-30.122,4.04,2.999,.613,.254,.041);
    g.box("lacquer",centre,-30.352,4.121,3.099,.472,.12,.024);
    g.box("enamel",centre,-30.413,4.066,2.975,.159,.139,.014);
    g.box("brass",centre,-30.456,4.023,2.955,.109,.025);
    for(const k of [-1,1]){
      const x=centre+k*1.191;
      g.box("cypress",x,-30.263,3.813,.327,.396,.309,.026);
      g.box("enamel",x,-30.367,3.956,.622,.333,.144,.017);
      g.bar("sill",[x,-30.227,3.512],[x,-30.526,4.06],.107,6,1.12);
      g.bar("brass",[x,-30.495,3.955],[x,-30.611,3.955],.083,8,.77);
    }
    // The occupied hooks are measured from the two actual lower cells.
    // The innermost hook is under the central stile, leave it untouched.
    const rows=side<0 ? [[0,1,2,3,4,5],[0,1,4,5,6]] : [[0,2,3,4,5,6],[0,1,2,3,5,6]];
    for(const [j,occupied] of rows.entries()){
      const h=3.32-1.15*j;
      g.box("lacquer",centre,-30.177,h,2.918,.186,.116,.019);
      g.box("sill",centre,-30.254,h-.048,2.95,.087,.054);
      for(const i of occupied){
        const x=side*(11.45-.385*i);
        const oak=(i+j+(side+1))%3===1 ? "floor" : "cypress";
        g.box(oak,x,-30.152,h-.49,.235,.066,.531,.022);
        g.bar("cord",[x,-30.258,h],[x,-30.194,h-.31],.029,5,.87);
        g.bar("brass",[x,-30.228,h],[x,-30.322,h],.051,6,.78);
        g.box("brocade",x,-30.183,h-.693,.198,.039,.062);
      }
    }
  }
}
