/** Measured upper rims of the 21 floating stones between the Arena and
 * Mission Hall. The cut surface and grass workers both use these centres.
 * The rise through each gap is 1.065 metres. Units are metres throughout. */
export const STONES = [
  [-74.984,118.698,-506.984,.96], [-77.617,119.763,-510.086,.79],
  [-80.225,120.827,-513.226,.98], [-82.805,121.892,-516.371,.83],
  [-85.344,122.956,-519.569,1.2], [-87.817,124.029,-522.816,1.12],
  [-90.206,125.093,-526.134,1.18], [-92.512,126.157,-529.483,.95],
  [-94.705,127.222,-532.934,.91], [-96.778,128.286,-536.443,1.2],
  [-98.777,129.351,-540.013,1.13], [-100.661,130.416,-543.704,1.12],
  [-102.371,131.481,-547.361,1.1], [-103.95,132.546,-551.101,1.19],
  [-105.418,133.611,-554.874,.96], [-106.822,134.676,-558.702,.99],
  [-108.124,135.741,-562.574,.91], [-109.307,136.806,-566.439,1.2],
  [-110.452,137.871,-570.44,1.01], [-111.558,138.936,-574.42,1.18],
  [-112.573,140,-578.36,1.13],
] as const;

/** The height identifies a single candidate stone, avoiding a search for
 * each grass blade. Leave moss on the lip and growth in the gaps. */
export function crossedStone(x: number, y: number, z: number) {
  if (z > -503 || z < -581 || x > -72 || x < -115) return false;
  const stone = STONES[Math.round((y-118.7)/1.065)];
  if (!stone || Math.abs(y-stone[1])>.36) return false;
  const dx = x-stone[0], dz = z-stone[2], r = .95*stone[3]+.19;
  return dx*dx+dz*dz < r*r;
}
