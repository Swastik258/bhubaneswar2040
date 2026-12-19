import process from 'node:process'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'

const require = createRequire(import.meta.url)
const engine = createRequire(require.resolve('@cesium/engine'))
const { default: earcut, flatten, deviation } = await import(pathToFileURL(engine.resolve('earcut')))
const polygons = JSON.parse(readFileSync(0, 'utf8'))
const roofs = polygons.map((rings) => {
  const {vertices, holes, dimensions} = flatten(rings)
  const indices = earcut(vertices, holes, dimensions)
  if (!indices.length || deviation(vertices, holes, dimensions, indices) > 1e-6)
    throw Error('Roof triangulation did not preserve footprint area')
  return indices
})
process.stdout.write(JSON.stringify(roofs))
