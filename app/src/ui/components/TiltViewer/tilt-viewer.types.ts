import type { SerializableFigmaNode } from "../../../shared/types/serializable-figma-node"

export interface TiltViewerProps {
  figmaNodes: SerializableFigmaNode[]
  rootNodeIds: string[]
  onFocusedFigmaNodeChange?: (figmaNodeId: string | null) => void
}

