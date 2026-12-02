"use strict";
const data = await (await fetch("dataset.json?v=alignment03")).json();
const $ = id => document.getElementById(id);
const memory = new Map();
let persistent = true, player = null;
function write(key, value) {
  memory.set(key, value);
  if (persistent) {
    try { localStorage.setItem(data.storage + key, JSON.stringify(value)); }
    catch { persistent = false; }
  }
  $("storage-note").textContent = persistent ? "评分保存在当前浏览器。用同一浏览器打开此页面可继续填写。" :
    "浏览器无法保留本地进度，请在关闭前导出 Excel。";
}
function read(key, fallback) {
  if (persistent) {
    try {
      const raw = localStorage.getItem(data.storage + key);
      if (raw !== null) return JSON.parse(raw);
    } catch { persistent = false; }
  }
  return memory.has(key) ? memory.get(key) : fallback;
}
let listener = read("listener", null);
if (!listener) {
  const bytes = crypto.getRandomValues(new Uint8Array(10));
  listener = "off-" + Array.from(bytes, n => n.toString(16).padStart(2, "0")).join("");
}
write("listener", listener);
let index = Math.min(data.items.length - 1, Math.max(0, Number(read("index", 0)) || 0));
const blank = Object.freeze({});
const pad = i => String(i).padStart(2, "0");
const isScore = value => Number.isInteger(value) && value >= 0 && value <= 5;
function getAnswers(item) {
  return Object.fromEntries(data.axes.map(a => [a.key, read(item.id + "/" + a.key, blank)])
    .filter(entry => isScore(entry[1])));
}
const dec = new TextDecoder();
const enc = new TextEncoder();
const view = b => new DataView(b.buffer, b.byteOffset, b.byteLength);
function element(tag, cls, text) {
  const e=document.createElement(tag);
  if(cls) e.className=cls;
  if(text!==undefined) e.textContent=text;
  return e;
}
function renderAxes() {
  for(const a of data.axes) {
    const row=element("fieldset","axis"), heading=element("legend","axis-title",a.label);
    const scale=element("div","axis-scale"), choices=element("div","axis-choices"), anchors=element("div","axis-anchors");
    anchors.append(element("span","","0 分 · "+(a.key==="narration_alignment"?a.low:"极差")),element("span","","5 分 · "+a.high));
    scale.append(choices,anchors);
    for(const value of [0,1,2,3,4,5]) {
      const label=element("label","numeric-choice"), input=element("input");
      input.type="radio"; input.name=a.key; input.value=String(value);
      label.append(input,element("span","",String(value)));
      choices.append(label);
    }
    const details=element("details","axis-details"); details.append(element("summary","","评分说明"),element("p","",a.prompt));
    if(a.key==="narration_alignment") details.open=true;
    row.append(heading,details,scale);
    $("axes").append(row);
  }
}
function refresh() {
  const item=data.items[index], answers=getAnswers(item), count=Object.keys(answers).length;
  $("axis-count").textContent="已填 "+count+" / "+data.axes.length+" 项";
  $("rating-options").disabled=!(read(item.id+"/heard",false) || count>0);
  for(const input of $("axes").querySelectorAll("input")) {
    input.checked=Object.hasOwn(answers,input.name) && answers[input.name]===Number(input.value);
  }
  let full=0;
  data.items.forEach((i,n)=>{
    const k=Object.keys(getAnswers(i)).length, button=$("item-list").children[n];
    if(k===data.axes.length) full++;
    button.classList.toggle("is-partial",k>0 && k<data.axes.length);
    button.classList.toggle("is-scored",k===data.axes.length);
    if(n===index) button.setAttribute("aria-current","step"); else button.removeAttribute("aria-current");
    button.setAttribute("aria-label","片段 "+pad(n+1)+"，已填 "+k+" 项");
  });
  $("saved-count").textContent=full; $("progress").value=full;
  $("prev").disabled=index===0; $("next").textContent=index===data.items.length-1?"检查并导出评分":"下一段";
  $("completion").hidden=full!==data.items.length;
  $("page-number").textContent=pad(index+1)+" / "+data.items.length;
}
function unionRanges(values) {
  const ordered=values.filter(a=>a.length===2 && a[0]>=0 && a[1]>a[0]).sort((a,b)=>a[0]-b[0]);
  const out=[];
  for(const a of ordered) {
    const last=out[out.length-1];
    if(last && a[0]<=last[1]+.012) last[1]=Math.max(last[1],a[1]); else out.push([a[0],a[1]]);
  }
  return out;
}
let persistPlayback=()=>{};
function showItem(pos) {
  if(pos<0 || pos>=data.items.length) return;
  persistPlayback(); persistPlayback=()=>{};
  if(player){player.pause(); player.removeAttribute("src"); player.load();}
  const item=data.items[pos]; index=pos; write("index",pos);
  $("item-title").textContent="片段 "+pad(pos+1);
  $("item-count").textContent="/ 共 "+data.items.length+" 段";
  $("narration-text").textContent=item.text;
  $("save-state").textContent=Object.keys(getAnswers(item)).length ? "本段已有本地评分，可以继续或修改。" : "完整播放后即可评分。";
  const a=element("audio"); a.controls=true; a.controlsList="noplaybackrate"; a.preload="metadata"; a.setAttribute("aria-label","片段 "+pad(pos+1)+" 播放器");
  player=a; $("audio-slot").replaceChildren(a); refresh();
  const heard=read(item.id+"/heard",false);
  $("play-state").textContent=heard?"已听完":"待播放";
  $("listen-message").textContent=heard?"已听完，可重播或修改评分。":"请完整听完本段再评分。";
  a.src=item.media;
  const key=item.id+"/played";
  const capture=()=>{
    const value=read(key,[]);
    for(let j=0;j<a.played.length;j++) value.push([a.played.start(j),a.played.end(j)]);
    return unionRanges(value);
  };
  let lastSaved=0;
  persistPlayback=()=>{if(!read(item.id+"/heard",false)) write(key,capture());};
  a.addEventListener("timeupdate",()=>{if(player===a && Date.now()-lastSaved>2500){lastSaved=Date.now();persistPlayback();}});
  a.addEventListener("pause",()=>{if(player===a){persistPlayback();if(!a.ended) $("play-state").textContent="已暂停";}});
  a.addEventListener("playing",()=>{if(player===a) $("play-state").textContent="播放中";});
  a.addEventListener("error",()=>{if(player===a) $("listen-message").textContent="浏览器未能播放此音频。请重新打开片段；如使用离线包，请先完整解压。";});
  a.addEventListener("ended",()=>{
    if(a!==player || !Number.isFinite(a.duration) || a.duration<=0) return;
    if(read(item.id+"/heard",false)){ $("play-state").textContent="已听完"; return; }
    const ranges=capture(), duration=a.duration;
    const played=ranges.reduce((s,r)=>s+Math.max(0,Math.min(duration,r[1])-Math.min(duration,r[0])),0);
    if(duration-played>Math.min(.35,duration*.015)){
      let resume=0;
      for(const [start,end] of ranges){if(start>resume+.03) break;resume=Math.max(resume,end);}
      a.currentTime=Math.max(0,Math.min(duration-.1,resume-.04));
      $("play-state").textContent="尚未听全"; $("listen-message").textContent="已定位到未听完的位置，请继续播放。";
      return;
    }
    write(item.id+"/heard",true); refresh();
    $("play-state").textContent="已听完"; $("listen-message").textContent="可以重播，也可以逐项填写或修改评分。";
    $("save-state").textContent="请选择各项分值。";
  });
}
$("axes").addEventListener("change",event=>{
  const input=event.target;
  if(!input.matches("input[type=radio]") || $("rating-options").disabled) return;
  const id=data.items[index].id;
  const value=Number(input.value);
  if(!data.axes.some(a=>a.key===input.name) || input.value.trim()==="" || !isScore(value)) return;
  write(id+"/"+input.name,value);
  write(id+"/updated",new Date().toISOString().slice(0,19).replace("T"," "));
  refresh();
  $("save-state").textContent=persistent?"已保存到本浏览器。":"本项已记录，请在关闭页面前下载 Excel。";
});
$("nickname").value=read("nickname","");
$("nickname").addEventListener("input",e=>write("nickname",e.target.value.trim()));
$("prev").addEventListener("click",()=>showItem(index-1));
$("next").addEventListener("click",()=>{
  if(index<data.items.length-1) showItem(index+1);
  else {
    const pending=data.items.findIndex(i=>Object.keys(getAnswers(i)).length<data.axes.length);
    if(pending>=0){showItem(pending);$("save-state").textContent="本段尚未完成，请听完后填写全部五项评分。";}
    else $("export").click();
  }
});
window.addEventListener("pagehide",()=>persistPlayback());
window.addEventListener("storage",event=>{if(event.key && event.key.startsWith(data.storage))refresh();});

