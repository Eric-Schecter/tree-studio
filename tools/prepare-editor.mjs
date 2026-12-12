// The pinned Pages build assumes /nova-editor/ at the domain root. Keep the
// bundled copy self-contained even when Tree Studio is hosted in a subfolder.
import {readFileSync, readdirSync, statSync, writeFileSync} from 'node:fs'
import {join, posix} from 'node:path'

const root = process.argv[2]
if (!root) throw Error('Expected the extracted Nova Editor directory')
const assets = readdirSync(join(root, 'assets')).filter(name => /\.(js|css)$/.test(name))
for (const file of ['index.html', ...assets.map(name => 'assets/' + name)]) {
  const path = join(root, file)
  const source = readFileSync(path, 'utf8')
  const result = source.replace(/(["'])\/nova-editor\/([^"']*)\1/g, (_, quote, target) => {
    // Vite's preload helper appends filenames to a document-relative prefix.
    if (!target) return quote + './' + quote
    // Workers and WASM files resolve from the referring module in assets/.
    if (!statSync(join(root, target), {throwIfNoEntry:false})?.isFile()) {
      throw Error('Missing editor asset ' + target)
    }
    return quote + './' + posix.relative(posix.dirname(file), target) + quote
  })
  if (result !== source) writeFileSync(path, result)
}

// Fail the deployment if the entry point would fetch another site's build.
const html = readFileSync(join(root, 'index.html'), 'utf8')
const script = html.match(/<script\b[^>]*\bsrc=["']([^"']+)["']/)?.[1]
if (!script?.startsWith('./assets/') || !statSync(join(root, script)).isFile()) {
  throw Error('Expected a bundled Nova Editor entry script')
}
