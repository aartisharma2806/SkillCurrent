import type { GraphEdge, GraphNode } from './types'

export type PositionedNode = GraphNode & { x: number; y: number; radius: number }

/**
 * Small deterministic force-directed layout. Repulsion between nodes,
 * spring attraction along edges, then a fit into the drawing area.
 */
export function layoutGraph(
  nodes: GraphNode[],
  edges: GraphEdge[],
  width = 760,
  height = 460,
  iterations = 220,
): PositionedNode[] {
  if (nodes.length === 0) return []
  const maxCount = Math.max(...nodes.map((node) => node.listing_count), 1)
  const positions = nodes.map((node, index) => {
    const angle = (index / nodes.length) * Math.PI * 2
    return {
      ...node,
      x: width / 2 + Math.cos(angle) * Math.min(width, height) * 0.32,
      y: height / 2 + Math.sin(angle) * Math.min(width, height) * 0.32,
      radius: 7 + 11 * Math.sqrt(node.listing_count / maxCount),
    }
  })
  const byId = new Map(positions.map((node) => [node.id, node]))
  const linkList = edges
    .map((edge) => ({ a: byId.get(edge.source), b: byId.get(edge.target), strength: edge.strength }))
    .filter((link): link is { a: PositionedNode; b: PositionedNode; strength: number } => Boolean(link.a && link.b))

  const desired = 96
  for (let step = 0; step < iterations; step += 1) {
    const cooling = 1 - step / iterations
    // repulsion
    for (let i = 0; i < positions.length; i += 1) {
      for (let j = i + 1; j < positions.length; j += 1) {
        const a = positions[i]
        const b = positions[j]
        let dx = a.x - b.x
        let dy = a.y - b.y
        let distance = Math.hypot(dx, dy) || 0.01
        if (distance < 1) {
          dx = (Math.random() - 0.5) * 2
          dy = (Math.random() - 0.5) * 2
          distance = Math.hypot(dx, dy)
        }
        const force = (2600 / (distance * distance)) * cooling
        const fx = (dx / distance) * force
        const fy = (dy / distance) * force
        a.x += fx
        a.y += fy
        b.x -= fx
        b.y -= fy
      }
    }
    // springs
    linkList.forEach(({ a, b, strength }) => {
      const dx = b.x - a.x
      const dy = b.y - a.y
      const distance = Math.hypot(dx, dy) || 0.01
      const force = (distance - desired * (1.35 - strength)) * 0.045 * cooling
      const fx = (dx / distance) * force
      const fy = (dy / distance) * force
      a.x += fx
      a.y += fy
      b.x -= fx
      b.y -= fy
    })
    // collision pass: keep labels from sitting on top of other nodes
    for (let i = 0; i < positions.length; i += 1) {
      for (let j = i + 1; j < positions.length; j += 1) {
        const a = positions[i]
        const b = positions[j]
        const dx = b.x - a.x
        const dy = b.y - a.y
        const distance = Math.hypot(dx, dy) || 0.01
        // labels are drawn above the node and are wider than the circle
        const labelRoom = Math.max(a.label.length, b.label.length) * 2.6
        const minDistance = (a.radius + b.radius) * 2.2 + 18 + labelRoom
        if (distance < minDistance) {
          const push = ((minDistance - distance) / distance) * 0.5
          a.x -= dx * push
          a.y -= dy * push
          b.x += dx * push
          b.y += dy * push
        }
      }
    }
    // gravity to the centre keeps disconnected parts on screen
    positions.forEach((node) => {
      node.x += (width / 2 - node.x) * 0.004 * cooling
      node.y += (height / 2 - node.y) * 0.004 * cooling
    })
  }

  const xs = positions.map((node) => node.x)
  const ys = positions.map((node) => node.y)
  const minX = Math.min(...xs)
  const maxX = Math.max(...xs)
  const minY = Math.min(...ys)
  const maxY = Math.max(...ys)
  const padding = 64
  const scale = Math.min(
    (width - padding * 2) / Math.max(maxX - minX, 1),
    (height - padding * 2) / Math.max(maxY - minY, 1),
  )
  // centre the fitted graph so it does not sit in one corner
  const offsetX = padding + (width - padding * 2 - (maxX - minX) * scale) / 2
  const offsetY = padding + (height - padding * 2 - (maxY - minY) * scale) / 2
  return positions.map((node) => ({
    ...node,
    x: offsetX + (node.x - minX) * scale,
    y: offsetY + (node.y - minY) * scale,
  }))
}
