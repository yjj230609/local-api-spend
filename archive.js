const z=require('zlib')
function zip(entries){
 const data=[],central=[]
 let offset=0
 for(const [name,val] of Object.entries(entries)){
  const b=Buffer.from(val),n=Buffer.from(name),c=z.deflateRawSync(b),h=Buffer.alloc(30)
  h.writeUInt32LE(0x04034b50);h.writeUInt16LE(20,4);h.writeUInt16LE(8,8);h.writeUInt16LE(0x5c21,12)
  h.writeUInt32LE(z.crc32(b),14);h.writeUInt32LE(c.length,18);h.writeUInt32LE(b.length,22);h.writeUInt16LE(n.length,26)
  const f=Buffer.alloc(46);f.writeUInt32LE(0x02014b50);f.writeUInt16LE(20,4);h.copy(f,6,4);f.writeUInt32LE(offset,42)
  data.push(h,n,c);central.push(f,n);offset+=h.length+n.length+c.length
 }
 const tail=Buffer.alloc(22),dir=Buffer.concat(central);tail.writeUInt32LE(0x06054b50)
 tail.writeUInt16LE(central.length/2,8);tail.writeUInt16LE(central.length/2,10)
 tail.writeUInt32LE(dir.length,12);tail.writeUInt32LE(offset,16)
 return Buffer.concat([...data,dir,tail])
}
const escape=x=>String(x).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
function excel(rows){
 const ns='http://schemas.openxmlformats.org/',main=ns+'spreadsheetml/2006/main',rel=ns+'officeDocument/2006/relationships'
 const link=(t,d)=>'<Relationships xmlns="'+ns+'package/2006/relationships"><Relationship Id="rId1" Type="'+rel+'/'+t+'" Target="'+d+'"/></Relationships>'
 const xml=[['Beijing time','Client','Model','Project','Session','Uncached input','Cached input','Output','CNY / M tokens (input, cached, output)','Estimated CNY'],...rows.map(o=>[o.time,o.kind,o.model,o.project,o.session,o.input,o.hit,o.output,o.rate,o.cost??'unpriced'])].map((row,i)=>'<row r="'+(i+1)+'">'+row.map(v=>typeof v==='number'?'<c><v>'+v+'</v></c>':'<c t="inlineStr"><is><t>'+escape(v)+'</t></is></c>').join('')+'</row>').join('')
 return zip({
 '[Content_Types].xml':'<Types xmlns="'+ns+'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
 '_rels/.rels':link('officeDocument','xl/workbook.xml'),
 'xl/workbook.xml':'<workbook xmlns="'+main+'" xmlns:r="'+rel+'"><sheets><sheet name="Spend Estimate" sheetId="1" r:id="rId1"/></sheets></workbook>',
 'xl/_rels/workbook.xml.rels':link('worksheet','worksheets/sheet1.xml'),
 'xl/worksheets/sheet1.xml':'<worksheet xmlns="'+main+'"><cols><col min="1" max="10" width="24" customWidth="1"/></cols><sheetData>'+xml+'</sheetData><autoFilter ref="A1:J'+(rows.length+1)+'"/></worksheet>'})
}
module.exports={zip,excel,escape}
