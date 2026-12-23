// Swiping between photos, shared by the enlarged card (scene.js) and the viewer's full-screen photo view.
// Distances in CSS pixels from where the press began.
const SLOP = 10
const DISTANCE = 60

/** 'x' or 'y' once the press has clearly moved, null while it may still be a tap. */
export const swipeAxis = (dx, dy) => Math.hypot(dx, dy) <= SLOP ? null : Math.abs(dx) > Math.abs(dy) ? 'x' : 'y'

/** 1 = next photo (swiped left), -1 = previous, 0 = too short or not sideways. */
export const swipeStep = (dx, dy) => Math.abs(dx) > DISTANCE && Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 1 : -1) : 0

/** The photo step places from index, going round at both ends. */
export const wrapIndex = (index, step, count) => (index + step + count) % count

/** How far the photo follows the pointer: less when there is no other photo. */
export const swipeOffset = (dx, canStep) => canStep ? dx : dx * .3
