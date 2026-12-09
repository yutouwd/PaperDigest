// Personal fields and bibliographic fields share the existing per-PDF record.
const bibliography = ['title', 'authors', 'year']
function defaults(sourceId = '') {
  return {
    authors: [], year: null, rating: 0, tags: [], remark: '',
    source: sourceId ? 'arxiv' : 'local', arxiv: sourceId,
    metadataState: 'pending', manual: [], remoteFields: []
  }
}
function summary(doc) {
  const {id,title,opened,authors,year,rating,tags,remark,source,arxiv,metadataState}=doc
  return {id,title,opened,authors,year,rating,tags,remark,source,arxiv,metadataState}
}
function listOfStrings(values) {
  if (!Array.isArray(values) || values.some(value => typeof value !== 'string')) throw Error('Invalid list')
  return [...new Set(values.map(value => value.trim()).filter(Boolean))]
}
function edit(doc, patch, automatic = false) {
  for (const [key,value] of Object.entries(patch)) {
    if (automatic && (!bibliography.includes(key) || doc.manual.includes(key))) continue
    switch (key) {
      case 'title':
        if (typeof value !== 'string' || !value.trim()) throw Error('Invalid title')
        doc.title=value.trim(); break
      case 'year':
        if (value !== null && !(Number.isInteger(value) && value >= 1000 && value <= 9999)) throw Error('Invalid year')
        doc.year=value; break
      case 'rating':
        if (!Number.isInteger(value) || value<0 || value>5) throw Error('Invalid rating')
        doc.rating=value; break
      case 'authors': case 'tags': doc[key]=listOfStrings(value); break
      case 'remark':
        if (typeof value !== 'string') throw Error('Invalid remark')
        doc.remark=value; break
      default: throw Error('Unknown catalog field')
    }
    if (!automatic && bibliography.includes(key) && !doc.manual.includes(key)) doc.manual.push(key)
  }
}
module.exports={defaults,summary,edit}
