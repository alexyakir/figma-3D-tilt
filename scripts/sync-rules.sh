#!/bin/bash
set -e

# Define source and destination
SOURCE_DIR=".agent/rules"
DEST_DIR=".cursor/rules"

echo "🔄 Syncing rules from $SOURCE_DIR to $DEST_DIR..."

# Check if source exists
if [ ! -d "$SOURCE_DIR" ]; then
    echo "❌ Error: Source directory $SOURCE_DIR does not exist."
    exit 1
fi

# Create destination if needed
mkdir -p "$DEST_DIR"

# Loop through all .md files in the source
for file in "$SOURCE_DIR"/*.md; do
    [ -e "$file" ] || continue
    
    # Get basename (e.g., architecture.md)
    filename=$(basename "$file")
    
    # Determine destination name (e.g., architecture.mdc)
    dest_name="${filename}c"
    dest_path="$DEST_DIR/$dest_name"
    
    # Copy file
    cp "$file" "$dest_path"
    echo "✅ Synced: $filename -> $dest_name"
done

echo "🎉 Logic synced successfully."
