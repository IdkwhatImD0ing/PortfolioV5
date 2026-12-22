// Primitive surfaces are shared at seams in the packer. Only broad faces
// need chamfer runs, and the flashings stand proud of the underlying wall.
export class Shop {
  positions=[];
  faces=[];
  constructor(label) { this.label=label; this.axes(0,0,0); }
  axes(x,y,yaw) { this.x=x; this.y=y; this.c=Math.cos(yaw); this.s=Math.sin(yaw); }
  at(x,y) { return [this.x+this.c*x-this.s*y,this.y+this.s*x+this.c*y]; }
  point([x,y,z]) {
    this.positions.push([...this.at(x,y),z]);
    return this.positions.length-1;
  }
  patch(s,p) {
    const indices=p.map(q=>this.point(q));
    for(let i=2;i<indices.length;i++) this.faces.push([s,indices[0],indices[i-1],indices[i]]);
  }
  ring(s,loops,closed=true) {
    const n=loops[0].length;
    const rings=loops.map(loop=>loop.map(q=>this.point(q)));
    for(let i=1;i<rings.length;i++) {
      const a=rings[i-1],b=rings[i];
      for(let j=0;j<n;j++) {
        const k=(j+1)%n;
        this.faces.push([s,a[j],a[k],b[k]],[s,a[j],b[k],b[j]]);
      }
    }
    if (closed) {
      const a=rings[0], b=rings.at(-1);
      for(let j=2;j<n;j++) this.faces.push([s,a[0],a[j],a[j-1]],[s,b[0],b[j-1],b[j]]);
    }
  }
  box(s,x,y,z,w,d,h,ch=0) {
    const layer=(a,b,k)=>[[x-a,y-b,k],[x+a,y-b,k],[x+a,y+b,k],[x-a,y+b,k]];
    const a=w/2,b=d/2,l=z-h/2,r=z+h/2,k=Math.min(a*.85,b*.85,h*.4,ch);
    this.ring(s,k>0 ? [layer(a-k,b-k,l),layer(a,b,l+k),layer(a,b,r-k),layer(a-k,b-k,r)] :
      [layer(a,b,l),layer(a,b,r)]);
  }
  vessel(s,x,y,pairs,n=12) {
    this.ring(s,pairs.map(([r,z])=>Array.from({length:n},(_,j)=>{
      const a=j*2*Math.PI/n;
      return [x+Math.cos(a)*r,y+Math.sin(a)*r,z];
    })));
  }
  bar(s,p,q,r,n=6,k=1) {
    const [x,y,z]=q.map((v,i)=>v-p[i]);
    const d=Math.hypot(x,y,z),a=Math.atan2(y,x);
    const axis=[-Math.sin(a),Math.cos(a),0],b=[-Math.cos(a)*z/d,-Math.sin(a)*z/d,Math.hypot(x,y)/d];
    const layer=(pt,w)=>Array.from({length:n},(_,i)=>{
      const phi=(i+.5)*2*Math.PI/n;
      return pt.map((v,j)=>v+w*(Math.cos(phi)*axis[j]+Math.sin(phi)*b[j]));
    });
    this.ring(s,[layer(p,r),layer(q,r*k)]);
  }
  // Face toward -y, also used inside the doorway. Lattice coverage and
  // the projected shadow of the fine sticks are integrated in the shader.
  panel(s,x,y,z,w,h) {
    this.patch(s,[[x-w/2,y,z-h/2],[x+w/2,y,z-h/2],[x+w/2,y,z+h/2],[x-w/2,y,z+h/2]]);
  }
}

export function frame(g,x,y,z,w,h,r,d,mat) {
  for(const k of [-1,1]) {
    g.box(mat,x+k*(w-r)*.5,y,z,r,d,h);
    g.box(mat,x,y,z+k*(h-r)*.5,w-2*r,d,r);
  }
}
