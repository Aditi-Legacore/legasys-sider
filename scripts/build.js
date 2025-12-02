const fs = require('fs');
const path = require('path');

console.log('🚀 Building Sider AI Extension...\n');

// Paths
const outDir = path.join(__dirname, '..', 'out');
const distDir = path.join(__dirname, '..', 'dist');
const publicDir = path.join(__dirname, '..', 'public');

// Create dist directory
if (!fs.existsSync(distDir)) {
    fs.mkdirSync(distDir, { recursive: true });
    console.log('✅ Created dist directory');
}

// Copy Next.js build output
console.log('📦 Copying Next.js build output...');
copyRecursive(outDir, distDir);

// Copy manifest.json
console.log('📄 Copying manifest.json...');
fs.copyFileSync(
    path.join(publicDir, 'manifest.json'),
    path.join(distDir, 'manifest.json')
);

// Copy background.js
console.log('📄 Copying background.js...');
fs.copyFileSync(
    path.join(publicDir, 'background.js'),
    path.join(distDir, 'background.js')
);

// Copy content.js
console.log('📄 Copying content.js...');
fs.copyFileSync(
    path.join(publicDir, 'content.js'),
    path.join(distDir, 'content.js')
);

// Copy content.css
console.log('📄 Copying content.css...');
fs.copyFileSync(
    path.join(publicDir, 'content.css'),
    path.join(distDir, 'content.css')
);

// Copy popup.html
console.log('📄 Copying popup.html...');
fs.copyFileSync(
    path.join(publicDir, 'popup.html'),
    path.join(distDir, 'popup.html')
);

// Copy popup.js
console.log('📄 Copying popup.js...');
fs.copyFileSync(
    path.join(publicDir, 'popup.js'),
    path.join(distDir, 'popup.js')
);

// Copy icons
console.log('🎨 Copying icons...');
const iconsDir = path.join(publicDir, 'icons');
const distIconsDir = path.join(distDir, 'icons');
if (!fs.existsSync(distIconsDir)) {
    fs.mkdirSync(distIconsDir, { recursive: true });
}
copyRecursive(iconsDir, distIconsDir);

console.log('\n✨ Build complete! Extension is ready in the "dist" folder.');
console.log('\n📌 To install:');
console.log('   1. Open Chrome and go to chrome://extensions/');
console.log('   2. Enable "Developer mode"');
console.log('   3. Click "Load unpacked"');
console.log('   4. Select the "dist" folder\n');

// Helper function to copy directories recursively
function copyRecursive(src, dest) {
    if (!fs.existsSync(src)) {
        console.warn(`⚠️  Warning: ${src} does not exist`);
        return;
    }

    if (fs.statSync(src).isDirectory()) {
        if (!fs.existsSync(dest)) {
            fs.mkdirSync(dest, { recursive: true });
        }

        const files = fs.readdirSync(src);
        files.forEach(file => {
            copyRecursive(path.join(src, file), path.join(dest, file));
        });
    } else {
        fs.copyFileSync(src, dest);
    }
}
