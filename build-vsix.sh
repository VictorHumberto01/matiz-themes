#!/bin/sh
# Builds the .vsix without network access or dependencies (a .vsix is a zip
# with a manifest). Install it with:
#   codium --install-extension matiz-wallpaper-theme-<version>.vsix
set -eu
cd "$(dirname "$0")"

# plutil reads JSON and ships with macOS, so building needs no Node.js
field() { plutil -extract "$1" raw -o - package.json 2>/dev/null || node -p "require('./package.json').$1"; }
NAME=$(field name)
VERSION=$(field version)
PUBLISHER=$(field publisher)
DISPLAY=$(field displayName)
DESCRIPTION=$(field description)
ENGINE=$(field engines.vscode)
OUT="$PWD/$NAME-$VERSION.vsix"

STAGE=$(mktemp -d)
trap 'rm -rf "$STAGE"' EXIT
mkdir -p "$STAGE/extension"
cp -R package.json README.md LICENSE src vscode themes "$STAGE/extension/"

cat > "$STAGE/[Content_Types].xml" <<'EOF'
<?xml version="1.0" encoding="utf-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension=".json" ContentType="application/json"/>
  <Default Extension=".js" ContentType="application/javascript"/>
  <Default Extension=".md" ContentType="text/markdown"/>
  <Default Extension=".sh" ContentType="application/x-sh"/>
  <Default Extension=".vsixmanifest" ContentType="text/xml"/>
</Types>
EOF

cat > "$STAGE/extension.vsixmanifest" <<EOF
<?xml version="1.0" encoding="utf-8"?>
<PackageManifest Version="2.0.0" xmlns="http://schemas.microsoft.com/developer/vsx-schema/2011" xmlns:d="http://schemas.microsoft.com/developer/vsx-schema-design/2011">
  <Metadata>
    <Identity Language="en-US" Id="$NAME" Version="$VERSION" Publisher="$PUBLISHER"/>
    <DisplayName>$DISPLAY</DisplayName>
    <Description xml:space="preserve">$DESCRIPTION</Description>
    <Categories>Themes</Categories>
    <GalleryFlags>Public</GalleryFlags>
    <Properties>
      <Property Id="Microsoft.VisualStudio.Code.Engine" Value="$ENGINE"/>
      <Property Id="Microsoft.VisualStudio.Code.ExtensionKind" Value="ui"/>
    </Properties>
  </Metadata>
  <Installation>
    <InstallationTarget Id="Microsoft.VisualStudio.Code"/>
  </Installation>
  <Dependencies/>
  <Assets>
    <Asset Type="Microsoft.VisualStudio.Code.Manifest" Path="extension/package.json" Addressable="true"/>
    <Asset Type="Microsoft.VisualStudio.Services.Content.Details" Path="extension/README.md" Addressable="true"/>
  </Assets>
</PackageManifest>
EOF

rm -f "$OUT"
(cd "$STAGE" && zip -qrX "$OUT" '[Content_Types].xml' extension.vsixmanifest extension)
echo "Built $OUT"
