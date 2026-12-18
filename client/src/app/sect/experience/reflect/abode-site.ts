/** The low stone music court, in the Abode frame and on the lawn.
 * Share the exact paving footprint with both grass placement paths. */
export const MUSIC_COURT = { x: -14.88, z: 14.82, width: 6.84, depth: 4.28, turn: -0.607 };

export function onMusicCourt(x: number, y: number, z: number) {
  const dx = x-214.082, dz = z+1346.046;
  if (Math.abs(dx+21)>5 || Math.abs(dz-1.5)>4 || Math.abs(y-250)>1) return false;
  const a = dx*.75939988 + dz*.65062418 - MUSIC_COURT.x;
  const o = dz*.75939988 - dx*.65062418 - MUSIC_COURT.z;
  const c = Math.cos(MUSIC_COURT.turn), s = Math.sin(MUSIC_COURT.turn);
  return Math.abs(c*a+s*o)<MUSIC_COURT.width*.5+.08 && Math.abs(c*o-s*a)<MUSIC_COURT.depth*.5+.08;
}