const crcTable = Uint32Array.from({length:256}, (_,i)=>{
  let n=i;
  for(let j=0;j<8;j++) n=n&1?0xedb88320^(n>>>1):n>>>1;
  return n>>>0;
});
function crc32(bytes) {
  let crc=0xffffffff;
  for(const byte of bytes) crc=crcTable[(crc^byte)&255]^(crc>>>8);
  return (crc^0xffffffff)>>>0;
}
function workbookZip(parts) {
  const content=[], central=[];
  let offset=0, centralSize=0;
  for(const [path, bytes] of Object.entries(parts)) {
    const name=enc.encode(path), crc=crc32(bytes);
    const local=new Uint8Array(30), directory=new Uint8Array(46);
    const l=view(local), c=view(directory);
    l.setUint32(0,0x04034b50,true); l.setUint16(4,20,true); l.setUint16(12,33,true);
    l.setUint32(14,crc,true); l.setUint32(18,bytes.length,true); l.setUint32(22,bytes.length,true);
    l.setUint16(26,name.length,true);
    c.setUint32(0,0x02014b50,true); c.setUint16(4,20,true); c.setUint16(6,20,true);
    c.setUint16(14,33,true); c.setUint32(16,crc,true); c.setUint32(20,bytes.length,true);
    c.setUint32(24,bytes.length,true); c.setUint16(28,name.length,true); c.setUint32(42,offset,true);
    content.push(local,name,bytes); central.push(directory,name);
    offset+=local.length+name.length+bytes.length; centralSize+=directory.length+name.length;
  }
  const end=new Uint8Array(22), e=view(end), count=Object.keys(parts).length;
  e.setUint32(0,0x06054b50,true); e.setUint16(8,count,true); e.setUint16(10,count,true);
  e.setUint32(12,centralSize,true); e.setUint32(16,offset,true);
  return new Blob([...content,...central,end],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"});
}
function exportBook() {
  const parts={};
  for(const [name,b64] of Object.entries(data.parts))
    parts[name]=Uint8Array.from(atob(b64),c=>c.charCodeAt(0));
  const path="xl/worksheets/sheet1.xml";
  const xml=new DOMParser().parseFromString(dec.decode(parts[path]),"application/xml");
  const ns=xml.documentElement.namespaceURI;
  const cells=new Map(Array.from(xml.getElementsByTagNameNS(ns,"c"),c=>[c.getAttribute("r"),c]));
  function setCell(ref,value) {
    const c=cells.get(ref);
    if(!c) throw new Error("缺少评分单元格 "+ref);
    c.replaceChildren(); c.removeAttribute("t");
    if(value==null || value==="")return;
    if(typeof value==="number") {
      c.setAttribute("t","n");
      const n=xml.createElementNS(ns,"v"); n.textContent=String(value); c.append(n);
    } else {
      c.setAttribute("t","inlineStr");
      const inline=xml.createElementNS(ns,"is"), t=xml.createElementNS(ns,"t");
      t.setAttributeNS("http://www.w3.org/XML/1998/namespace","xml:space","preserve");
      t.textContent=String(value).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,"");
      inline.append(t); c.append(inline);
    }
  }
  const nickname=read("nickname","");
  data.items.forEach((item,i)=>{
    const row=i+2, answers=getAnswers(item), count=Object.keys(answers).length;
    setCell("D"+row,listener); setCell("E"+row,nickname);
    data.axes.forEach((ax,k)=>{
      const answer=answers[ax.key];
      setCell(String.fromCharCode(70+k)+row,answer);
    });
    setCell("K"+row,count===data.axes.length?"已完成":count?"部分已填":"待填");
    setCell("L"+row,read(item.id+"/updated",null));
  });
  parts[path]=enc.encode(new XMLSerializer().serializeToString(xml));
  return workbookZip(parts);
}
$("export").addEventListener("click",()=>{
  try {
    const url=URL.createObjectURL(exportBook()), link=document.createElement("a");
    link.href=url; link.download=data.title+"-"+listener+".xlsx"; document.body.append(link);
    link.click(); link.remove(); setTimeout(()=>URL.revokeObjectURL(url),60000);
    $("export-note").textContent="已生成 Excel。请把下载的文件发给组织者。";
  } catch(err) {
    $("export-note").textContent="导出失败，请在当前浏览器重试。"+err.message;
  }
});

