# Timber halls and the climb to the moon

The camera comes close enough to look under the gate, through the library windows and across the underside of the moon arch. Those views drove the geometry and lighting decisions below. Source modules live in [the scene runtime](../../client/src/app/sect/experience).

## What to look for

- **Mountain Gate.** The four lamp bays have fitted aprons, projecting rails, metal straps and ribbed silk. The visible weave and the light transport bake use the same transmission function in `gate-bay-geometry.ts`. The painted roundels flank the original lettering. Look up while passing the columns to see the bevels between the interlocking brackets, rafter ends, bells and glazed ridge figures.
- **Crossings.** Five smaller gates share a timber and tile kit. Each fits its own landing, pitch and lighting. The four distant pagodas have continuous walls and terraced footings, including where the bedrock falls away beneath the eaves.
- **Scripture Pavilion.** Seven storeys share one octant of timber and one of roofs, plus the finial. Open paper leaves reveal recessed scroll cases. The original plaque and three school targets remain active. Each instance reads its own visibility bits for the sun, key light and moon. The three-bay approach gate preserves the original carved sign above the new stone landing.
- **Distant views.** From the formation, look for the open crescent and the round Cave Abode doorway. The distant cliff fills the real tunnel. The doorway shader traces the 3.2 m radius room, timber floor and diamond screen 7.35 m inside the rock. The lit square shifts within the opening as the camera rises.
- **Summit.** Nineteen measured rail lamps light the climb. A monotonic coordinate along the two banks reduces the search to two possible sources per pixel. The shade and stone base limit each pool, with darker stretches between. The pavilion has eight repeated bracket sets, separate ink paintings on the blinds, glazed tile highlights and light reflected off the terrace. Bronze straps support the original tablet through the curved jade arch.

## Matched browser studies

These local paths start under `.playwright-mcp/lumen/joinery/`. Each pair matches the camera matrix, look direction, dimensions, exposure and grade recorded in the adjacent `take.json`. Frames are 1600 × 900 High. Earlier checkpoints isolate the feature named in the first column. Other changes to the environment can also be visible.

| Study | Earlier | Revised |
| --- | --- | --- |
| Silk at the east column | `original/07-f124_-57_-3.png` | `silk6/02-f124_-57_-3.png` |
| Small gate above the stairs | `portalBefore/02-f132_-15_-14.png` | `portal2/02-f132_-15_-14.png` |
| View up into the corner brackets | `crestBefore/05-f123_-10_40.png` | `crest6/05-f123_-10_40.png` |
| Library approach | `paifangBefore/03-f780_-14_-24.png` | `paifang2/02-f780_-14_-24.png` |
| Reading floors by day | `libraryBefore/09-f835_-61_-11.png` | `library3/04-f835_-61_-11.png` |
| Reading floors at night | `libMoonBefore/03-f835_-61_-11.png` | `libMoon4/02-f835_-61_-11.png` |
| First view of the crescent | `moon6/00-f1190.png` | `horizon2/00-f1190.png` |
| Distant Cave Abode | `moon6/01-f1255.png` | `horizon2/01-f1255.png` |
| Upper stair light | `climb0/03-f1570_-38_-28.png` | `ascend2/06-f1570_-38_-28.png` |
| Jade arch in profile | `climb0/05-f1595_-34_-1.png` | `moon7/03-f1595_-34_-1.png` |
| Pavilion interior | `climb0/08-f1675_0_-18.png` | `moon7/07-f1675_0_-18.png` |

Compare `horizon2/01-f1255.png` with the return to that camera in `horizon2/09-f1255.png`. The full model adds lettering and finer latticework. The path, stair and lawn brighten visibly as they load. All eleven High views in `horizon2` and eleven Low views in `horizon1` recorded no WebGL errors or failed loads. The Low study preceded the tunnel projection and final brass bands. These are still views, so they cannot measure the duration of the change during motion.

## Rebuilding and checking

The CPU generators in [client/scripts](../../client/scripts) write local WebP maps to [the effects folder](../../client/public/sect/fx). Run the relevant script from `client` with Node 24 or newer when changing the source artwork or geometry. Update the matching URL digest in the loader after baking.

| Generator | What must stay aligned |
| --- | --- |
| `paint-gate.mjs` | The beam UVs and the alpha channel that distinguishes gilding from mineral paint |
| `ridge-shading.mjs` | The ridge moulds and their vertex addresses |
| `scripture-light.mjs` | The octant geometry, sector order and lamp positions |
| `moonrise-ink.mjs` | Two independent ink channels and the carved cloud relief |
| `moonrise-light.mjs` | The four walkable heights and fifteen light sources at the summit |

The High summit visibility map projects the packed architecture onto four horizontal planes. Vertical surfaces use analytic spill. Small added clasps and mouldings do not cast separate shadows into this map. Low uses the analytic approximation and simpler joints.

The two distant buildings share one material. Together they add 14,034 triangles and 303,555 bytes of vertex and index data on High, or 10,542 triangles and 243,996 bytes on Low. Their visibility follows the original Abode and Summit groups. The revision and index checks in `moonrise-fit.ts` preserve the source mesh on a mismatch. Masked parts retain their original buffers so the neighbouring cliff and water edits keep their addresses.

The nine focused Vitest files cover the gate bays, smaller gates, ridge, shared index cuts, hilltop shrines, library, approach gate, bridges and summit. All 68 tests passed, including aborted construction, geometry winding, original pick targets and the proxy exchange. Scoped ESLint and the full client TypeScript check passed. For a live interaction check, `libMoon3/take.json` records how the lamps responded when the pointer moved over each of the three school targets.

## Reference studies

The new geometry and maps use original artwork. See also [the wider flight studies](flight-references.md).

- The [Prince Gong's Palace Museum paint study](https://en.pgm.org.cn/2026-02/04/c_1159054.htm), [Auckland Museum ridge lion](https://commons.wikimedia.org/wiki/File:Ridge_tile_(AM_1933.370-2).jpg) and [Gisling's Fogong brackets](https://commons.wikimedia.org/wiki/File:Fogong_temple_corner_dougong.JPG) guided the paint scale, seated figures and load-bearing joints.
- [Cbliu's night pavilion](https://commons.wikimedia.org/wiki/File:Dongmei_pavilion_at_night.jpg) and [Yinweichen's dusk pagoda](https://commons.wikimedia.org/wiki/File:Leifeng_Pagoda_at_Dusk.jpg) informed the balance of amber lamp light against cool roof planes.
- [Johnaalcock's Temple of Heaven detail](https://commons.wikimedia.org/wiki/File:Temple_of_Heaven_(detail).jpg) and [Windmemories’ carved jade](https://commons.wikimedia.org/wiki/File:20251026_Jade_Huang_with_Cloud_and_Animal_Design.jpg) guided the summit corbels and cloud relief.
