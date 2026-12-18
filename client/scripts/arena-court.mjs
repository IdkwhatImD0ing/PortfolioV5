/**
 * Turned threshold, paved field, cast gutters and the forty fan sockets.
 * Keep the stone bed and the actual relief (including 3D lettering and
 * all four seat plaques) intact. The bevels and the setting sit below
 * the writing. Dimensions follow _build_platform in areas/arena.py.
 */
import { ARENA_HANGS } from "../src/lib/sect/idle.ts";
import { writeCastings } from "./forge-pack.mjs";

let seed=8281731;
const rand=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
const position=[], index=[], record=[], info=[];
const tau=Math.PI*2;
const byte=x=>Math.max(0,Math.min(255,Math.round(x*255)));
const dir=(x,y,z)=>{const inv=1/Math.max(.0001,Math.hypot(x,y,z));return [x*inv,y*inv,z*inv];};
function vert(point,n,finish,open,variation,polish=0,stain=0) {
  const j=position.length/3;
  position.push(...point);
  record.push(...n.map(u=>byte(.5+.5*u)),finish);
  info.push(byte(open),byte(variation),byte(polish),byte(stain));
  return j;
}
function quad(a,b,c,d) {index.push(a,b,c,a,c,d);}
const face=(a,b,c)=>index.push(a,b,c);
function course(lo,hi,count,phase,mat,level=0,n=2){
  const pitch=tau/count;
  for(let j=0;j<count;j++){
    const theta=(j+phase)*pitch;
    const tone=rand(),taint=rand(),polish=rand();
    const rough=mat===0||mat===1||mat===5;
    const gap=rough?.033+.012*rand():.017;
    const rim=rough?.016:.012;
    const high=level+(rough?.019+rand()*.008:.015+rand()*.002);
    const walk=rough?.008*(rand()-.5):0;
    function row(side,top){
      const rr=side>0?hi:lo;
      const r=top?rr-side*gap:rr+side*.003;
      const points=[];
      for(let i=0;i<=n;i++){
        const u=i/n-.5;
        const t=theta+u*(pitch-(top?2*gap:-.005)/r);
        const s=Math.sin(t),c=Math.cos(t), h=top?high+(u+side*.28)*walk:high-rim;
        const near=i===0?-1:i===n?1:0;
        const normal=top?dir(.023*s*side,1.,.023*c*side):dir(side*s+near*c,1.03,side*c-near*s);
        points.push(vert([r*s,h,r*c],normal,mat,top?1:rough?.21:.27,tone,polish,taint));
      }
      return points;
    }
    const a=row(-1,false),b=row(-1,true),c=row(1,true),d=row(1,false);
    for(let i=0;i<n;i++){
      quad(a[i],b[i],b[i+1],a[i+1]);
      quad(b[i],c[i],c[i+1],b[i+1]);
      quad(c[i],d[i],d[i+1],c[i+1]);
    }
    quad(a[0],d[0],c[0],b[0]);quad(a[n],b[n],c[n],d[n]);
  }
}
// A continuously cut pair of fish, the eyes and welded edge of
// the inlay use the same common surface, without coincident depth.
const axis=vert([0,.357,0],[0,1,0],6,1,.5);
for (let i=0;i<=192;i++) {
  const a=tau*i/192;
  const j=vert([7.417*Math.sin(a),.357,7.417*Math.cos(a)],[0,1,0],6,1,.5);
  if(i)face(axis,j-1,j);
}
course(7.4,8.21,32,.5,3,.316,6);
course(8.21,8.6,48,0,1,.149,4);
course(8.59,13.2,32,.5,2,0,6);
course(13.2,13.8,64,0,3,0,3);
// Inset blocks fan out from the practice circle. Different laying
// lengths between panels avoid rows of mortar running through joints.
course(13.8,14.29,64,.5,1);
const fields=[14.29,15.43,16.46,17.56,18.68,19.76,20.86,21.92,23.03,24.12,25.19,26.00];
for(let i=0;i<fields.length-1;i++){
  const n=64+Math.floor(i/3)*8;
  course(fields[i],fields[i+1],n,(i%2)*.5,0);
}
course(26,26.4,96,0,1);
course(26.4,27.8,96,.5,4,0,2);
course(27.8,28.19,96,0,1);
course(28.19,29.47,96,.5,0);
course(29.47,30,112,0,1);
course(30,30.4,112,.5,1,-.175);
course(30.4,31.43,112,0,5,-.35);
course(31.43,32.92,112,.5,5,-.35);
course(32.92,33.63,112,0,5,-.35);
course(33.63,34,112,.5,1,-.35);

// Square bed stone, lipped bronze heel ferrule, four taper pins
// through the two existing cheeks and a collar at the head of the post.
for(const hang of ARENA_HANGS){
  const [nx,nz]=hang.out, reach=.75+.6*hang.width;
  const x=hang.hook[0]-nx*reach+35,z=hang.hook[2]-nz*reach+485;
  const tone=rand();
  function round(profile,mat,sides=12,square=false) {
    const n=position.length/3;
    for(let j=0;j<profile.length;j++){
      const [height,w,ao,lip]=profile[j];
      const prev=profile[Math.max(0,j-1)],next=profile[Math.min(j+1,profile.length-1)];
      const v=dir(next[0]-prev[0],prev[1]-next[1],0);
      for(let i=0;i<sides;i++){
        const angle=tau*(i+(square?.5:0))/sides;
        const sn=Math.sin(angle),cs=Math.cos(angle),dx=nx*sn-nz*cs,dz=nz*sn+nx*cs;
        const r=w*(square?Math.SQRT2:1);
        vert([x+r*dx,height-.35,z+r*dz],[dx*v[0],v[1],dz*v[0]],mat,ao,tone,lip);
        if(j){
          const a=n+j*sides+i,b=n+j*sides+(i+1)%sides;
          quad(a-sides,b-sides,b,a);
        }
      }
    }
  }
  round([[.016,.55,.23,0],[.046,.54,.78,0],[.062,.497,.91,0],[.062,.36,.6,0],
    [.088,.354,.64,0],[.119,.331,1,0],[.128,.306,.62,0]],7,4,true);
  round([[.119,.32,.36,0],[.156,.316,.87,1],[.182,.291,.81,0],[.182,.138,.37,0]],8,8);
  round([[.72,.086,.6,0],[.76,.125,.87,0],[.797,.124,1,1],[.828,.111,.88,0],
    [1.08,.092,.72,0],[1.109,.115,.89,1],[1.148,.098,1,1],[1.169,.069,.86,0]],8);
  for(const side of [-1,1])for(const y of [.31,.557]){
    const first=position.length/3;
    for(let i=0;i<8;i++){
      const a=i*tau/8,tx=nx*Math.cos(a),tz=nz*Math.cos(a);
      vert([x-.194*side*nz+.061*tx,y-.35+.061*Math.sin(a),z+.194*side*nx+.061*tz],
        dir(tx-.33*side*nz,Math.sin(a),tz+.33*side*nx),8,.56,tone,.12);
    }
    const head=vert([x-.241*side*nz,y-.35,z+.241*side*nx],[-nz*side,0,nx*side],8,1,tone,1);
    for(let i=0;i<8;i++)face(head,first+i,first+(i+1)%8);
  }
}
await writeCastings(process.argv[2]||new URL("../public/sect/fx/arena-court.glb.gz",import.meta.url),[{
  position,index,record,info, labelsName:"_STONE",infoName:"_WEAR", name:"duel", origin:[-35,120,-485],
  spin:[0,0,0,1],scale:34.1,extra:{posts:ARENA_HANGS.length},
}]);
