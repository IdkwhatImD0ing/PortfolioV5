import { Workshop, tau, type Pigment } from "./footgate-shop";

// Radial course, elevation, ambient occlusion. Keep the original three
// stair openings clear, including both returns behind the end drums.
type Course = [number,number,number];
const stone: Pigment = [67,77,84,3];

function profile(
  s: Workshop, n: number, gap: number, rows: Course[],
) {
  let last = 0;
  for (let j=0;j<rows.length;j++) {
    const [r,y,light]=rows[j];
    const previous=rows[j-1] ?? rows[j], next=rows[j+1] ?? rows[j];
    const rise=next[1]-previous[1], run=previous[0]-next[0];
    let first=0;
    for (let i=0;i<=n;i++) {
      const a=gap+(tau-2*gap)*i/n;
      const x=Math.sin(a), z=Math.cos(a);
      const k=s.point(x*r,y,z*r,x*rise,run,z*rise,stone,light);
      if (!i) first=k;
      if (j && i) s.quad(last+i-1,last+i,k,k-1);
    }
    last=first;
  }
}

export function* moonSkirt(low: boolean) {
  const s=new Workshop(low,low?4100:6000,low?7450:12400);
  // The terrace body recedes 45 cm below the paving. The lower course
  // carries its load back to the cliff under the railing.
  profile(s,low ? 128:192,Math.asin(3.36/39),[
    [38.462,-2.21,.28],[39.022,-1.956,.51],[39.09,-1.84,.64],
    [39.075,-1.749,.86],[38.881,-1.661,.41],[38.858,-1.558,.58],
    [38.861,-1.049,.323],[38.937,-.982,.49],[39.01,-.918,.73],
    [39.012,-.784,.96],[38.896,-.732,.39],[38.942,-.651,.63],
    [39.046,-.563,.75],[39.073,-.348,.85],[38.998,-.252,1.],
  ]);
  yield;
  for (const [r,height,half] of [[24,1,4.78],[14,1.2,3.77]]) {
    const h = r===24 ? 0:1;
    const rows: Course[] = [
      [.063,.091,.62],[.168,.16,.97],[.158,.213,.83],[.08,.281,.66],
      [.071,.327,.78],[.072,.646,.54],[.124,.703,.83],[.116,.76,.62],
      [.184,.804,.75],[.184,.877,1.],[.035,.936,.58],
    ];
    profile(s,low ? 72:112,Math.asin(half/r),rows.map(([x,y,k])=>[x+r,h+y*height,k]));
    yield;
  }
  return s.finish();
}