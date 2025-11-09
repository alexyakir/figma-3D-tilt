/**
 * UI utility functions
 * These are UI-specific and use browser/React dependencies (Tailwind, DOM)
 */

import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

/**
 * Merge class names with Tailwind CSS conflict resolution
 * Combines clsx for conditional classes and tailwind-merge for conflict resolution
 * 
 * @param inputs - Class names to merge (strings, objects, arrays)
 * @returns Merged class string with Tailwind conflicts resolved
 * 
 * @example
 * cn("px-4 py-2", condition && "bg-blue-500", "px-6") // "py-2 bg-blue-500 px-6"
 */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Convert an RGB or RGBA color object to CSS color string
 * Used for inline styles that need to match Figma's visual output
 */
export function rgbToCssString(color: RGB | RGBA): string {
  return ('a' in color)
    ? `rgba(${Math.round(color.r * 255)}, ${Math.round(color.g * 255)}, ${Math.round(color.b * 255)}, ${color.a})`
    : `rgb(${Math.round(color.r * 255)}, ${Math.round(color.g * 255)}, ${Math.round(color.b * 255)})`
}
