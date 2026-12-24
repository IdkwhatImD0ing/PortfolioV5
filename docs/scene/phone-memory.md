# The flight on a phone: memory, and what happens when it runs out

On 23 December 2026 the owner opened the preview on his phone and got Safari's "A problem repeatedly occurred". That is
what Safari shows when it has ended a page, loaded it again and had to end it again. A page gets no word of it.

**Not proven:** what his phone ran into. Nobody here has seen it happen, and Safari cannot be tried on this PC. What follows is
what the limits are, what the flight did against them, and what was changed.

The first runs in Safari itself, on 24 December, are below.

## What Safari on GitHub's Macs says

Those Macs are virtual machines, and their Safari (27.2) cannot handle pictures: a page with a line of text and a red box stays
white on the screen, and a canvas gives no picture. So nothing there proves how the scene looks on a real Mac or iPhone.

- The flight at Low goes to the summit on one load. The page takes 634 MB at most, the graphics process 48 MB: far below both
  limits. The shaders build, and shapes, sky, clouds and light are drawn. The stone, wood and leaves are blank.
- It lost all 88 pictures on their way from the worker to the page. WebKit's code allows that: no error, `null` in the picture's
  place. Whether a real Safari ever does it is not known. The loader took it badly, though, in every browser: a pack that was
  loading at that moment took the trouble for its own, and the visitor got "The scene failed to load." in place of the page view
  (phone) or the old scene (computer).
- Now a load tells its own asker what went wrong, and after the first lost picture the page unpacks them itself, four at a time
  at most (`client/src/stage/pack/loader.ts`, `lost`).

## The limits

From WebKit's code, its bug list and people who read an iPhone's own crash logs (links at the end):

| What | Limit | What counts |
|---|---|---|
| The page | about 2 GB | scripts, unpacked files, music, and every buffer and texture it makes with WebGPU |
| Safari's graphics process | about 300 MB | shaders while they are read and built, frames under way, the page's own layers |
| Deaths of the graphics process | more than 2 in 30 seconds | then Safari ends the page itself |

The last line fits what the owner saw. When the graphics went away, the page started the scene again by itself, twice, a
second and a half apart. Every start built 69 shaders at one moment. Three deaths, and Safari ends the page, loads it again,
and the same happens once more.

## What was changed

Low (phones and tablets) only, except the last two. The settings are `thrift` in `client/src/stage/quality.ts`.

| | Before | Now |
|---|---|---|
| Shaders built at one moment | 69 | 2 |
| Shader text read before Enter | 1,034 KB | 351 KB |
| On the graphics card | 544 MB | 458 MB |
| Unpacked pictures waiting at once | up to 66 MB | up to 9 MB |
| Page process, most (Chrome on this PC) | 685 MB | 612 MB |
| Graphics process, most (Chrome on this PC) | 1,250 MB | 1,027 MB |
| Enter ready after (this PC, 1 run) | 3.0 s | 4.0 s |

- `gpu/trim.ts` leaves out of every shader what it never runs. The passes paste shared helpers in, so two thirds was idle.
- `gpu/make.ts` `inTurn` builds two at a time. `seldom` leaves fire, water, smoke, birds and the answers to a tap until they
  are wanted. They can come a moment late.
- `pack/loader.ts` unpacks three files at a time, on two threads. The rest waits as small files.
- Pictures of stone, wood and tiles are 512 wide in place of 1024. Side by side at ten stops nobody could tell.
- The baked light in the air takes half the bytes (`rgb9e5ufloat`): its fourth channel was never read.
- The list of visible triangles has room for 8.4 million corners in place of 12: 5.7 for leaves, where 4.9 is the most a phone
  needs, and 2.7 for solid things, where a shadow map at the mission hall needs 2.02. Count the shadow maps too when this changes.
- One song unpacked at a time in the air in place of two, about 55 MB. The next one starts to load when the visitor gets there.
- For everybody: a texture goes into a bind group itself, not a view of it, where the browser takes that. Safari keeps a note
  in a view for every frame that used it (mended in November 2026).
- For everybody: after the graphics went away the scene is started again once, not twice.

## The safety net

`client/src/lib/sect/last-try.ts`. While a flight is on, a mark lies in `localStorage` (`sect.flight.try`). Leaving the page or
looking at another tab takes it back. A mark that is still there when the page loads means the last flight was cut off. Then the
portfolio opens as one page, with "Try the flight again". A phone gets there after one crash, a computer after two, since
switching it off looks the same. A minute in the air clears the slate, and after three days it is
forgotten. Graphics taken away while the visitor was elsewhere count for nothing. Known and left: on a tablet with the site open
in two windows side by side, the second one opens as a page.

On a phone the page also lands there when the graphics go away or the scene cannot start. It used to fall back to the old scene.
That one takes 1,683 MB in the page process where the new one takes 685, so it was no way out. Where the new scene could not start
at all, "Try the flight again" does bring the old one: the new one would only fail the same way.

`?debug=1` on that page adds one line: which scene, how far it came, how much was on the card, when. A picture of it is the best
thing to ask for when a phone fails again.

## Measuring

- `node scripts/phone-memory.mjs --base <page> --label <name>`: a phone's visit in Chrome on this PC. Good for before and after,
  not for what an iPhone will say.
- `scripts/safari-memory.mjs`, run by `.github/workflows/safari-memory.yml` on one of GitHub's Macs: the real Safari. It asks first
  whether Safari can use WebGPU in a virtual machine at all, which WebKit had turned off for a while. It can. It also
  copies seven frames off the graphics card, since those Macs do not show them on the screen. The files are under the run on GitHub.
- The iPhone in Apple's simulator gives no WebGPU adapter, so it is no help.

## If it still fails

The largest things left on the card are the vertices (134 MB), instances (33), visible triangles (34) and triangles (23). Letting
packs go behind the visitor saves next to nothing: up to 186 of 200 MB can be seen from the later stops. Coarser packs for phones
(`scripts/stage/low-packs.mjs`) or vertices of 16 bytes would be next.

## Sources

[WebProcessPool.cpp](https://github.com/WebKit/WebKit/blob/main/Source/WebKit/UIProcess/WebProcessPool.cpp) (the three deaths),
[Buffer.mm](https://github.com/WebKit/WebKit/blob/main/Source/WebGPU/WebGPU/Buffer.mm) (whose memory it is),
[bug 329399](https://bugs.webkit.org/show_bug.cgi?id=329399) (views that grow),
[bug 285709](https://bugs.webkit.org/show_bug.cgi?id=285709) (no WebGPU in virtual machines),
[the 300 MB limit, read from a phone's logs](https://andersonmancini.dev/blog/endurance-racing-iphone-gpu-memory),
[the 2 GB limit](https://developer.apple.com/forums/thread/823061).
