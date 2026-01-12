import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  EdgesGeometry,
  Group,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  Color
} from "three"
import type { BoxGeometry } from "three"

export function createFocusOverlay(
  mesh: Mesh,

  colors: { primary: Color }
): Group {
  const geometry = mesh.geometry as BoxGeometry

  // Create group for handles
  const group = new Group()
  // Parent to the mesh so it moves with it during animation
  // Position/Rotation are now relative to the mesh (0,0,0)
  group.renderOrder = 999 // Ensure on top

  // L-bracket: outer cube with inner corner cube subtracted
  // Bite is 25% volume = side * 0.63 (cube root of 0.25)
  const outerSize = 4
  const biteSize = outerSize * 0.63  // 25% volume

  const handleMat = new MeshBasicMaterial({ color: 0xffffff, side: DoubleSide })
  const edgesMat = new LineBasicMaterial({ color: colors.primary })

  const { width, height, depth } = geometry.parameters
  const hw = width / 2
  const hh = height / 2
  const hd = depth / 2

  const bracketGeo = createLBracketGeometry(outerSize, biteSize)
  const bracketEdgesGeo = new EdgesGeometry(bracketGeo, 1)

  const corners = [
    { pos: [hw, hh, hd], scale: [1, 1, 1] },
    { pos: [hw, hh, -hd], scale: [1, 1, -1] },
    { pos: [hw, -hh, hd], scale: [1, -1, 1] },
    { pos: [hw, -hh, -hd], scale: [1, -1, -1] },
    { pos: [-hw, hh, hd], scale: [-1, 1, 1] },
    { pos: [-hw, hh, -hd], scale: [-1, 1, -1] },
    { pos: [-hw, -hh, hd], scale: [-1, -1, 1] },
    { pos: [-hw, -hh, -hd], scale: [-1, -1, -1] },
  ]

  corners.forEach(({ pos: [cx, cy, cz], scale: [sx, sy, sz] }) => {
    // Create mesh with shared geometry
    const bracketMesh = new Mesh(bracketGeo, handleMat)
    const bracketEdges = new LineSegments(bracketEdgesGeo, edgesMat)

    // Scale to flip the bracket for each corner direction
    // Negative scale flips the geometry so bite faces inward
    bracketMesh.scale.set(sx, sy, sz)
    bracketEdges.scale.set(sx, sy, sz)

    // Position so inner faces (at biteSize) are flush with slab corner
    // After scaling, local point (B,B,B) becomes (sx*B, sy*B, sz*B)
    // We want that point at (cx, cy, cz), so offset position accordingly
    const px = cx - sx * biteSize
    const py = cy - sy * biteSize
    const pz = cz - sz * biteSize
    bracketMesh.position.set(px, py, pz)
    bracketEdges.position.set(px, py, pz)

    group.add(bracketMesh)
    group.add(bracketEdges)
  })

  // Prevent disposing shared materials/geometry when group is removed if they are reused elsewhere
  // but here we create new materials for each overlay instance?
  // Actually, handleMat and edgesMat are created per call.
  // In the hook version, they were created per slab loop. Same behavior.

  return group
}

function createLBracketGeometry(S: number, B: number) {
  // 14 vertices defining the L-bracket shape
  const positions = new Float32Array([
    // Outer cube corners (0-6), excluding origin which is bitten
    S, 0, 0,  // 0
    0, S, 0,  // 1
    0, 0, S,  // 2
    S, S, 0,  // 3
    S, 0, S,  // 4
    0, S, S,  // 5
    S, S, S,  // 6
    // Bite corners on outer faces (7-9)
    B, 0, 0,  // 7
    0, B, 0,  // 8
    0, 0, B,  // 9
    // L-shape inner corners (10-12)
    B, B, 0,  // 10
    B, 0, B,  // 11
    0, B, B,  // 12
    // Bite inner corner (13)
    B, B, B,  // 13
  ])

  // Triangles (CCW winding for outward-facing normals)
  const indices = new Uint16Array([
    // Outer +X face (x=S): quad 0,4,6,3
    0, 4, 6, 0, 6, 3,
    // Outer +Y face (y=S): quad 1,5,6,3
    1, 5, 6, 1, 6, 3,
    // Outer +Z face (z=S): quad 2,4,6,5
    2, 5, 6, 2, 6, 4,

    // L-shaped face at z=0: 6 vertices forming L
    // Outer part: 0,3,10 and 3,1,8 and 8,10,3
    0, 10, 7, 0, 3, 10, 3, 8, 10, 3, 1, 8,
    // L-shaped face at y=0: 6 vertices forming L
    0, 7, 11, 0, 11, 4, 4, 11, 9, 4, 9, 2,
    // L-shaped face at x=0: 6 vertices forming L
    1, 12, 8, 1, 5, 12, 5, 9, 12, 5, 2, 9,

    // Inner faces (walls of the bite cavity)
    // Inner face at x=B: quad 7,11,13,10
    7, 10, 13, 7, 13, 11,
    // Inner face at y=B: quad 8,10,13,12
    8, 12, 13, 8, 13, 10,
    // Inner face at z=B: quad 9,12,13,11
    9, 11, 13, 9, 13, 12,
  ])

  const geo = new BufferGeometry()
  geo.setAttribute("position", new BufferAttribute(positions, 3))
  geo.setIndex(new BufferAttribute(indices, 1))
  geo.computeVertexNormals()
  return geo
}
