/* One line thickness for every icon, whatever its size: 1.5px on screen, the weight of the kit's
   13px semibold labels. The drawings are on a 24-unit grid, so a fixed stroke of 2 units came out
   at 1px on a 12px icon and 1.8px on a 22px one, and two icons side by side looked like two sets.
   Two limits: a tiny icon stops at 3 units (more, and the parts run together), and one bigger than
   24px keeps its proportions instead of turning to wire. */
export function iconStroke(size: number): number {
  return Math.min(3, Math.max(1.5, 36 / size));
}
