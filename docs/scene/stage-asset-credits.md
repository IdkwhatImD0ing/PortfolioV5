# Credits for the new scene's assets

What in `client/public/sect/stage/` was made by others, and under which licence. One item must be named on the site:
the guardian lions.

## Must be credited

| Used for | Name | Author | Licence |
|---|---|---|---|
| Guardian lions at the gate | [Stone Big Lion 01](https://sketchfab.com/3d-models/stone-big-lion-01-68e7b4db10214d12bf4ae6ec53bf1e4f) | Game industry veteran (sketchfab.com/zhengzhangxun) | CC Attribution 4.0 |

Changed: only the shape is used, thinned to 11,000 triangles, on a new base, mirrored for the pair.
The credit has to be on the site before the new scene becomes the one everybody sees.

## Lettering

- Ma Shan Zheng (bridge board and stele), SIL OFL 1.1, from the site's own subsets.
- Noto Emoji (outlines of the twelve animals on the mirror's rim), SIL OFL 1.1.
- KaiTi, which comes with Windows (simkai.ttf, not a free font): outlines turned into shapes, as on the old site. The font
  file is not shipped. Used at the gate (日月神教, 倚天, 屠龍), the forge, the mission hall, the library, the jade slips, the
  steles, the formation and the abode. A free one can take its place: put LXGW WenKai TC (SIL OFL) into the scripts' `FONT`.
- Georgia Bold, which comes with Windows: the company names on the mission hall's seven jade slabs, outlines only.
- Noto Serif CJK Bold (Adobe, Google), SIL OFL 1.1: 重劍無鋒 大巧不工 and the four seat plates at the arena.
  https://github.com/notofonts/noto-cjk
- Ma Shan Zheng also at the arena's gate (论剑台) and the summit (望月台). https://fonts.google.com/specimen/Ma+Shan+Zheng

## Plants

Everything below was photographed or scanned by its author, cut up and set into new sprays. Needles, twigs and roots in the
sheets are modelled by code (blender/xianxia-sect/stage/plants/atlas.py); all trees are grown by code.

| Used for | Name | Author | Licence | URL |
|---|---|---|---|---|
| Cherry blossom, azalea flowers (recoloured) | Sakura Cherry Blossom, Somei Yoshino | ffish.asia / floraZia.com | CC0 | https://sketchfab.com/3d-models/cc0-sakura-cherry-blossom-f5e6f5a985ea4fc2a14ee0b4b37572b5 |
| Plumes and a blade of silver grass | Chinese Silver Grass, M. sinensis | ffish.asia / floraZia.com | CC0 | https://sketchfab.com/3d-models/cc0-chinese-silver-grass-m-sinensis-99f88f1b9a6b4313bc2380addee29791 |
| Colours of the needles (reference only) | Japanese Black Pine, P. thunbergii | ffish.asia / floraZia.com | CC0 | https://sketchfab.com/3d-models/cc0-japanese-black-pine-p-thunbergii-78a7f47b3e7d4cad9d3316af821e6845 |
| Ivy leaves | LeafSet017 | ambientCG (Lennart Demes) | CC0 | https://ambientcg.com/view?id=LeafSet017 |
| Bush and weed leaves | LeafSet002, LeafSet022, LeafSet005, LeafSet024, LeafSet013, LeafSet025 | ambientCG | CC0 | https://ambientcg.com |
| Dead leaves | LeafSet008, LeafSet011, LeafSet030 | ambientCG | CC0 | https://ambientcg.com |
| Grass blades and seed heads | Foliage001, Foliage002, Foliage003, Foliage006 | ambientCG | CC0 | https://ambientcg.com |
| Fern fronds | Fern 02 | Poly Haven | CC0 | https://polyhaven.com/a/fern_02 |
| Grey-green bush leaves | Shrub 04 | Poly Haven | CC0 | https://polyhaven.com/a/shrub_04 |
| Bare twigs | Searsia Lucida | Poly Haven | CC0 | https://polyhaven.com/a/searsia_lucida |
| Grass blades, dry and green | Grass Medium 02 | Poly Haven | CC0 | https://polyhaven.com/a/grass_medium_02 |
| Moss sprigs | Moss 01 | Poly Haven | CC0 | https://polyhaven.com/a/moss_01 |

Looked at but not used: the CC-BY "Japanese Black Pine" by matt z chan, the CC0 red pine scan, Poly Haven's pine_tree_01.

Scans behind the tile layers bark_pine, bark_old, moss, turf and forest_floor (`scripts/stage/textures.py`), all CC0:

| Used for | Name | Author | Licence | URL |
|---|---|---|---|---|
| Pine bark | Pine Bark | Poly Haven | CC0 | https://polyhaven.com/a/pine_bark |
| Knots in the old bark | Knotted Pine Bark | Poly Haven | CC0 | https://polyhaven.com/a/knotted_pine_bark |
| Old bark (cherries) | Bark012 | ambientCG | CC0 | https://ambientcg.com/view?id=Bark012 |
| Soil under the plants | Forest Ground 04 | Poly Haven | CC0 | https://polyhaven.com/a/forest_ground_04 |
| Soil, turf | Forrest Ground 01 | Poly Haven | CC0 | https://polyhaven.com/a/forrest_ground_01 |
| Turf | Ground037 | ambientCG | CC0 | https://ambientcg.com/view?id=Ground037 |
| Moss | Moss002 | ambientCG | CC0 | https://ambientcg.com/view?id=Moss002 |

## Rock

The shapes of the mountains, the soil and the loose stones are made by `scripts/stage/rock.mjs`; no outside models are in them.

Their surface (texture layers granite_wall, granite_fresh, granite_lichen, recipes in `scripts/stage/textures.py`) is made from these scans, all CC0:

- rock_face_03 (Poly Haven), https://polyhaven.com/a/rock_face_03
- rock_wall_02 (Poly Haven), https://polyhaven.com/a/rock_wall_02
- lichen_rock (Poly Haven), https://polyhaven.com/a/lichen_rock
- Rock030, Rock050, Rock060 (ambientCG, Lennart Demes), https://ambientcg.com/a/Rock030, https://ambientcg.com/a/Rock050, https://ambientcg.com/a/Rock060

Surface scans at the gate, all CC0: rock_tile_floor, rough_wood and wood_peeling_paint_weathered (Poly Haven), Rock030 (ambientCG).

## Surface layers

Made by `scripts/stage/textures.py` into `public/sect/stage/tex/`. Nothing new was downloaded for this: the scans are
the CC0 files already in `blender/xianxia-sect/assets/` (git-ignored, listed in its CREDITS.md).

| Scan | Source | Licence | URL |
|---|---|---|---|
| marble_cliff_06 (colour, displacement, normal) | Poly Haven | CC0 1.0 | https://polyhaven.com/a/marble_cliff_06 |
| leafy_grass | Poly Haven | CC0 1.0 | https://polyhaven.com/a/leafy_grass |
| sparse_grass | Poly Haven | CC0 1.0 | https://polyhaven.com/a/sparse_grass |
| grass_ground | Poly Haven | CC0 1.0 | https://polyhaven.com/a/grass_ground |
| Moss001 (fine colour variation only) | ambientCG | CC0 1.0 | https://ambientcg.com/view?id=Moss001 |

Poly Haven and ambientCG ask for no credit. The API does not list an author for these in the local records.

| Layer | Made from |
|---|---|
| granite_wall, granite_fresh, granite_lichen, step_stone | marble_cliff_06 as luminance and relief, recoloured; joints, crystals, stains, lichen are our own noise |
| ashlar, paving | our own block layout; each block takes its own crop of marble_cliff_06 |
| turf | leafy_grass + sparse_grass |
| forest_floor | grass_ground + sparse_grass, needle and twig litter drawn by the script |
| moss | our own cushions; Moss001 for fine variation |
| gravel, bark_pine, bark_old, wood_grey, wood_dark, lacquer_red, paint_teal, lacquer_black, tile_glaze, tile_clay, gilt, bronze, bronze_bright, iron, plaster_red, plaster_white, cloth, rope | generated by the script, no third-party pixels |

## Sculpture: tools and licences

Every piece was made for this scene: our own words, a picture from an open text-to-image model, a shape from an open
image-to-3D model, then our own clean-up. No scan, photo or model of a real artwork went in. Everything ran on the
rented box; nothing was sent to a paid service and no account or token was used. All model files came from the
publishers' own Hugging Face and GitHub pages.

| Used for | What | By | Licence (checked 2026-12-21) | Where |
|---|---|---|---|---|
| Pictures | Z-Image-Turbo, revision f332072 | Tongyi-MAI (Alibaba) | Apache 2.0 | https://huggingface.co/Tongyi-MAI/Z-Image-Turbo |
| Picture reworked as plain clay (chiwen_b, hilt_dao, panel_a, medallion on the drum stone) | Qwen-Image-Edit-2511, revision 6f3ccc0, with the Lightning 8 step add-on | Qwen (Alibaba); lightx2v | Apache 2.0, both | https://huggingface.co/Qwen/Qwen-Image-Edit-2511 , https://huggingface.co/lightx2v/Qwen-Image-Edit-2511-Lightning |
| Picture to shape | Direct3D-S2 v1.1, revision 5289882 | DreamTechAI, Nanjing University and others | MIT (code and weights) | https://github.com/DreamTechAI/Direct3D-S2 , https://huggingface.co/wushuang98/Direct3D-S2 |
| Picture encoder inside it | DINOv2 ViT-L/14 with registers | Meta | Apache 2.0 | https://github.com/facebookresearch/dinov2 |
| Sparse attention inside it | native-sparse-attention-triton | Xunhao Lai | Apache 2.0 | https://github.com/XunhaoLai/native-sparse-attention-triton |
| Cutting the object out of the picture | BiRefNet, revision ee8863f | Zheng Peng and others | MIT | https://huggingface.co/ZhengPeng7/BiRefNet |
| Sparse convolutions | torchsparse | MIT Han Lab | MIT | https://github.com/mit-han-lab/torchsparse |
| Thinning, mesh handling | fast-simplification, trimesh, scipy, scikit-image | their authors | MIT, MIT, BSD-3, BSD-3 | https://pypi.org |

### Looked at and not used

- TRELLIS.2 (Microsoft, MIT) and Direct3D-V3 (DreamTechAI, MIT) are newer and sharper. Both need Meta's DINOv3 as picture
  encoder. Its official page is gated (Meta approves each request by hand, an account is needed) and it has Meta's own
  licence, so it was left alone. Copies of the weights exist elsewhere; they were not used to get around that.
- VecShape (weights MIT): its code carries parts under Tencent's FlashVDM licence, which does not cover the EU, the UK or
  South Korea. The site is read there, so nothing was made with it.
- Hunyuan3D (Tencent): same limit on where the results may be shown.
- RMBG (BRIA): not for commercial use. BiRefNet does that job here.
- Qwen-Image-2.1-Turbo: research licence only.

## Sky, air and clouds

Nothing was downloaded for this part.

- Moon: `public/sect/fx/moon.webp`, already on the site (see `src/app/sect/experience/materials.ts` for its source).
- Atmosphere method and constants: Sebastien Hillaire, "A Scalable and Production Ready Sky and Atmosphere Rendering
  Technique", EGSR 2020. Written from the paper, no code copied.
- Cloud lighting octaves and the energy-keeping sum: Frostbite notes, SIGGRAPH 2016. Written from the description.
- Light levels by the sun's height: our own model in `client/src/stage/passes/air/`.

## The other nine stops

Forge, arena, mission hall, library, stele forest, jade slips, formation, abode and summit are made by script
(`blender/xianxia-sect/stage/<stop>/`). No model, scan or picture was downloaded for them. Their roof beasts, dragons,
lions and turtles are our own sculpted pieces (see Sculpture above) and their plants are the ones listed under Plants.

The texture layers marble, jade, basalt, ice, verdigris, bamboo and old_paper are generated by `scripts/stage/textures.py`.
Basalt also takes fine relief from one scan: Rock050, ambientCG (Lennart Demes), CC0 1.0,
https://ambientcg.com/view?id=Rock050.

Falls, flames, smoke, spray, the dome and the rainbow are worked out on the card from the clouds' own noise.
