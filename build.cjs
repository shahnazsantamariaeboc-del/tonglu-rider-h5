'use strict'
const fs = require('node:fs')
const path = require('node:path')
const {createHash} = require('node:crypto')
const esbuild = require('esbuild')

process.chdir(__dirname)
const {packages} = require('./package-lock.json')
const tracked = ['react', 'react-dom', 'scheduler', 'loose-envify', 'js-tokens', 'esbuild']
const licenses = []
for (const [dir, pkg] of Object.entries(packages)) {
  if (!dir) continue
  if (dir === 'node_modules/playwright-core' && pkg.dev === true && pkg.license === 'Apache-2.0' &&
      pkg.integrity && pkg.resolved.startsWith('https://registry.npmjs.org/')) continue
  if (pkg.license !== 'MIT' || !pkg.integrity || !pkg.resolved.startsWith('https://registry.npmjs.org/')) {
    throw Error('Review dependency before building ' + dir)
  }
  if (!dir.startsWith('node_modules/@esbuild/') && !tracked.includes(dir.split('/').pop())) {
    throw Error('Missing acknowledgement ' + dir)
  }
}
for (const name of tracked) {
  const root = 'node_modules/' + name
  const pkg = packages[root]
  const file = name === 'esbuild' ? 'LICENSE.md' : 'LICENSE'
  const license = fs.readFileSync(path.join(root, file), 'utf8').trim().replace(/\r\n/g, '\n')
  if (!/Permission is hereby granted/i.test(license)) throw Error('Review ' + name)
  licenses.push([name + ' ' + pkg.version + ' (MIT)',license].join('\n\n'))
}
function emit(file, data) {
  fs.mkdirSync(path.dirname(file), {recursive:true})
  if (process.argv.includes('--check')) {
    if (!fs.readFileSync(file).equals(Buffer.from(data))) throw Error(file + ' differs from this build')
  } else {
    fs.writeFileSync(file,data)
  }
}
const result = esbuild.buildSync({
  entryPoints:['ui/main.jsx'],bundle:true,platform:'browser',charset:'utf8',minify:true,
  target:['ios14.5','chrome91','firefox90','edge91'],jsx:'automatic',legalComments:'inline',
  define:{'process.env.NODE_ENV':'"production"'}, outfile:'dist/assets/app.js',
  write:false,metafile:true,logLevel:'warning'
})
for (const input of Object.keys(result.metafile.inputs)) {
  if (!input.startsWith('ui/') && !/^node_modules\/(react|react-dom|scheduler|loose-envify|js-tokens)\//.test(input)) throw Error('Unexpected input '+input)
}
const hashes = {}
for (const entry of result.outputFiles) {
  const dest = 'dist/assets/' + path.basename(entry.path)
  if (!/^dist\/assets\/app\.(js|css)$/.test(dest)) throw Error('Unexpected output')
  if (entry.contents.length > 350000) throw Error('Over payload limit')
  emit(dest,entry.contents)
  hashes[dest] = createHash('sha256').update(entry.contents).digest('hex')
}
if (Object.keys(hashes).length!==2) throw Error('Missing stylesheet or JS')
const index=fs.readFileSync('ui/index.html','utf8').replace(/\r\n/g,'\n')
emit('dist/index.html',index)
hashes['dist/index.html']=createHash('sha256').update(index).digest('hex')
emit('THIRD_PARTY_NOTICES.txt',licenses.join('\n\n-----------------------\n\n')+'\n')
emit('docs/assets.sha256',Object.keys(hashes).sort().map(file=>hashes[file]+'  '+file+'\n').join(''))
console.log('H5 assets OK', JSON.stringify(hashes))
