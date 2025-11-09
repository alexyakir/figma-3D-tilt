# Figma Plugin Starter Kit

A production-ready starter kit for building Figma plugins with a clean, maintainable architecture.

## Features

- **Dual-Context Architecture**: Clean separation between platform (Figma sandbox) and UI (browser iframe) code
- **TypeScript Multi-Build**: Separate TypeScript configs for different runtime environments with project references
- **Modern UI Stack**: React + Tailwind CSS + shadcn/ui components + SCSS for custom styling
- **Type-Safe Message Passing**: Discriminated unions for plugin ↔ UI communication
- **Component Architecture**: Co-located component files with BEM naming and CSS namespacing
- **Development Tools**: Hot reload, ESLint, TypeScript strict mode, pnpm for fast installs

## Project Structure

```
app/src/
├── platform/          # Figma sandbox context (Node-like, no DOM)
│   ├── index.ts              # Plugin entry point
│   └── figma-api/            # Figma API utilities
│       ├── request-handlers.ts   # Message handler implementations
│       ├── selection-manager.ts  # Selection tracking example
│       ├── variable-manager.ts   # Variable access example
│       └── style-manager.ts      # Style access example
├── ui/                # Browser iframe context (DOM, React)
│   ├── index.tsx             # UI entry point
│   ├── App.tsx               # Root component
│   ├── components/           # React components
│   │   ├── HelloWorld/           # Example component (co-located files)
│   │   └── shadcn/               # shadcn/ui components
│   └── send-to-platform.ts   # UI → Platform messaging helper
└── shared/            # Pure, context-agnostic code
    ├── messages.ts           # Message protocol types
    └── types/                # Shared type definitions
```

## Getting Started

### Prerequisites

- Node.js 18+
- pnpm 9+ (enforced via preinstall hook)
- Figma desktop app

### Installation

```bash
pnpm install
```

### Development

```bash
pnpm dev
```

This runs two processes in parallel:
- UI build with hot reload
- Platform code build with watch mode

In Figma:
1. Go to **Plugins** → **Development** → **Import plugin from manifest**
2. Select the `manifest.json` file from this project
3. Run the plugin from **Plugins** → **Development** → **Figma Plugin Starter**

### Build for Production

```bash
pnpm build
```

Outputs compiled files to `dist/`:
- `code.js` - Platform code bundle
- `ui.html` - UI bundle (single HTML file with inlined JS/CSS)

## Architecture Patterns

### Message Passing

The plugin and UI communicate via type-safe messages:

**Request (UI → Platform):**

```typescript
const response = await sendToPlugin({ 
  type: "get-selection-info" 
})
```

**Notification (Platform → UI):**

```typescript
figma.ui.postMessage({
  type: "selection-changed",
  payload: { count: 5, types: ["FRAME", "TEXT"] }
})
```

All message types are defined in `app/src/shared/messages.ts`.

### Component Architecture

Components follow a co-location pattern:

```
ComponentName/
├── component-name.tsx        # Implementation
├── component-name.types.ts   # Props & types
├── component-name.scss       # Custom styles (if needed)
└── comp-key.ts               # CSS namespace identifier
```

**Why**: Everything related to a component lives together, making it easy to understand, modify, or remove.

### Platform API Utilities

Platform utilities in `app/src/platform/figma-api/` demonstrate patterns for:

- **Selection tracking** (`selection-manager.ts`) - Listen for selection changes and notify UI
- **Variable access** (`variable-manager.ts`) - Read Figma variables and collections
- **Style access** (`style-manager.ts`) - Access local and library styles
- **Request handling** (`request-handlers.ts`) - Handle messages from UI

These are reference implementations you can extend or replace.

## Building Your Plugin

### 1. Define Your Message Protocol

Update `app/src/shared/messages.ts` with your plugin's message types:

```typescript
export type MyCustomRequest = {
  type: "my-custom-action"
  payload: { /* your data */ }
}

export type PluginRequest = GetSelectionInfoRequest | MyCustomRequest
```

### 2. Add Request Handlers

Implement handlers in `app/src/platform/figma-api/request-handlers.ts`:

```typescript
async function handleMyCustomAction(request: PluginRequest): Promise<PluginResponse> {
  // Your Figma API logic here
  return { type: "ok", requestType: "my-custom-action" }
}

export const pluginRequestHandlers = {
  "get-selection-info": handleGetSelectionInfo,
  "my-custom-action": handleMyCustomAction,
} as const
```

### 3. Create UI Components

Add components in `app/src/ui/components/` following the co-location pattern.

### 4. Update Configuration

- `manifest.json` - Plugin name, permissions, document access
- `package.json` - Package name, description, dependencies

## TypeScript Configuration

This project uses TypeScript project references for environment-specific type checking:

- `tsconfig.plugin.json` - Platform code (Figma types, no DOM)
- `tsconfig.app.json` - UI code (DOM, React types, no Figma)
- `tsconfig.node.json` - Build tooling (Node types)

**Why**: Prevents accidental cross-context imports and keeps bundles clean.

## Styling

Uses a hybrid approach:

- **Tailwind CSS** for utility classes (spacing, colors, typography)
- **shadcn/ui** for pre-built components (buttons, tooltips, etc.)
- **SCSS** for complex custom styles when needed

See `.cursor/rules/styling.mdc` for detailed guidelines.

## Code Quality

The project includes comprehensive code quality rules in `.cursor/rules/`:

- **code-quality.mdc** - Refactoring standards, cleanup discipline
- **components.mdc** - Component architecture patterns
- **dual-context.mdc** - Platform/UI separation rules
- **typescript.mdc** - Multi-build configuration
- **GLOBALS.mdc** - Core principles and standards

## Scripts

| Command | Description |
|---------|-------------|
| `pnpm dev` | Start development (hot reload) |
| `pnpm build` | Build for production |
| `pnpm typecheck` | Check all TypeScript configs |
| `pnpm lint` | Run ESLint |

## What to Keep vs Customize

**Keep (architecture patterns):**
- Dual-context separation (Platform/UI/Shared)
- Message passing protocol structure
- Component co-location pattern
- TypeScript project references
- Build tooling setup

**Customize (for your plugin):**
- Message types and handlers
- UI components
- Platform API utilities (or use examples as reference)
- Figma permissions in `manifest.json`
- Dependencies in `package.json`

## Resources

- [Figma Plugin API Docs](https://www.figma.com/plugin-docs/)
- [React Documentation](https://react.dev/)
- [Tailwind CSS](https://tailwindcss.com/)
- [shadcn/ui](https://ui.shadcn.com/)

## License

MIT (or your preferred license)
