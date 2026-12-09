import { defineConfig } from 'vite'
import { cpSync } from 'node:fs'
export default defineConfig({base:'./', build:{target:'chrome130'}, plugins:[{
  name:'offline-pdf-resources',
  closeBundle(){ for(const dir of ['cmaps','standard_fonts']) cpSync('node_modules/pdfjs-dist/'+dir,'dist/'+dir,{recursive:true}) }
}]})