$("title").textContent=data.title; document.title=data.title;
$("total-count").textContent=" / "+data.items.length+" 段已完成";
$("progress").max=data.items.length;
renderAxes();
data.items.forEach((_,i)=>{
  const b=element("button","item-button",pad(i+1)); b.type="button";
  b.addEventListener("click",()=>showItem(i)); $("item-list").append(b);
});
showItem(index);

$("fullscreen").addEventListener("click", async()=>{
  try {if(document.fullscreenElement) await document.exitFullscreen(); else await document.documentElement.requestFullscreen();}
  catch {$("save-state").textContent="此浏览器不支持全屏，可以继续在当前页面听评。";}
});
document.addEventListener("fullscreenchange",()=>{$("fullscreen").textContent=document.fullscreenElement?"退出全屏":"全屏听评";});
document.addEventListener("keydown",event=>{
  if(/INPUT|TEXTAREA|SELECT/.test(event.target.tagName)||event.ctrlKey||event.metaKey||event.altKey)return;
  if(event.key==="ArrowLeft"){event.preventDefault();showItem(index-1);}
  if(event.key==="ArrowRight"){event.preventDefault();showItem(index+1);}
});
$("progress-toggle").addEventListener("click",()=>{
  const panel=$("progress-panel"),open=panel.hidden;panel.hidden=!open;
  $("progress-toggle").setAttribute("aria-expanded",String(open));
});
