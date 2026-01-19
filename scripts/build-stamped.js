#!/usr/bin/env node

/**
 * Build script for creating per-recipient stamped builds.
 * Usage: node scripts/build-stamped.js <recipient-name>
 */

import { execSync } from 'child_process'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

// Get recipient name from CLI argument
const recipient = process.argv[2]

if (!recipient) {
  console.error('Error: Recipient name required')
  console.error('Usage: pnpm build:stamped <recipient-name>')
  process.exit(1)
}

// Validate recipient name (alphanumeric, hyphens, underscores only)
if (!/^[a-zA-Z0-9_-]+$/.test(recipient)) {
  console.error('Error: Recipient name must be alphanumeric (hyphens and underscores allowed)')
  process.exit(1)
}

// Generate unique build stamp: recipient-timestamp
const timestamp = new Date().toISOString()
const buildStamp = `${recipient}-${timestamp}`

console.log(`\n🏗️  Building stamped version for: ${recipient}`)
console.log(`📋 Build stamp: ${buildStamp}\n`)

// Set environment variable for bundlers
process.env.BUILD_STAMP = buildStamp

try {
  // Run production build with BUILD_STAMP environment variable
  console.log('Building UI...')
  execSync('pnpm run build:plugin:ui', {
    stdio: 'inherit',
    env: { ...process.env, BUILD_STAMP: buildStamp, DEV_GUI_ENABLED: 'false' }
  })

  console.log('\nBuilding platform code...')
  // For esbuild, we need to pass the define flag with the env variable value
  const esbuildDefine = `--define:__BUILD_STAMP__='"${buildStamp}"'`
  execSync(
    `esbuild app/src/platform/index.ts --bundle --outfile=dist/code.js --format=iife --platform=browser --loader:.html=text --target=es2019 ${esbuildDefine}`,
    { stdio: 'inherit' }
  )

  // Create output directory for this recipient
  const projectRoot = path.join(__dirname, '..')
  const outputDir = path.join(projectRoot, 'builds', recipient)

  console.log(`\n📦 Packaging build to: builds/${recipient}/`)

  // Clean output directory if it exists
  if (fs.existsSync(outputDir)) {
    fs.rmSync(outputDir, { recursive: true })
  }

  // Create output directory
  fs.mkdirSync(outputDir, { recursive: true })

  // Copy manifest.json
  fs.copyFileSync(
    path.join(projectRoot, 'manifest.json'),
    path.join(outputDir, 'manifest.json')
  )

  // Copy dist folder
  const distSource = path.join(projectRoot, 'dist')
  const distDest = path.join(outputDir, 'dist')

  fs.cpSync(distSource, distDest, { recursive: true })

  console.log('\n✅ Stamped build complete!')
  console.log(`\n📁 Distribution package: builds/${recipient}/`)
  console.log(`   - manifest.json`)
  console.log(`   - dist/`)
  console.log(`\n💡 Zip this folder and share with ${recipient}`)
  console.log(`🔍 To identify this build: grep -r "${recipient}" <leaked-dist>\n`)

} catch (error) {
  console.error('\n❌ Build failed:', error.message)
  process.exit(1)
}
