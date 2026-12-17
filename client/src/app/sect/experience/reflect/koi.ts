import type { IUniform, Mesh, Object3D } from "three";
import { getNoiseTexture } from "../materials";
import { pondBank } from "./bank";

// The baked Koi Pool atlas shares a material with the stones and the fish.
// Its water plane has black bands. Only replace that level surface. Reflect
// the near waterfall in the local frame of the cleft. Turbulence near the
// point of impact is much steeper than the wind across the Still Pond.
const KOI = /* glsl */ `
{
  vec3 normal = cross( dFdx( vPool ), dFdy( vPool ) );
  if ( abs( vPool.y - 249.82 ) < 0.008 && abs( normal.y ) > length( normal ) * 0.998
       && distance( vPool.xz, vec2( 208.28, -1339.23 ) ) < 8.15 ) {
    vec2 p = vPool.xz - vec2( 211.075, -1342.047 );
    vec2 crossFlow = vec2( 0.761, 0.649 );
    vec2 outFlow = vec2( -0.649, 0.761 );
    vec2 local = vec2( dot( p, crossFlow ), dot( p, outFlow ) );
    float d = length( local );
    vec2 dir = local / max( d, 0.01 );
    // Advect along the channel. Using direction * time here would stretch
    // adjacent texture samples farther apart every second of a long visit.
    float swell = textureLod( tKoi, local * 0.19 - vec2( 0.03, 0.09 ) * uKoiTime, 1.1 ).r;
    float eddy = textureLod( tKoi, local * 0.59 - vec2( -0.08, 0.4 ) * uKoiTime, 2.0 ).r;
    float phase = ( d - uKoiTime * 1.34 ) * 5.17 + swell * 6.5;
    float energy = 0.63 + 0.82 * ( 1.0 - smoothstep( 3.4, 9.0, d ) );
    vec2 slope = ( dir * ( 0.061 * sin( phase ) + 0.168 * ( eddy - 0.5 ) )
      + vec2( ( swell - 0.5 ) * 0.32, ( eddy - 0.5 ) * 0.21 ) ) * energy;
    vec2 n = crossFlow * slope.x + outFlow * slope.y;
    vec3 V = normalize( cameraPosition - vPool );
    vec3 N = normalize( vec3( n.x, 1.0, n.y ) );
    vec3 R = reflect( -V, N );
    float fresnel = 0.021 + 0.979 * pow( 1.0 - clamp( dot( V, N ), 0.0, 1.0 ), 5.0 );
    float across = local.x + dot( R.xz, crossFlow ) * local.y / max( -dot( R.xz, outFlow ), 0.16 );
    float jet = 1.0 - smoothstep( 0.45, 3.12, abs( across + 0.28 ) );
    float foam = textureLod( tKoi, vec2( across * 0.61, d * 0.39 + 0.53 * uKoiTime ), 2.0 ).r;
    vec3 reflection = vec3( 0.091, 0.12, 0.19 ) * ( 0.57 + swell );
    reflection += vec3( 0.47, 0.61, 0.78 ) * jet * ( 0.27 + 1.48 * foam );
    vec3 deep = vec3( 0.004, 0.024, 0.028 ) * ( 0.52 + swell + 0.18 * eddy );
    outgoingLight = mix( deep, reflection, fresnel );
  }
}
`;

export function dressKoiPool(
  main: Object3D, hotspots: ReadonlyMap<string, Mesh[]>, time: IUniform<number>, low: boolean,
) {
  const pool = hotspots.get("fact:6");
  if (!pool) return;
  main.add(pondBank(249.82, low, true));
  for (const m of pool) {
    const mat = m.material;
    if (Array.isArray(mat) || mat.name.includes("ground") || mat.userData.koi) continue;
    mat.userData.koi = true;
    const compile = mat.onBeforeCompile.bind(mat);
    const key = mat.customProgramCacheKey.bind(mat);
    mat.customProgramCacheKey = () => key() + "|koi";
    mat.onBeforeCompile = (shader, renderer) => {
      compile(shader, renderer);
      shader.uniforms.tKoi = { value: getNoiseTexture() };
      shader.uniforms.uKoiTime = time;
      shader.vertexShader = "varying vec3 vPool;\n" + shader.vertexShader.replace(
        "#include <project_vertex>", "#include <project_vertex>\n vPool = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;",
      );
      shader.fragmentShader = "varying vec3 vPool;\nuniform sampler2D tKoi;\nuniform float uKoiTime;\n"
        + shader.fragmentShader.replace("#include <opaque_fragment>", KOI + "\n#include <opaque_fragment>");
    };
  }
}
