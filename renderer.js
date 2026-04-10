// renderer.js  — Faithful Dear ImGui Canvas Renderer
// Implements proper SameLine / Columns / Selectable / window positioning

const ImGuiRenderer = (() => {

  // ═══ THEMES ════════════════════════════════════════════════════════════════════
  const THEMES = {
    dark: {
      bg:'#13141f', windowBg:'#1a1b2e', childBg:'#161727',
      titleActive:'#3752b4', titleBg:'#253585', titleText:'#ffffff',
      border:'rgba(255,255,255,0.22)', borderShadow:'rgba(0,0,0,0)',
      text:'#ffffff', textDim:'#bbbbbb', textDisabled:'#666666',
      frameBg:'#202235', frameHover:'#2a2d50', frameActive:'#353870',
      button:'#3a4abc', buttonHov:'#4a5ad0', buttonAct:'#2a34a8',
      header:'rgba(65,120,255,0.22)', headerHov:'rgba(65,120,255,0.38)', headerAct:'rgba(65,120,255,0.55)',
      selectable:'rgba(65,120,255,0)', selectableHov:'rgba(65,120,255,0.2)', selectableAct:'rgba(65,120,255,0.35)',
      sliderGrab:'#4d83d8', sliderAct:'#3d70c0',
      checkMark:'#61afef',
      scrollBg:'#11122a', scrollGrab:'#33378a',
      menuBar:'#20213a', menuItem:'rgba(65,120,255,0)', menuItemHov:'rgba(255,255,255,0.1)',
      tab:'#1c1d38', tabHov:'#24264a', tabAct:'#3752b4', tabUnfocused:'#191a30',
      sep:'rgba(255,255,255,0.15)', tableBorder:'rgba(255,255,255,0.1)',
      tableHeaderBg:'rgba(65,120,255,0.3)', tableRowEven:'rgba(255,255,255,0.02)', tableRowOdd:'rgba(255,255,255,0.05)',
      popupBg:'#1c1d30',
      plotLines:'#61afef', plotHist:'#e6c07b',
      accentG:'#98c379', accentR:'#e06c75', accentY:'#e6c07b', accentO:'#d19a66',
      resizeGrip:'rgba(65,120,255,0.25)',
      shadow:true,
    },
    light: {
      bg:'#d0d0d8', windowBg:'#f0f0f4', childBg:'#e8e8f0',
      titleActive:'#2060c8', titleBg:'#3070d8', titleText:'#ffffff',
      border:'rgba(0,0,0,0.28)', borderShadow:'rgba(0,0,0,0)',
      text:'#000000', textDim:'#444', textDisabled:'#888',
      frameBg:'#dcdce8', frameHover:'#c8cce8', frameActive:'#b0b8e0',
      button:'#98b0e8', buttonHov:'#80a0e0', buttonAct:'#6888d0',
      header:'rgba(32,96,200,0.22)', headerHov:'rgba(32,96,200,0.38)', headerAct:'rgba(32,96,200,0.55)',
      selectable:'rgba(32,96,200,0)', selectableHov:'rgba(32,96,200,0.15)', selectableAct:'rgba(32,96,200,0.28)',
      sliderGrab:'#3070d0', sliderAct:'#1858b8',
      checkMark:'#2060c8',
      scrollBg:'#c8c8d8', scrollGrab:'#9898b8',
      menuBar:'#d8d8e4', menuItem:'rgba(0,0,0,0)', menuItemHov:'rgba(0,0,0,0.08)',
      tab:'#c8c8d8', tabHov:'#d0d0e0', tabAct:'#2060c8', tabUnfocused:'#c0c0d0',
      sep:'rgba(0,0,0,0.18)', tableBorder:'rgba(0,0,0,0.1)',
      tableHeaderBg:'rgba(32,96,200,0.22)', tableRowEven:'rgba(0,0,0,0.02)', tableRowOdd:'rgba(0,0,0,0.05)',
      popupBg:'#f0f0f4',
      plotLines:'#2060c8', plotHist:'#c08020',
      accentG:'#1a8010', accentR:'#c02020', accentY:'#a06000', accentO:'#c06010',
      resizeGrip:'rgba(32,96,200,0.22)',
      shadow:false,
    },
    classic: {
      bg:'#323232', windowBg:'#3c3838', childBg:'#343030',
      titleActive:'#0a428a', titleBg:'#082060', titleText:'#ffffff',
      border:'rgba(255,255,255,0.25)', borderShadow:'rgba(0,0,0,0)',
      text:'#ffffff', textDim:'#cccccc', textDisabled:'#888',
      frameBg:'#4a4646', frameHover:'#555050', frameActive:'#605a5a',
      button:'#335577', buttonHov:'#446688', buttonAct:'#224466',
      header:'rgba(10,66,138,0.38)', headerHov:'rgba(10,66,138,0.55)', headerAct:'rgba(10,66,138,0.75)',
      selectable:'rgba(10,66,138,0)', selectableHov:'rgba(10,66,138,0.3)', selectableAct:'rgba(10,66,138,0.5)',
      sliderGrab:'#578cba', sliderAct:'#4070a0',
      checkMark:'#78c878',
      scrollBg:'#303030', scrollGrab:'#505050',
      menuBar:'#2c2c2c', menuItem:'rgba(0,0,0,0)', menuItemHov:'rgba(255,255,255,0.1)',
      tab:'#353030', tabHov:'#454040', tabAct:'#0a428a', tabUnfocused:'#2c2828',
      sep:'rgba(255,255,255,0.2)', tableBorder:'rgba(255,255,255,0.12)',
      tableHeaderBg:'rgba(10,66,138,0.45)', tableRowEven:'rgba(255,255,255,0.02)', tableRowOdd:'rgba(255,255,255,0.06)',
      popupBg:'#3c3838',
      plotLines:'#578cba', plotHist:'#e6c07b',
      accentG:'#78c878', accentR:'#e05555', accentY:'#c8a830', accentO:'#d08040',
      resizeGrip:'rgba(10,66,138,0.3)',
      shadow:true,
    },
  };

  let canvas = null, ctx = null;
  let theme  = THEMES.dark;
  let fontSize = 13;
  let animId = null, t = 0;
  let tree = null;
  let fpsEl = null, frames = 0, fpsLast = 0, fps = 60;
  let animVals = {};

  // ═══ DRAW PRIMITIVES ═══════════════════════════════════════════════════════════
  function rf(x,y,w,h,c,r=0){
    if(w<=0||h<=0)return;
    ctx.fillStyle=c;
    if(r>0){ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fill();}
    else ctx.fillRect(x,y,w,h);
  }
  function rs(x,y,w,h,c,lw=1){
    if(w<=0||h<=0)return;
    ctx.strokeStyle=c;ctx.lineWidth=lw;ctx.strokeRect(x+.5,y+.5,w-1,h-1);
  }
  function ln(x1,y1,x2,y2,c,lw=1){
    ctx.beginPath();ctx.strokeStyle=c;ctx.lineWidth=lw;
    ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();
  }
  function tri(x1,y1,x2,y2,x3,y3,c){
    ctx.beginPath();ctx.fillStyle=c;
    ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.lineTo(x3,y3);ctx.closePath();ctx.fill();
  }
  function shadow(on){
    if(on&&theme.shadow){ctx.shadowColor='rgba(0,0,0,0.6)';ctx.shadowBlur=14;ctx.shadowOffsetX=3;ctx.shadowOffsetY=4;}
    else{ctx.shadowColor='transparent';ctx.shadowBlur=0;ctx.shadowOffsetX=0;ctx.shadowOffsetY=0;}
  }

  // CJK-aware text rendering
  function txf(s,x,y,color,align='left',size){
    const fs = size||fontSize;
    // Detect CJK characters
    const hasCJK = /[\u4e00-\u9fff\u3000-\u303f\uff00-\uffef]/.test(s);
    ctx.font = hasCJK
      ? `${fs}px "Noto Sans SC","PingFang SC","Microsoft YaHei",sans-serif`
      : `${fs}px "JetBrains Mono",monospace`;
    ctx.textAlign=align;
    ctx.fillStyle=color;
    ctx.fillText(String(s),x,y);
    ctx.textAlign='left';
  }
  function tw(s,size){
    const fs=size||fontSize;
    const hasCJK=/[\u4e00-\u9fff\u3000-\u303f]/.test(s);
    ctx.font=hasCJK
      ?`${fs}px "Noto Sans SC","Microsoft YaHei",sans-serif`
      :`${fs}px "JetBrains Mono",monospace`;
    return ctx.measureText(String(s)).width;
  }

  // Animated value helper
  function av(key, min, max, speed){
    if(!(key in animVals)) animVals[key] = 0;
    animVals[key] = (animVals[key]+0.01*(speed||1)) % (Math.PI*2);
    const n = (Math.sin(animVals[key])+1)/2;
    return min + (max-min)*n;
  }

  // ═══ LAYOUT ENGINE ════════════════════════════════════════════════════════════
  // Mirrors Dear ImGui's cursor-based layout
  class Layout {
    constructor(x, y, w, clipY) {
      this.ox = x; this.oy = y;
      this.x = x;  this.y = y;
      this.w = w;
      this.clipY = clipY || 99999;
      this.prevH = 0; this.prevW = 0;
      this.sameLinePending = false;
      this.sameLineSpacing = -1; // -1 = use item spacing
      this.indent = 0;
      this.cols = null; // { n, cur, colW, colH[], baseY }
    }
    // Pre-widget: returns {x,y,availW}
    pre(itemH, itemW){
      if(this.sameLinePending){
        const sp = this.sameLineSpacing >= 0 ? this.sameLineSpacing : 8;
        this.x += this.prevW + sp;
        this.sameLinePending = false;
        this.sameLineSpacing = -1;
      } else {
        // Normal flow: advance Y by previous item height
        this.y += this.prevH;
        this.x = this.ox + this.indent + (this.cols ? this.cols.cur * this.cols.colW : 0);
        this.prevH = 0;
      }
      this.prevW = itemW || this.availW();
      this.prevH = Math.max(this.prevH, itemH);
      return {x:this.x, y:this.y, w:this.availW()};
    }
    availW(){
      if(this.cols) return this.cols.colW - this.indent;
      return this.w - this.indent;
    }
    sameLine(offset, spacing){
      this.sameLinePending = true;
      this.sameLineSpacing = spacing != null ? spacing : -1;
      if(offset != null && offset > 0) { this.x = this.ox + offset; }
    }
    beginColumns(n){
      this.cols = {n, cur:0, colW: Math.floor(this.availW()/n), colH:Array(n).fill(this.y), baseY:this.y};
    }
    nextColumn(){
      if(!this.cols) return;
      this.y += this.prevH; this.prevH = 0;
      this.cols.colH[this.cols.cur] = Math.max(this.cols.colH[this.cols.cur], this.y);
      this.cols.cur = (this.cols.cur+1) % this.cols.n;
      this.x = this.ox + this.indent + this.cols.cur * this.cols.colW;
      this.y = this.cols.colH[this.cols.cur];
    }
    endColumns(){
      if(!this.cols) return;
      this.y += this.prevH;
      this.cols.colH[this.cols.cur] = Math.max(this.cols.colH[this.cols.cur], this.y);
      const maxY = Math.max(...this.cols.colH);
      const n = this.cols.n, colW = this.cols.colW;
      // Draw column separators
      for(let i=1;i<n;i++){
        const sx = this.ox + i*colW;
        ln(sx, this.cols.baseY, sx, maxY, theme.border, 1);
      }
      this.y = maxY; this.prevH = 0;
      this.x = this.ox + this.indent;
      this.cols = null;
    }
    finalY(){ return this.y + this.prevH; }
  }

  // ═══ WIDGET RENDERERS ═════════════════════════════════════════════════════════
  const ROW = () => fontSize + 8;
  const ITEM = () => fontSize + 5;

  function wgButton(label, x, y, w){
    const h = ROW(), c = theme;
    rf(x,y,w,h,c.button); rs(x,y,w,h,c.border);
    txf(label, x+w/2, y+h-3, c.text, 'center', fontSize-1);
    return {w, h};
  }
  function wgSmallButton(label, x, y){
    const c = theme, h = ITEM();
    const bw = tw(label, fontSize-2)+12;
    rf(x,y,bw,h,c.button); rs(x,y,bw,h,c.border);
    txf(label, x+bw/2, y+h-3, c.text, 'center', fontSize-2);
    return {w:bw, h};
  }
  function wgSelectable(label, x, y, w, selected){
    const h = ROW(), c = theme;
    rf(x, y, w, h, selected ? c.selectableAct : c.selectable);
    if(selected){ ln(x, y, x, y+h, c.sliderGrab, 2); }
    txf(label, x+8, y+h-3, c.text, 'left', fontSize-1);
    return {w, h};
  }
  function wgCheckbox(label, x, y, checked){
    const c = theme, s = ITEM();
    rf(x,y,s,s,c.frameBg); rs(x,y,s,s,c.border);
    if(checked){
      ctx.beginPath(); ctx.strokeStyle=c.checkMark; ctx.lineWidth=1.8;
      ctx.moveTo(x+2,y+s/2); ctx.lineTo(x+s/2-1,y+s-2); ctx.lineTo(x+s-2,y+2); ctx.stroke();
    }
    txf(label, x+s+6, y+s-1, c.text, 'left', fontSize-1);
    return {w:s+6+tw(label,fontSize-1), h:s+4};
  }
  function wgRadio(label, x, y, on){
    const c=theme, r=(ITEM())/2;
    ctx.beginPath(); ctx.arc(x+r,y+r,r,0,Math.PI*2);
    ctx.fillStyle=c.frameBg; ctx.fill(); ctx.strokeStyle=c.border; ctx.lineWidth=1; ctx.stroke();
    if(on){ ctx.beginPath(); ctx.arc(x+r,y+r,r*0.55,0,Math.PI*2); ctx.fillStyle=c.checkMark; ctx.fill(); }
    txf(label, x+r*2+6, y+r*2-1, c.text, 'left', fontSize-1);
    return {w:r*2+6+tw(label,fontSize-1), h:r*2+4};
  }
  function wgSlider(label, x, y, w, val, min, max){
    const c=theme, h=ROW();
    const lw = Math.min(tw(label)+8, Math.floor(w*0.42));
    const trackX = x+lw, trackW = w-lw-50;
    txf(label, x, y+h-3, c.text, 'left', fontSize-1);
    rf(trackX, y+2, trackW, h-4, c.frameBg); rs(trackX, y+2, trackW, h-4, c.border);
    const norm = Math.max(0, Math.min(1, (val-min)/Math.max(0.0001,max-min)));
    rf(trackX, y+2, norm*trackW, h-4, c.sliderGrab);
    const grabW = 8;
    rf(trackX + norm*(trackW-grabW), y+2, grabW, h-4, c.sliderAct);
    const disp = Number.isInteger(val) ? String(val) : val.toFixed(3);
    txf(disp, trackX+trackW/2, y+h-3, c.text, 'center', fontSize-2);
    return {w, h};
  }
  function wgDrag(label, x, y, w, val, min, max){
    return wgSlider(label, x, y, w, val, min, max); // same visual
  }
  function wgInput(label, x, y, w, val, hint){
    const c=theme, h=ROW();
    const lw = label ? Math.min(tw(label)+8, Math.floor(w*0.42)) : 0;
    if(label) txf(label, x, y+h-3, c.text, 'left', fontSize-1);
    const fw = w-lw;
    rf(x+lw, y, fw, h, c.frameBg); rs(x+lw, y, fw, h, c.border);
    const disp = val || hint || '';
    const blink = t%100<50 ? '|' : '';
    txf(disp+(val?blink:''), x+lw+4, y+h-3, val?c.text:c.textDisabled, 'left', fontSize-1);
    return {w, h};
  }
  function wgCombo(label, x, y, w, preview){
    const c=theme, h=ROW();
    const lw = label ? Math.min(tw(label)+8, Math.floor(w*0.42)) : 0;
    if(label) txf(label, x, y+h-3, c.text, 'left', fontSize-1);
    const fw = w-lw;
    rf(x+lw, y, fw, h, c.frameBg); rs(x+lw, y, fw, h, c.border);
    txf(preview||'', x+lw+4, y+h-3, c.text, 'left', fontSize-1);
    const aw=16; rf(x+lw+fw-aw, y, aw, h, c.frameHover);
    tri(x+lw+fw-aw+3,y+5, x+lw+fw-3,y+5, x+lw+fw-aw/2-1,y+h-5, c.text);
    return {w, h};
  }
  function wgText(s, x, y, color){
    txf(s, x, y+fontSize, color||theme.text, 'left', fontSize-1);
    return {w:tw(s,fontSize-1), h:fontSize+4};
  }
  function wgBullet(s, x, y){
    ctx.beginPath(); ctx.arc(x+3,y+fontSize/2+2,2,0,Math.PI*2);
    ctx.fillStyle=theme.text; ctx.fill();
    txf(s, x+10, y+fontSize, theme.text, 'left', fontSize-1);
    return {w:10+tw(s,fontSize-1), h:fontSize+4};
  }
  function wgSep(x, y, w){
    ln(x, y+3, x+w, y+3, theme.sep); return {w, h:8};
  }
  function wgSepText(s, x, y, w){
    const sw=tw(s,fontSize-2)+10, cx=x+w/2;
    ln(x,y+5,cx-sw/2-3,y+5,theme.sep); ln(cx+sw/2+3,y+5,x+w,y+5,theme.sep);
    txf(s,cx,y+fontSize-1,theme.textDim,'center',fontSize-2);
    return {w, h:fontSize+4};
  }
  function wgProgress(frac, x, y, w, overlay){
    const h=ITEM(), c=theme;
    rf(x,y,w,h,c.frameBg); rf(x,y,Math.max(0,Math.min(1,frac))*w,h,c.sliderGrab);
    if(overlay) txf(overlay,x+w/2,y+h-2,c.text,'center',fontSize-2);
    return {w, h};
  }
  function wgColorEdit(label, x, y, w){
    const c=theme, h=ROW();
    const lw=Math.min(tw(label)+8,Math.floor(w*0.42));
    txf(label,x,y+h-3,c.text,'left',fontSize-1);
    const hue=(t*0.8+(label.charCodeAt?label.charCodeAt(0)*37:0))%360;
    rf(x+lw,y,22,h,`hsl(${hue},70%,55%)`); rs(x+lw,y,22,h,c.border);
    const iw=Math.max(20,(w-lw-28)/3);
    [200,120,80].forEach((v,i)=>{
      const ix=x+lw+25+i*(iw+2);
      rf(ix,y,iw,h,c.frameBg); rs(ix,y,iw,h,c.border);
      txf(v,ix+iw/2,y+h-3,c.text,'center',fontSize-2);
    });
    return {w, h};
  }
  function wgPlotLines(label, x, y, w){
    const h=60, c=theme, ph=h-fontSize-8;
    txf(label,x,y+fontSize,c.text,'left',fontSize-1);
    const py=y+fontSize+3;
    rf(x,py,w,ph,c.frameBg); rs(x,py,w,ph,c.border);
    ctx.beginPath(); ctx.strokeStyle=c.plotLines; ctx.lineWidth=1.5;
    for(let px=0;px<=w;px++){
      const nx=px/w*8, ny=Math.sin(nx+t*0.04+(label.charCodeAt?label.charCodeAt(0)*0.3:0))*0.4+0.5;
      const sy=py+2+(1-ny)*(ph-4);
      px===0?ctx.moveTo(x+px,sy):ctx.lineTo(x+px,sy);
    }
    ctx.stroke();
    return {w, h};
  }
  function wgPlotHist(label, x, y, w){
    const h=60, c=theme, ph=h-fontSize-8;
    txf(label,x,y+fontSize,c.text,'left',fontSize-1);
    const py=y+fontSize+3;
    rf(x,py,w,ph,c.frameBg); rs(x,py,w,ph,c.border);
    const n=10, bw=w/n;
    for(let i=0;i<n;i++){
      const v=Math.abs(Math.sin(i*0.8+t*0.02+(label.length||0)*0.1))*0.85+0.05;
      const bh=v*(ph-2);
      rf(x+i*bw+1, py+ph-bh, bw-2, bh, c.plotHist);
    }
    return {w, h};
  }
  function wgImage(x, y, w, h2){
    const h=h2||50, c=theme, iw=Math.min(80,w);
    const s=6;
    for(let px=0;px<iw;px+=s) for(let py=0;py<h;py+=s)
      rf(x+px,y+py,s,s,((px+py)/s)%2===0?'#555':'#444');
    rs(x,y,iw,h,c.border);
    txf('tex',x+iw/2,y+h/2+4,c.textDisabled,'center',fontSize-2);
    return {w:iw, h};
  }

  // ─── Collapsing header ─────────
  function wgCollapsingHdr(label, x, y, w, open){
    const c=theme, h=ITEM()+5;
    rf(x,y,w,h,c.header);
    if(open) tri(x+5,y+5, x+13,y+5, x+9,y+h-5, c.text);
    else     tri(x+5,y+3, x+5,y+h-3, x+12,y+h/2, c.text);
    txf(label, x+18, y+h-4, c.text, 'left', fontSize-1);
    return {w, h};
  }

  // ─── Table ────────────────────
  function wgTable(node, x, y, w){
    const c=theme, rh=ROW();
    const cols = Math.max(1, node.headers?.length || node.columns || 3);
    const headers = node.headers?.length>0 ? node.headers : Array.from({length:cols},(_,i)=>`Col${i+1}`);
    const cw = Math.floor(w/cols);
    // Header row
    rf(x,y,w,rh,c.tableHeaderBg); rs(x,y,w,rh,c.border);
    headers.forEach((h,i)=>{
      txf(h, x+cw*i+4, y+rh-4, c.text,'left',fontSize-2);
      if(i>0) ln(x+cw*i, y, x+cw*i, y+rh, c.tableBorder);
    });
    let ry=y+rh;
    const demoRows=[['Alpha','Beta','Gamma'],['1.23','4.56','7.89'],
      ['Foo','Bar','Baz'],['True','False','True'],['Hello','World','!']];
    for(let r=0;r<5;r++){
      rf(x,ry,w,rh, r%2===0?c.tableRowEven:c.tableRowOdd);
      for(let ci=0;ci<cols;ci++){
        txf((demoRows[r]||[])[ci%3]||'',x+cw*ci+4,ry+rh-4,c.text,'left',fontSize-2);
        if(ci>0) ln(x+cw*ci,ry,x+cw*ci,ry+rh,c.tableBorder);
      }
      ln(x,ry+rh,x+w,ry+rh,c.tableBorder); ry+=rh;
    }
    rs(x,y,w,ry-y,c.border);
    return {w, h:ry-y};
  }

  // ─── Tab bar ──────────────────
  function renderTabBar(node, x, y, w, clipY){
    const c=theme, tabH=ROW();
    const tabs=(node.children||[]).filter(n=>n.type==='tabitem');
    let tx=x;
    tabs.forEach((tab,i)=>{
      const tl=tab.label||'Tab';
      const tw2=Math.min(tw(tl)+20, 120);
      rf(tx,y,tw2,tabH, i===0?c.tabAct:c.tab);
      rs(tx,y,tw2,tabH,c.border);
      txf(tl, tx+tw2/2, y+tabH-4, i===0?c.titleText:c.textDim, 'center', fontSize-2);
      tx+=tw2;
    });
    ln(x,y+tabH,x+w,y+tabH,c.border);
    let cy=y+tabH+4;
    if(tabs[0])
      cy=renderChildrenL(tabs[0].children||[], new Layout(x,cy,w,clipY));
    return {w, h:cy-y};
  }

  // ═══ RENDER CHILDREN (layout engine) ══════════════════════════════════════════
  function renderChildrenL(nodes, L){
    for(const node of nodes){
      if(L.y > L.clipY) break;

      // Layout control nodes
      if(node.type==='same_line'){
        const offset = node.args?.[0]?parseFloat(node.args[0]):null;
        const spacing = node.args?.[1]?parseFloat(node.args[1]):null;
        L.sameLine(offset, spacing); continue;
      }
      if(node.type==='spacing'){ L.y+=L.prevH; L.prevH=8; continue; }
      if(node.type==='dummy'){   L.y+=L.prevH; L.prevH=10; continue; }
      if(node.type==='indent'){  L.indent+=14; continue; }
      if(node.type==='unindent'){L.indent=Math.max(0,L.indent-14); continue; }
      if(node.type==='columns'){
        L.y+=L.prevH; L.prevH=0;
        if((node.count||2)<=1){ L.endColumns(); }
        else { L.beginColumns(node.count||2); }
        continue;
      }
      if(node.type==='next_column'){ L.nextColumn(); continue; }
      if(node.type==='end_columns'){ L.endColumns(); continue; }

      // Render node and advance layout
      const pos = L.pre(0, 0);
      const {x,y,w} = pos;
      let res = {w:0, h:0};

      switch(node.type){
        case 'text':           res=wgText(node.text||'', x, y, node.color||null); break;
        case 'text_colored':   res=wgText(node.text||'', x, y, theme.accentG); break;
        case 'text_wrapped':   res=wgText(node.text||'', x, y, theme.textDim); break;
        case 'label_text':     wgText(node.label+':',x,y,theme.textDim);
                               res=wgText(node.value||'',x+tw(node.label+':')+8,y,theme.text); break;
        case 'bullet_text':    res=wgBullet(node.text||'', x, y); break;
        case 'separator':      res=wgSep(x,y,w); break;
        case 'separator_text': res=wgSepText(node.text||'',x,y,w); break;

        case 'button': {
          const bw=Math.min(tw(node.label,fontSize-1)+24, w);
          res=wgButton(node.label||'',x,y,bw); break;
        }
        case 'small_button': res=wgSmallButton(node.label||'',x,y); break;
        case 'image_button': res=wgButton('[ImgBtn]',x,y,Math.min(80,w)); break;
        case 'selectable':
          res=wgSelectable(node.label||'',x,y,w, node.selected||false); break;

        case 'checkbox':    res=wgCheckbox(node.label||'',x,y,true);  break;
        case 'radio':       res=wgRadio(node.label||'',x,y,true);     break;

        case 'slider_float': case 'slider_int':
        case 'vslider': {
          const val=av(node.label+node.type, node.min??0, node.max??1, 0.8);
          res=wgSlider(node.label||'',x,y,w,val,node.min??0,node.max??1); break;
        }
        case 'drag_float': case 'drag_int': case 'slider_angle': {
          const val=av(node.label+node.type, node.min??0, node.max??1, 0.6);
          res=wgDrag(node.label||'',x,y,w,val,node.min??0,node.max??1); break;
        }
        case 'input_text':  res=wgInput(node.label||'',x,y,w,'',node.hint||''); break;
        case 'input_float': res=wgInput(node.label||'',x,y,w,'0.000'); break;
        case 'input_int':   res=wgInput(node.label||'',x,y,w,'0'); break;

        case 'combo': case 'listbox':
          res=wgCombo(node.label||'',x,y,w,node.preview||'(select)'); break;

        case 'color_edit': case 'color_button':
          res=wgColorEdit(node.label||'',x,y,w); break;

        case 'progress_bar': {
          const frac=Math.abs(Math.sin(t*0.015+(node.label||'').length));
          res=wgProgress(frac,x,y,w,node.label||null); break;
        }
        case 'plot_lines':      res=wgPlotLines(node.label||'',x,y,w); break;
        case 'plot_histogram':  res=wgPlotHist(node.label||'',x,y,w); break;
        case 'image':           res=wgImage(x,y,w,50); break;

        case 'table':
          res=wgTable(node,x,y,w); break;

        case 'tabbar':
          res=renderTabBar(node,x,y,w,L.clipY); break;

        case 'collapsing_header': {
          const open = t%300 < 220;
          const rheader = wgCollapsingHdr(node.label||'?',x,y,w,open);
          L.prevH = rheader.h; L.prevW = rheader.w;
          if(open && node.children?.length){
            L.y += rheader.h; L.prevH=0;
            const subL = new Layout(x+14,L.y,w-14,L.clipY);
            L.y = renderChildrenL(node.children, subL);
            L.prevH = 0; L.prevW = w;
          }
          continue; // skip pre-post logic, already handled
        }
        case 'treenode': {
          const open2=true;
          const rheader=wgCollapsingHdr(node.label||'?',x,y,w,open2);
          L.prevH=rheader.h; L.prevW=rheader.w;
          if(open2 && node.children?.length){
            L.y+=rheader.h; L.prevH=0;
            const subL=new Layout(x+14,L.y,w-14,L.clipY);
            L.y=renderChildrenL(node.children, subL);
            L.prevH=0; L.prevW=w;
          }
          continue;
        }
        case 'child': {
          // Render inline child window
          const ch=100+Math.min(200, estimateH(node.children||[]));
          const clipH=Math.min(ch, L.clipY-y-4);
          rf(x,y,w,clipH,theme.childBg); rs(x,y,w,clipH,theme.border);
          ctx.save(); ctx.rect(x+1,y+1,w-2,clipH-2); ctx.clip();
          const subL=new Layout(x+4,y+4,w-8,y+clipH-4);
          renderChildrenL(node.children||[], subL);
          ctx.restore();
          res={w,h:clipH};
          break;
        }
        case 'menubar': {
          const mbH=renderMenuBar(node,x,y,w);
          res={w,h:mbH}; break;
        }
        default:
          res={w:0, h:0};
      }

      L.prevW = res.w || w;
      L.prevH = Math.max(L.prevH, res.h||0);
    }
    return L.finalY();
  }

  // ═══ MENU BAR ════════════════════════════════════════════════════════════════
  function renderMenuBar(node, x, y, w){
    const c=theme, h=ROW();
    rf(x,y,w,h,c.menuBar); ln(x,y+h,x+w,y+h,c.border);
    let cx=x+8;
    for(const m of (node.children||[])){
      if(m.type!=='menu') continue;
      const mw=tw(m.label||'',fontSize-1)+20;
      txf(m.label||'',cx+4,y+h-4,c.text,'left',fontSize-1);
      cx+=mw;
    }
    return h;
  }

  // ═══ WINDOW RENDERER ══════════════════════════════════════════════════════════
  function renderWindow(win, x, y, w, maxH){
    const c=theme, titleH=ROW()+2;
    const estH = titleH + estimateH(win.children||[]) + 20;
    const h = Math.min(Math.max(titleH+40, estH), maxH);

    // Shadow
    if(c.shadow){ shadow(true); rf(x,y,w,h,c.windowBg); shadow(false); }
    else rf(x,y,w,h,c.windowBg);
    rs(x,y,w,h,c.border);

    // Title bar
    rf(x,y,w,titleH,c.titleActive);
    // Arrows / collapse
    tri(x+5,y+7, x+13,y+7, x+9,y+titleH-6, c.titleText);
    txf(win.title||'Window', x+18, y+titleH-4, c.titleText, 'left', fontSize-1);
    // Close
    const bs=titleH-6;
    rf(x+w-bs-4, y+3, bs, bs, 'rgba(200,60,60,0.75)');
    txf('x', x+w-bs/2-4, y+titleH-5, '#fff', 'center', fontSize-2);

    // Clip content
    const contentY = y+titleH, contentH = h-titleH;
    ctx.save();
    ctx.rect(x+1, contentY, w-2, contentH-1);
    ctx.clip();

    const pad=8;
    const L = new Layout(x+pad, contentY+4, w-pad*2, contentY+contentH-4);

    // Is there a menu bar inside this window?
    const menuBar = win.children?.find(n=>n.type==='menubar');
    if(menuBar){
      const mbH = renderMenuBar(menuBar, x, contentY, w);
      L.y += mbH; L.oy = L.y;
    }

    // Filter out menubar from children before rendering
    const children = (win.children||[]).filter(n=>n.type!=='menubar');
    renderChildrenL(children, L);

    ctx.restore();

    // Scrollbar (if overflow)
    const finalY = L.finalY();
    if(finalY > contentY+contentH){
      const sbH=contentH-4;
      rf(x+w-7, contentY+2, 5, sbH, c.scrollBg);
      const grabH=Math.max(16, sbH*(contentH/Math.max(1,finalY-contentY)));
      rf(x+w-7, contentY+2, 5, grabH, c.scrollGrab);
    }
    // Resize grip
    tri(x+w-12,y+h, x+w,y+h, x+w,y+h-12, c.resizeGrip);
  }

  // ═══ ESTIMATE HEIGHT ══════════════════════════════════════════════════════════
  function estimateH(nodes){
    let h=0;
    for(const n of nodes){
      switch(n.type){
        case 'same_line': break;
        case 'spacing': case 'dummy': h+=8; break;
        case 'separator': case 'separator_text': h+=10; break;
        case 'text': case 'bullet_text': case 'label_text': h+=fontSize+6; break;
        case 'button': case 'checkbox': case 'radio': h+=ROW()+4; break;
        case 'slider_float': case 'slider_int': case 'drag_float': case 'drag_int':
        case 'input_text': case 'input_float': case 'input_int':
        case 'combo': case 'color_edit': case 'selectable': h+=ROW()+4; break;
        case 'progress_bar': h+=ITEM()+5; break;
        case 'plot_lines': case 'plot_histogram': h+=65; break;
        case 'collapsing_header': h+=ITEM()+8+estimateH(n.children||[]); break;
        case 'treenode':          h+=ITEM()+8+estimateH(n.children||[]); break;
        case 'child': h+=120; break;
        case 'tabbar': h+=ROW()+estimateH((n.children?.[0]?.children)||[]); break;
        case 'table':  h+= ROW()*(1+5); break;
        default: h+=ROW()+4;
      }
    }
    return h;
  }

  // ═══ MAIN FRAME ══════════════════════════════════════════════════════════════
  function renderFrame(W, H){
    if(!tree) return;

    // Background
    rf(0, 0, W, H, theme.bg);

    const root = tree;
    if(!root.children?.length){
      txf('No ImGui::Begin() windows found in this file.', W/2, H/2-8, theme.textDisabled, 'center', fontSize);
      txf('Select a .cpp file that calls ImGui::Begin().', W/2, H/2+12, theme.textDisabled, 'center', fontSize-1);
      return;
    }

    // Main menu bar (if any)
    const mainMenuBar = root.children.find(n=>n.type==='mainmenubar');
    let topY = 0;
    if(mainMenuBar){
      const h = renderMenuBar(mainMenuBar, 0, 0, W);
      topY = h;
    }

    // Windows
    const windowNodes = root.children.filter(n=>n.type==='window');
    if(!windowNodes.length){
      txf('No ImGui::Begin() windows found.', W/2, H/2, theme.textDisabled, 'center', fontSize);
      return;
    }

    const pad = 16, gap = 14;
    const maxCols = Math.max(1, Math.floor((W-pad) / (300+gap)));
    const colW = Math.floor((W - pad*2 - gap*(maxCols-1)) / maxCols);

    windowNodes.forEach((win, i) => {
      const col = i % maxCols;
      const row = Math.floor(i / maxCols);

      // Use parsed position/size if available
      let wx = win.nextPos?.x ?? (pad + col*(colW+gap));
      let wy = win.nextPos?.y ?? (topY + pad + row * (Math.min(500,H-topY-pad*2)/Math.max(1,Math.ceil(windowNodes.length/maxCols)) + gap));
      let ww = win.nextSize?.w ?? colW;
      let wh = win.nextSize?.h ?? (H - wy - pad);

      // Clamp
      wx = Math.max(0, Math.min(W-100, wx));
      wy = Math.max(topY, Math.min(H-60, wy));
      ww = Math.max(120, Math.min(W-wx-4, ww));
      wh = Math.max(60, Math.min(H-wy-2, wh));

      renderWindow(win, wx, wy, ww, wh);
    });
  }

  // ═══ PUBLIC API ═══════════════════════════════════════════════════════════════
  function init(canvasEl, fpsDisplay){
    canvas = canvasEl; ctx = canvas.getContext('2d'); fpsEl = fpsDisplay;
  }
  function resize(){
    if(!canvas) return;
    const wrap=canvas.parentElement;
    canvas.width=wrap.clientWidth||800; canvas.height=wrap.clientHeight||500;
  }
  function setTheme(name){ theme = THEMES[name]||THEMES.dark; animVals={}; }
  function setFontSize(s){ fontSize=+s; animVals={}; }
  function loadTree(t2){ tree=t2; animVals={}; }

  function start(){
    if(animId) cancelAnimationFrame(animId);
    const loop=()=>{
      animId=requestAnimationFrame(loop); t++;
      frames++;
      const now=performance.now();
      if(now-fpsLast>=1000){fps=frames;frames=0;fpsLast=now;if(fpsEl)fpsEl.textContent=`${fps} FPS`;}
      resize();
      ctx.clearRect(0,0,canvas.width,canvas.height);
      if(tree){try{renderFrame(canvas.width,canvas.height);}catch(e){}}
    };
    loop();
  }
  function stop(){ if(animId){cancelAnimationFrame(animId);animId=null;} }
  function screenshot(){ return canvas?.toDataURL('image/png'); }
  function getTheme(name){ return THEMES[name]||THEMES.dark; }

  return {init,setTheme,setFontSize,loadTree,start,stop,screenshot,getTheme,THEMES};
})();
