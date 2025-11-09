import type { SerializableFigmaNode } from "../../../shared/types/serializable-figma-node"

export interface TiltViewerProps {
  figmaNodes: SerializableFigmaNode[]
  onFocusedFigmaNodeChange?: (figmaNodeId: string | null) => void
}

