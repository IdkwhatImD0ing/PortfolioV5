type Shape = { position: Float32Array; color: Uint8Array; index: Uint16Array };

/** Two chipped flags set into the broad top of each suspended boulder.
 * The joint changes hand as it climbs and the surfaces are polished where
 * the route crosses them. Cast against this same mesh offline. */
export function* paveStones(cliff: Shape, stones: readonly (readonly number[])[]) {
  // Each half has at most 10 corners around 5 levels and 2 fan centres.
  const count = cliff.position.length/3 + stones.length*104 + 1_300;
  const position = new Float32Array(3*count), color = new Uint8Array(3*count);
  const index = new Uint16Array(6*count);
  position.set(cliff.position);
  color.set(cliff.color);
  index.set(cliff.index);
  let n = cliff.position.length/3, k = cliff.index.length;
  function face(a: number, b: number, c: number) {
    index[k++] = a;
    index[k++] = b;
    index[k++] = c;
  }

  for (let i=0;i<stones.length;i++) {
    yield;
    const [x, y, z, size] = stones[i];
    const theta = -.64 + .083*i + .62*Math.sin(39*i+5.27);
    const c = Math.cos(theta), s = Math.sin(theta);
    const width = .36+.69*size;
    const split = .27*Math.cos(56.86*i+3.76);
    const slope = .16*Math.sin(85.9*i+9.15);
    const seat = .135 + .036*Math.cos(21.32*i);
    for (const side of [1,-1]) {
      const hue = .5+.5*Math.cos(13*i+42.21*side);
      const edge = (z: number) => split+z*slope+.015*side;
      const inward = .04*Math.sin(i*27.26);
      const boundary = [
        [edge(-.92),-.92], [side*.53,-.87-inward], [side*.88,-.61],
        [side*.967,-.23], [side*(1+inward),.19], [side*.83,.61],
        [side*(.43+inward),.89], [edge(.88),.88], [edge(.14),.14],
      ];
      if (side<0) boundary.reverse();
      const len = boundary.length, cx = .49*side+.5*split;
      function vertex(u: number, h: number, v: number, gain: number) {
        const j = 3*n++;
        position[j] = x+width*(c*u-s*v);
        position[j+1] = y+h+.022*v*slope+.014*side;
        position[j+2] = z+width*(s*u+c*v);
        color[j] = Math.round((119+16*hue)*gain);
        color[j+1] = Math.round((116+8*hue)*gain);
        color[j+2] = Math.round((105-6*hue)*gain);
      }
      const centre = n;
      vertex(cx,seat-.025,0,.92);
      let prev = -1;
      for (const [reach,h,gain] of [
        [.55,seat-.013,.92], [.92,seat,.87], [.99,seat-.037,.74],
        [1,seat-.154,.53], [.95,-.28,.18],
      ]) {
        const start = n;
        for (let j=0;j<len;j++) {
          const [u,v] = boundary[j];
          const next = (j+1)%len;
          const nick = Math.max(0,Math.sin(j*34.1+i*28.13+side*21.3)-.6);
          vertex(cx+(u-cx)*reach,h-nick*.097, v*reach,gain*(1-.35*nick));
          if (prev<0) face(centre,start+next,start+j);
          else {
            face(prev+j,prev+next,start+next);
            face(prev+j,start+next,start+j);
          }
        }
        prev = start;
      }
      const foot = n;
      vertex(cx,-.35,0,.18);
      for (let j=0;j<len;j++) face(foot,prev+j,prev+(j+1)%len);
    }
  }
  const pavement = n;
  // Two long taproots hang almost vertically on the Arena side. Follow
  // their measured axes, braiding them into the roots above and adding
  // younger side roots that turn back toward the hanging mass.
  for (const [x0,y0,z0,dy,jog,sign] of [
    [-9.95,69.938,-445.86,39,.34,1], [-8.47,80.441,-447.91,29,-.22,-1],
  ]) {
    for (let stream=0;stream<9;stream++) {
      yield;
      const main = stream < 3;
      const nodes = main ? 22 : 8, faces = main ? 6 : 4;
      const limb = main ? 0 : 1 + stream*.47;
      const turn = Math.cos(13*stream+sign);
      const base = (main ? 0 : .032*stream+.035);
      const end = main ? 1 : base+.194+.11*turn;
      const phase = sign*.86 + 2.712*stream;
      for (let i=0;i<nodes;i++) {
        const t = i/(nodes-1), u = base+(end-base)*t;
        const r = .135+.34*u;
        const radius = main ? r*(.48+.14*turn) : r*(.067+.41*t);
        const wave = 2.63*Math.sin(7.43*u+turn);
        const a = phase + sign*8*u + .24*wave;
        const spread = r*(.87+.21*wave)+limb*(1-t);
        const x = x0-.31*u + spread*Math.cos(a);
        const z = z0-jog*u + spread*Math.sin(a);
        const h = y0+dy*u-(main ? stream*.61 : stream*1.31*(1-t));
        const start = n;
        for (let j=0;j<faces;j++) {
          const angle = 2*Math.PI*j/faces;
          const lobe = radius*(1+.19*Math.cos(angle*3+t*7+phase));
          const k = n++*3;
          position[k] = x+lobe*Math.cos(angle);
          position[k+1] = h;
          position[k+2] = z+lobe*Math.sin(angle);
          const shade = .88+.17*Math.sin(7.2*j+phase);
          color[k] = 81*shade;
          color[k+1] = (53+14*u)*shade;
          color[k+2] = 33*shade;
          if (i>0) {
            const q = start+(j+1)%faces;
            face(start+j-faces,start+j,q);
            face(start+j-faces,q,q-faces);
          }
        }
      }
    }
  }
  if (n>count || k>index.length) throw Error("Check the size of the floating path bake");
  return { position:position.subarray(0,3*n), color:color.subarray(0,3*n), index:index.subarray(0,k), pavement };
}
