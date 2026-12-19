function timetablePdf(lines: [number,number,string][]) {
  const stream = lines.map(([x,y,s]) => 'BT /F1 11 Tf '+x+' '+y+' Td ('+s+') Tj ET').join('\n')
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Length '+Buffer.byteLength(stream)+' >>\nstream\n'+stream+'\nendstream',
  ]
  let out = '%PDF-1.4\n'
  const offsets = [0]
  objects.forEach((object,i) => { offsets.push(Buffer.byteLength(out)); out += (i+1)+' 0 obj\n'+object+'\nendobj\n' })
  const xref = Buffer.byteLength(out)
  out += 'xref\n0 '+offsets.length+'\n0000000000 65535 f \n' +
    offsets.slice(1).map(x => String(x).padStart(10,'0')+' 00000 n \n').join('') +
    'trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n'
  return Buffer.from(out)
}
export function sampleTimetable() {
  const columns = ['Segunda','Terca','Quarta','Quinta','Sexta']
  const header = columns.map((d,i): [number,number,string] => [50 + 106*i,680,d])
  const body: [number,number,string][] = Array.from({length:6}, (_, row) => [
    [30, 650-row*24, String(row+1)] as [number,number,string],
    ...['Matematica','Arte','Historia','Fisica','Ingles'].map((d,i): [number,number,string] => [50+106*i,650-row*24,row === 0 ? d : 'Geografia'])
  ]).flat()
  return timetablePdf([[50,730,'Turma 205'], ...header, ...body])
}
