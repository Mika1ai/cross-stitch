export type SchemePaletteEntry = {
  color: string
  code: string
  symbol: string | null
  icon: string | null
}

export type SchemeData = {
  width: number
  height: number
  palette: SchemePaletteEntry[]
  /** Indices into `palette`, length `width * height`, row-major. */
  cells: number[]
}
