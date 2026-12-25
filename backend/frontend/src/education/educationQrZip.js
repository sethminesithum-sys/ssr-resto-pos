// Small ZIP32 writer (stored entries), no npm dependency or external upload.
// Each card is an already-compressed PNG; CRC32 is required by ZIP readers.
const crcTable = Uint32Array.from({length:256}, (_,i) => {
  let c=i; for(let b=0;b<8;b++) c=(c&1)?(0xedb88320^(c>>>1)):(c>>>1); return c>>>0;
});
export function crc32(bytes) {
  let c=0xffffffff;
  for(const b of bytes) c=crcTable[(c^b)&255]^(c>>>8);
  return (c^0xffffffff)>>>0;
}
const buffer = size => { const bytes = new Uint8Array(size); return [bytes,new DataView(bytes.buffer)]; };
export function pngBytes(dataUrl) {
  if (typeof dataUrl !== 'string' || !/^data:image\/png;base64,/.test(dataUrl)) throw new Error('Invalid QR PNG.');
  const bytes=Uint8Array.from(atob(dataUrl.split(',')[1]),c=>c.charCodeAt(0));
  const sig=[137,80,78,71,13,10,26,10];
  if(bytes.length<20 || !sig.every((v,i)=>bytes[i]===v)) throw new Error('Invalid QR PNG.');
  return bytes;
}
export function cardPath(student) {
  const grade=Number(student.grade);
  if(!Number.isInteger(grade)||grade<6||grade>13||!/^[-A-Za-z0-9_]{1,100}$/.test(student.studentId)) {
    throw new Error('Invalid student ID or grade for QR export.');
  }
  return 'Grade-'+String(grade).padStart(2,'0')+'/'+student.studentId+'-QR-Card.png';
}
export function makeQrZip(entries) {
  if(!entries.length || entries.length>65535) throw new Error('Invalid number of ZIP entries.');
  const locals=[],central=[],seen=new Set(),enc=new TextEncoder();
  let offset=0,centralSize=0;
  for(const {name,bytes} of entries) {
    if(!/^Grade-(?:0[6-9]|1[0-3])\/[-A-Za-z0-9_]+-QR-Card\.png$/.test(name) || seen.has(name) || !(bytes instanceof Uint8Array)) {
      throw new Error('Invalid or duplicate QR archive file.');
    }
    seen.add(name);
    const n=enc.encode(name), size=bytes.length,crc=crc32(bytes);
    if(size>0xffffffff||offset+30+n.length+size>0xffffffff)throw new Error('Archive too large; download by grade.');
    const [l,lv]=buffer(30); lv.setUint32(0,0x04034b50,true);lv.setUint16(4,20,true);lv.setUint16(6,0x0800,true);
    lv.setUint32(14,crc,true);lv.setUint32(18,size,true);lv.setUint32(22,size,true);lv.setUint16(26,n.length,true);lv.setUint16(12,0x21,true);
    locals.push(l,n,bytes);
    const [c,cv]=buffer(46); cv.setUint32(0,0x02014b50,true);cv.setUint16(4,20,true);cv.setUint16(6,20,true);cv.setUint16(8,0x0800,true);
    cv.setUint32(16,crc,true);cv.setUint32(20,size,true);cv.setUint32(24,size,true);cv.setUint16(28,n.length,true);cv.setUint32(42,offset,true);cv.setUint16(14,0x21,true);
    central.push(c,n);centralSize+=46+n.length;offset+=30+n.length+size;
  }
  if(offset+centralSize+22>0xffffffff)throw new Error('Archive too large; download by grade.');
  const [end,ev]=buffer(22);ev.setUint32(0,0x06054b50,true);ev.setUint16(8,entries.length,true);ev.setUint16(10,entries.length,true);
  ev.setUint32(12,centralSize,true);ev.setUint32(16,offset,true);
  return new Blob([...locals,...central,end],{type:'application/zip'});
}
