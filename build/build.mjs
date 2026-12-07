// Packages Yugure as a Mac app (Apple Silicon) and signs it.
// Signing identity: set YUGURE_SIGN="Yugure Apps" to use a self-signed certificate,
// otherwise it is signed ad-hoc ("-").
import { packager } from '@electron/packager';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
execFileSync(process.execPath, [join(root, 'build', 'make-icon.mjs')], { stdio: 'inherit' });

const [out] = await packager({
  dir: root, name: 'Yugure', platform: 'darwin', arch: 'arm64', out: join(root, 'dist'), overwrite: true,
  appBundleId: 'com.yugure.wallpaper', appCategoryType: 'public.app-category.entertainment',
  icon: join(root, 'build', 'icon.icns'), asar: false, prune: true,
  ignore: [/^\/dist($|\/)/, /^\/build($|\/)/, /^\/docs($|\/)/, /^\/drafts($|\/)/, /^\/\.claude($|\/)/, /^\/\.git($|\/)/, /^\/test\.html$/, /\.md$/, /\.log$/],
  extendInfo: {
    LSUIElement: true,
    NSAudioCaptureUsageDescription: 'Yugure listens to the music your Mac plays so the sakura petals can dance to the beat. Nothing is recorded or saved.',
    NSScreenCaptureUsageDescription: 'Yugure only uses this to hear the music your Mac plays, for the dance. Nothing is recorded or saved.',
  },
});
const app = join(out, 'Yugure.app');
// No hardened runtime: Electron needs JIT.
execFileSync('codesign', ['--force', '--deep', '--sign', process.env.YUGURE_SIGN || '-', app], { stdio: 'inherit' });
console.log('built', app);
