# Shelf

Pieces any stop may use. One line each: file, what it makes, who made it. Look here before you build something yourself.

- `hall.py`: a timber hall with one or two eaves, any bays: columns, bracket sets, painted beams, tiled hip-and-gable roof laid in patches, lattice doors, walls, stone platform (`Hall`, `platform`, `door_bay`, `BigRoof`). Mission stop. A 35 x 18 m hall: about 2,300 placed parts, 80,000 triangles of its own. Every patch of tiles gets its own tone (`weather`).
- `../arena/arena_kit.py`: round and rough stonework and cloth, for the arena and the summit: `ring_slabs` (fan-shaped paving in rings, cracked slabs), `lay` with `outline_seeds` (flagstones whose joints follow a drawing), `ring_wall`, `balustrade` (posts and slabs on a circle), `round_roof` with `round_rafters` (a round tiled roof as strips: 350 parts), `crescent`, `banner` and `streamer_long` (cloth with a long lever for the page's wind), `big_link` with `hang` and `lay_chain`, `stairs` along a line with stakes and chain. Needs `terrace/` beside it. Arena and summit.
- `../abode/balcony.py` `pavilion()`: a square pavilion with a steep tent roof whose corners sweep up, 7.6 m eave to eave, 60 meshes shared by every copy (`KIOSK` holds them, see `kiosk()`). Abode stop.
- `../abode/ways.py` `way()`: a stair of single slabs on masonry with tall arches between two points: finds its line over the rock, puts piers down to it, iron chain, a lantern every 9 m. Abode stop.
- `../abode/garden.py` `standing()`, `flying()`: red-crowned cranes, at rest, feeding, and on the wing in five moving parts. Abode stop.
- `../abode/common.py`: loads the gate's and the terrace's kits side by side. Abode stop.
- `../steles/steles_stone.py`: a stele turtle of 3.5 m (`turtle`), the dragon head of a stele (`crown`), a slab with a title cut deep and glowing (`slab`). Stele stop.
- `../steles/steles_kit.py`: letters cut into a face or laid on it (`cut_face`, `lay_letters`), closed bodies melted into one sculpture (`fuse`), pieces cropped from finished sculpts (`crop`), thinning (`thin`). Stele stop.
- `../steles/steles_way.py`: a stone way of real arches between two points, its piers cut to the rock under them (arch and pier from `../scroll/scroll_ways.py`). Stele stop.
- `../steles/steles_que.py`: a Han gate tower for a close look: `roof` is a small hipped roof as one mesh with every tile, `bracket` a stone bracket. Stele stop.
- `../formation/formation_parts.py`: a graduated bronze ring (`hoop`), a black board with raised gold letters (`plaque`), a three-bay gate (`gate`). Formation stop.
- `ringhall.py`: buildings with n equal sides (pagoda, round pavilion): skirt and tent roofs with real tiles, rafters and hips (`RingRoof`), posts, lattice leaves, cheap laid stones (`block`), the open-air bake and mask tidying for any stop (`air`, `tidy`). On the gate's kit. Library stop. `library/library_site.py` has a small gate, a rail between two points, a paved way along a curve and an open six-sided study (`small_gate`, `rail`, `way`, `study`).
