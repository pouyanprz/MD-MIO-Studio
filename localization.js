// Localization writes are planned exclusively against the live VS Code TextDocument.
// JS offsets are UTF-16, exactly like VS Code. No decode/re-encode or Python round trip.
const KEY=/^[A-Za-z0-9_][A-Za-z0-9_.:-]*$/;
const escapeRegex=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
function indexLines(text){
  const lines=[];let start=0;
  for(const m of text.matchAll(/[^\r\n]*(?:\r\n|\n|\r|$)/g)){
    if(!m[0])continue;
    const eol=m[0].match(/(?:\r\n|\n|\r)$/)?.[0]||'';
    const body=eol?m[0].slice(0,-eol.length):m[0];
    const hit=/^([ \t]*)([^\s:#]+):(\d*)([ \t]+)"((?:\\[^\r\n]|[^"\\\r\n])*)"([ \t]*(?:#[^\r\n]*)?)$/.exec(body);
    const row={start,end:start+body.length,after:start+m[0].length,body,eol};
    if(hit){const valueStart=start+hit[1].length+hit[2].length+1+hit[3].length+hit[4].length+1;Object.assign(row,{key:hit[2],indent:hit[1],version:hit[3],space:hit[4],valueStart,valueEnd:valueStart+hit[5].length});}
    lines.push(row);start=row.after;
  }
  const headers=lines.map(r=>/^\uFEFF?[ \t]*(l_[A-Za-z_]+):[ \t]*(?:#.*)?$/.exec(r.body)).filter(Boolean);
  if(headers.length!==1||headers[0][1]!=='l_english')throw new Error('Expected exactly one English localization header');
  return lines;
}
function escapeValue(v){if(typeof v!=='string'||v.length>10000||/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(v))throw new Error('Invalid localization text');return v.trim().replace(/\\/g,'\\\\').replace(/"/g,'\\"').replace(/\r\n|\r|\n/g,'\\n');}
function resolveKey(lines,key){
  if(!KEY.test(key))throw new Error('Invalid localization key: '+key);
  const candidates=lines.filter(r=>new RegExp('^[ \\t]*'+escapeRegex(key)+':').test(r.body));
  if(candidates.length>1)throw new Error('Duplicate localization key in live file: '+key);
  if(candidates.length&&candidates[0].key!==key)throw new Error('Unsupported localization syntax: '+key);
  return candidates[0];
}
function planLocalization(text,entries,expectedExisting,anchorKeys,explicitAnchor){
  const lines=indexLines(text),edits=[],newRows=[];
  for(const [key,value] of Object.entries(entries)){
    const row=resolveKey(lines,key), escaped=escapeValue(value);
    if(expectedExisting.has(key)&&!row)throw new Error('Localization key disappeared; rescan first: '+key);
    if(!expectedExisting.has(key)&&row)throw new Error('Localization key already exists; rescan first: '+key);
    if(row){if(text.slice(row.valueStart,row.valueEnd)!==escaped)edits.push({start:row.valueStart,end:row.valueEnd,value:escaped});}
    else newRows.push([key,escaped]);
  }
  if(newRows.length){
    const keys=new Set(anchorKeys);const anchor=explicitAnchor===undefined?lines.filter(r=>keys.has(r.key)).at(-1):lines.find(r=>r.start===explicitAnchor);
    if(!anchor)throw new Error('No matching MIO localization line; choose insertion location explicitly');
    const eol=anchor.eol||lines.find(r=>r.eol)?.eol||'\n';
    const indent=anchor.key?anchor.indent:' ', version=anchor.key?anchor.version:'0',space=anchor.key?anchor.space:' ';
    const body=newRows.map(([key,v])=>`${indent}${key}:${version}${space}"${v}"`).join(eol);
    edits.push({start:anchor.after,end:anchor.after,value:anchor.eol?body+eol:eol+body});
  }
  edits.sort((a,b)=>a.start-b.start||a.end-b.end);let cursor=0,next='';
  for(const e of edits){if(e.start<cursor||e.end<e.start||e.end>text.length)throw new Error('Overlapping localization edits');next+=text.slice(cursor,e.start)+e.value;cursor=e.end;}
  next+=text.slice(cursor);return {next,edits};
}
module.exports={indexLines,resolveKey,planLocalization};
