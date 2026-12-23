import type { TreeConfig } from '@tree/config'

export type HandState = { x: number; y: number; present: boolean; gesture: 'idle' | 'open' | 'pinch' | 'fist' | string }
export type WorldStatus = 'idle' | 'hover' | 'burst'

export interface WorldOptions {
  mode?: 'view' | 'preview'
  /** Upstream ?lite path: fewer particles, no bloom. */
  lite?: boolean
  /** Maps a gallery assetId to an image URL. Defaults to /media/{id}/{size}. */
  resolveAsset?: (assetId: string, size: 'thumb' | 'large') => string
  hand?: { current: HandState }
  /** Audio level 0..1, read every frame. */
  audio?: { current: number }
  onStatus?: (status: WorldStatus) => void
  /** A gallery photo was opened: second tap on a pulled-close card (touch, on release; a sideways swipe switches cards instead) or a click (mouse). Placeholders never fire. */
  onOpenPhoto?: (assetId: string) => void
  /**
   * The free band between the page's heading text and its bottom buttons, in pixels relative to the
   * canvas, plus the elements to watch for size changes. Portrait phones centre an enlarged photo in it;
   * without it the photo keeps a 7% margin to every edge.
   */
  layout?: () => { top: number; bottom: number; elements?: Element[] } | null
  /**
   * Play the opening (topper sketch → drop and stardust ball → spiral climb that builds the tree; opening.js). Default true; it never
   * plays in preview mode, with reduced motion or with tree.assemble off.
   */
  opening?: boolean
  /** Fires on the first frame after each opening (immediately when there is none). */
  onOpeningEnd?: () => void
  /** Precompile shaders and wait for initial gallery textures before starting the opening animation. */
  preload?: boolean
  /** Start playing automatically once preload finishes (default true). Set false to hold until world.start(). */
  autoStart?: boolean
  /** Reports preload progress (0..1) while preload is true. */
  onProgress?: (progress: number) => void
  /** Fires once preload/warmup completes. */
  onReady?: () => void
}

export interface World {
  /** Apply a new resolved config. Colours update in place; counts rebuild what they need. */
  apply(config: TreeConfig): void
  setMode(mode: 'tree' | 'float'): void
  /** Release a held preload so the opening animation begins from frame 0. */
  start(): void
  /** Play the opening again from the black screen, also when tree.assemble is off. */
  replayOpening(): void
  /** Jump to the end of the opening. */
  skipOpening(): void
  /** Stop or resume the render loop, e.g. while the canvas is scrolled out of view. */
  setPaused(paused: boolean): void
  dispose(): void
}

export function createWorld(element: HTMLElement, config: TreeConfig, options?: WorldOptions): World
