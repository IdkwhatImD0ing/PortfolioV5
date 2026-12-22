export const JEWEL_GGX = /* glsl */ `
// Smith visibility and a GGX lobe with a finite shape at subpixel size.
float jewelHighlight(vec3 n, vec3 v, vec3 l, float a2) {
  vec3 h=normalize(v+l+vec3(0.,1.e-6,0.));
  float nv=max(.012,dot(n,v)), nl=max(.0,dot(n,l));
  float nh=clamp(dot(n,h),.0,1.);
  float f=nh*nh*(a2-1.)+1.;
  float g=nl*sqrt(nv*nv*(1.-a2)+a2)+nv*sqrt(nl*nl*(1.-a2)+a2);
  return .159155*a2*nl/max(1.e-9,f*f*g);
}
`;
