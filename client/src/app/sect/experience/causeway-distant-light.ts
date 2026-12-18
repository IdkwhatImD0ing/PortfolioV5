import { type MeshBasicMaterial } from "three";
import { type DetailUniforms, SECT_PULL } from "./materials";

/** The three longest viaducts can be seen for several stops before their
 * textured stone arrives. Share one program and two already resident maps
 * with these low-poly batches. A byte distinguishes the sun/sky samples on
 * the piers from dark timber, the railing and the lamps. */
export function shadeStandIn(material: MeshBasicMaterial, detail: DetailUniforms) {
  const base = material.onBeforeCompile, key = material.customProgramCacheKey();
  material.customProgramCacheKey = () => key + "|viaduct";
  material.onBeforeCompile = (shader, renderer) => {
    base.call(material,shader,renderer);
    shader.uniforms.uBridgeDay = SECT_PULL.uSectPullAmount;
    const { tSectGroundNoise, tSectDetail, uSectDetailOn } = detail;
    Object.assign(shader.uniforms, { tSectGroundNoise, tSectDetail, uSectDetailOn });
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float bridgeFace;\nvarying float vBridgeFace;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvBridgeFace = bridgeFace;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", /* glsl */ `#include <common>
        uniform sampler2D tSectGroundNoise, tSectDetail;
        uniform float uBridgeDay, uSectDetailOn;
        varying float vBridgeFace;
      `)
      .replace("#include <color_fragment>", /* glsl */ `#include <color_fragment>
        {
          vec3 p = vSectWorld;
          vec3 n = cross(dFdx(p),dFdy(p));
          n *= inversesqrt(max(1.e-22,dot(n,n)));
          float lateral = dot(p.xz,vec2(.893,-.588));
          vec3 patina = texture2D(tSectGroundNoise,vec2(lateral*.127,p.y*.022)).bar-.5;
          float grain = texture2D(tSectDetail,vec2(lateral,p.y)*.173).r-.5;
          float drop = max(.001,fwidth(p.y));
          float range = 1.-smoothstep(.22,.69,drop);
          float row = floor(p.y*1.63+.11*patina.r);
          vec2 cell = vec2(floor(lateral*.746 + row*.49),row);
          vec3 h = fract(cell.xyx*vec3(.1031,.1030,.0973));
          h += dot(h,h.yzx+33.33);
          float piece = fract((h.x+h.y)*h.z);
          vec3 col = diffuseColor.rgb;
          if (vBridgeFace > 1.5) {
            // Invert the two fixed spectra used by distantBearing. Retain
            // the horizon term after sunset, when the key light has gone.
            float sun = max(0.,3.323*col.r-3.424*col.b);
            vec3 sky = max(vec3(.001),col-sun*vec3(.404,.219,.100));
            float moon = max(.0,dot(n,normalize(vec3(1839.3,1708.2,-5940.5)-p)));
            vec3 night = sky*vec3(.37,.44,.56)+vec3(.033,.04,.046)*moon;
            col = mix(night,col,uBridgeDay);
            float wet = smoothstep(.006,.23,patina.r-.31*patina.z);
            col *= mix(vec3(1.),vec3(.57,.64,.54),wet*range);
            col *= exp2(range*clamp(.81*(piece-.5)+1.54*grain*uSectDetailOn+1.36*patina.y,-1.22,.92));
          } else if (vBridgeFace > .5) {
            col *= (1.1+.53*n.y+.38*patina.x+.83*grain*range)*(.58+.42*uBridgeDay);
          } else if (col.r < 1.3) {
            col *= (.88+.16*n.y+.24*patina.z+.58*grain*range)*(.55+.45*uBridgeDay);
          }
          diffuseColor.rgb = col;
        }
      `);
  };
}
