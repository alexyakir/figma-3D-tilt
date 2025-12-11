import { X } from 'lucide-react'
import type { FigmaLayer } from '@/shared/types/figma-layer'
import { getFigmaLayerIcons } from '@/ui/utils/figma-layer-icon'
import { compKey } from './comp-key'
import './icon-mapping-test.scss'

interface IconMappingTestProps {
  figmaLayers: FigmaLayer[]
  onClose: () => void
}

/**
 * Temporary test component to validate icon mapping.
 * Toggle with Cmd+Shift+I. Remove after validation.
 */
export function IconMappingTest({ figmaLayers, onClose }: IconMappingTestProps) {
  return (
    <div className={compKey}>
      <div className={`${compKey}-header`}>
        <h2 className={`${compKey}-title`}>Icon Mapping Test</h2>
        <span className={`${compKey}-count`}>{figmaLayers.length} layers</span>
        <button 
          className={`${compKey}-close-button`}
          onClick={onClose}
          aria-label="Close test view"
        >
          <X size={16} />
        </button>
      </div>

      <div className={`${compKey}-list`}>
        {figmaLayers.length === 0 ? (
          <div className={`${compKey}-empty`}>
            Select layers in Figma to test icon mapping
          </div>
        ) : (
          figmaLayers.map((figmaLayer) => (
            <FigmaLayerRow key={figmaLayer.id} figmaLayer={figmaLayer} />
          ))
        )}
      </div>
    </div>
  )
}

function FigmaLayerRow({ figmaLayer }: { figmaLayer: FigmaLayer }) {
  const icons = getFigmaLayerIcons(figmaLayer)

  return (
    <div className={`${compKey}-row`}>
      <div className={`${compKey}-icon-container`}>
        <img 
          src={icons.base} 
          alt={figmaLayer.type} 
          className={`${compKey}-icon`}
        />
        {icons.absoluteOverlay && (
          <img 
            src={icons.absoluteOverlay} 
            alt="absolute" 
            className={`${compKey}-icon-overlay`}
          />
        )}
      </div>

      <div className={`${compKey}-info`}>
        <div className={`${compKey}-name`}>{figmaLayer.name}</div>
        <div className={`${compKey}-details`}>
          <span className={`${compKey}-type`}>{figmaLayer.type}</span>
          {figmaLayer.layoutPositioning === 'ABSOLUTE' && (
            <span className={`${compKey}-badge ${compKey}-badge-absolute`}>ABSOLUTE</span>
          )}
          {figmaLayer.layoutMode && (
            <span className={`${compKey}-badge`}>
              {figmaLayer.layoutWrap ? 'WRAP' : figmaLayer.layoutMode}
            </span>
          )}
          {figmaLayer.counterAxisAlign && (
            <span className={`${compKey}-badge`}>{figmaLayer.counterAxisAlign}</span>
          )}
          {figmaLayer.isMask && (
            <span className={`${compKey}-badge ${compKey}-badge-mask`}>MASK</span>
          )}
          {figmaLayer.hasImageFill && (
            <span className={`${compKey}-badge ${compKey}-badge-image`}>IMAGE</span>
          )}
          {figmaLayer.booleanOperation && (
            <span className={`${compKey}-badge`}>{figmaLayer.booleanOperation}</span>
          )}
          {figmaLayer.parentType === 'COMPONENT_SET' && figmaLayer.type === 'COMPONENT' && (
            <span className={`${compKey}-badge ${compKey}-badge-variant`}>VARIANT</span>
          )}
        </div>
      </div>
    </div>
  )
}
