import {Marked, type TokenizerAndRendererExtension} from 'marked'
import {renderToString} from 'katex'

const entities:Record<string,string>={'&':'&amp;','<':'&lt;','>':'&gt;'}
const escapeText=(text:string)=>text.replace(/[&<>]/g,character=>entities[character])

const mathDelimiters = {
  inline: [
    /^\\\((.+?)(?<!\\)\\\)/s,
    /^\$(?![\s$])((?:\\[^\n]|[^$\n\\])*?[^\s$\\])\$(?![$\d])/,
  ],
  block: [
    /^ {0,3}\\\[([\s\S]+?)(?<!\\)\\\][ \t]*(?:\n+|$)/,
    /^ {0,3}\$\$(?!\$)([\s\S]+?)(?<!\\)\$\$[ \t]*(?:\n+|$)/,
  ],
}

function mathExtension(level:'inline'|'block'):TokenizerAndRendererExtension{
  const name=level==='block'?'displayMath':'inlineMath'
  const displayMode=level==='block'
  return {
    name,
    level,
    start(src){
      const index=src.search(displayMode?/^ {0,3}(?:\\\[|\$\$)/m:/\\\(|\$/)
      if(index!==-1)return index
    },
    tokenizer(src){
      for(const pattern of mathDelimiters[level]){
        const match=pattern.exec(src)
        if(match?.[1].trim())return {type:name,raw:match[0],text:match[1].trim()}
      }
    },
    renderer(token){
      let html:string
      try{
        html=renderToString(token.text,{
          displayMode,
          trust:false,
          maxExpand:500,
          maxSize:20,
        })
      }catch{
        html='<code>'+escapeText(token.raw.trim())+'</code>'
      }
      return displayMode?'<div class="answer-math">'+html+'</div>\n':html
    },
  }
}

const markdown = new Marked({
  extensions:[mathExtension('block'),mathExtension('inline')],
  renderer:{
    // Model output is text. Render HTML literally and keep link/image labels inert.
    html(token){return escapeText(token.raw)},
    link(token){return this.parser.parseInline(token.tokens)},
    image(token){return escapeText(token.text)},
  },
})

export function renderAnswer(answer:string){
  try{return markdown.parse(answer,{async:false})}
  catch{return '<p>'+escapeText(answer)+'</p>'}
}
