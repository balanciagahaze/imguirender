// app.js — Main controller

(function () {
  'use strict';

  // ─── State ────────────────────────────────────────────────────────────────────
  let projectFiles = [];
  let activeFile   = null;
  let zoom = 1.0;
  let srcSearchMatches = [], srcSearchIdx = 0;
  let bgAnimId = null;

  // ─── DOM ──────────────────────────────────────────────────────────────────────
  const $ = id => document.getElementById(id);
  const landing   = $('landing');
  const workspace = $('workspace');
  const fileList  = $('fileList');
  const paneStats = $('paneStats');
  const tbFilename     = $('tbFilename');
  const parsePill      = $('parsePill');
  const canvasEmpty    = $('canvasEmpty');
  const canvasInner    = $('canvasInner');
  const imguiCanvas    = $('imguiCanvas');
  const srcCode        = $('srcCode');
  const srcInfo        = $('srcInfo');
  const uitreeBody     = $('uitreeBody');
  const callsList      = $('callsList');
  const inspEmpty      = $('inspEmpty');
  const inspBody       = $('inspBody');

  // ─── Init ─────────────────────────────────────────────────────────────────────
  ImGuiRenderer.init(imguiCanvas, $('tbFPS'));
  ImGuiRenderer.start();

  // ─── Background particles (landing) ───────────────────────────────────────────
  {
    const bc = $('bgCanvas');
    if (bc) {
      const bctx = bc.getContext('2d');
      const pts = [];
      const resize=()=>{ bc.width=bc.offsetWidth||window.innerWidth; bc.height=bc.offsetHeight||window.innerHeight; };
      resize(); window.addEventListener('resize', resize);
      for(let i=0;i<50;i++) pts.push({
        x:Math.random()*bc.width, y:Math.random()*bc.height,
        vx:(Math.random()-.5)*.4, vy:(Math.random()-.5)*.4,
        r:Math.random()*1.6+.5, hue:Math.random()>.5?210:265, a:Math.random()*.45+.15
      });
      const loop=()=>{
        bgAnimId=requestAnimationFrame(loop);
        bctx.clearRect(0,0,bc.width,bc.height);
        pts.forEach(p=>{
          p.x+=p.vx; p.y+=p.vy;
          if(p.x<0)p.x=bc.width; if(p.x>bc.width)p.x=0;
          if(p.y<0)p.y=bc.height; if(p.y>bc.height)p.y=0;
          bctx.beginPath(); bctx.arc(p.x,p.y,p.r,0,Math.PI*2);
          bctx.fillStyle=`hsla(${p.hue},78%,65%,${p.a})`; bctx.fill();
        });
        bctx.lineWidth=1;
        for(let i=0;i<pts.length;i++) for(let j=i+1;j<pts.length;j++){
          const dx=pts[i].x-pts[j].x, dy=pts[i].y-pts[j].y;
          const d=Math.sqrt(dx*dx+dy*dy);
          if(d<100){ bctx.strokeStyle=`rgba(88,166,255,${(1-d/100)*.15})`; bctx.beginPath(); bctx.moveTo(pts[i].x,pts[i].y); bctx.lineTo(pts[j].x,pts[j].y); bctx.stroke(); }
        }
      };
      loop();
    }
  }

  // ─── Theme ────────────────────────────────────────────────────────────────────
  document.querySelectorAll('.theme-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.theme-btn').forEach(b=>b.classList.remove('active'));
      btn.classList.add('active');
      ImGuiRenderer.setTheme(btn.dataset.theme);
    });
  });

  // ─── Font scale ───────────────────────────────────────────────────────────────
  const scaleSlider = $('scaleSlider'), scaleVal = $('scaleVal');
  scaleSlider.addEventListener('input', () => {
    ImGuiRenderer.setFontSize(+scaleSlider.value);
    scaleVal.textContent = scaleSlider.value;
  });

  // ─── Zoom ─────────────────────────────────────────────────────────────────────
  const zoomValEl = $('zoomVal');
  function applyZoom() {
    canvasInner.style.transform = `scale(${zoom})`;
    zoomValEl.textContent = Math.round(zoom*100)+'%';
  }
  $('zoomIn').addEventListener('click', ()=>{ zoom=Math.min(3, zoom+0.1); applyZoom(); });
  $('zoomOut').addEventListener('click',()=>{ zoom=Math.max(0.25,zoom-0.1); applyZoom(); });
  $('zoomReset').addEventListener('click',()=>{ zoom=1; applyZoom(); });
  // Ctrl+Wheel zoom
  $('canvasWrap').addEventListener('wheel', e => {
    if (!e.ctrlKey) return; e.preventDefault();
    zoom = Math.max(0.25, Math.min(3, zoom - e.deltaY*0.001));
    applyZoom();
  }, { passive:false });

  // ─── Tabs ─────────────────────────────────────────────────────────────────────
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach(b=>b.classList.remove('active'));
      document.querySelectorAll('.tab-panel').forEach(p=>p.classList.remove('active'));
      btn.classList.add('active');
      $('panel'+capitalize(btn.dataset.panel)).classList.add('active');
    });
  });
  function capitalize(s){ return s.charAt(0).toUpperCase()+s.slice(1); }

  // ─── Toolbar buttons ─────────────────────────────────────────────────────────
  $('btnScreenshot').addEventListener('click', () => {
    const data = ImGuiRenderer.screenshot();
    if (!data) return;
    const a = document.createElement('a');
    a.href = data; a.download = `imgui_${activeFile?.name||'canvas'}_${Date.now()}.png`;
    a.click(); toast('Screenshot saved!','ok');
  });
  $('btnFullscreen').addEventListener('click', () => {
    const w = $('canvasWrap');
    if (!document.fullscreenElement) w.requestFullscreen().catch(()=>{});
    else document.exitFullscreen();
  });
  $('reloadBtn').addEventListener('click', goLanding);

  // ─── Source search ────────────────────────────────────────────────────────────
  const tbSearchWrap   = $('tbSearchWrap');
  const srcSearchInput = $('srcSearch');
  const srcSearchCount = $('srcSearchCount');

  $('btnSearch').addEventListener('click', openSrcSearch);
  document.addEventListener('keydown', e => {
    if (e.ctrlKey && e.key==='f') { e.preventDefault(); openSrcSearch(); }
    if (e.key==='Escape') { closeSrcSearch(); closeCallSearch(); }
    if (e.key==='Enter' && document.activeElement===srcSearchInput) nextSrcMatch(1);
  });
  $('srcSearchPrev').addEventListener('click', ()=>nextSrcMatch(-1));
  $('srcSearchNext').addEventListener('click', ()=>nextSrcMatch(1));
  $('srcSearchClose').addEventListener('click', closeSrcSearch);

  function openSrcSearch(){
    tbSearchWrap.classList.add('visible');
    srcSearchInput.focus();
    // Switch to source tab
    document.querySelectorAll('.tab-btn').forEach(b=>b.classList.remove('active'));
    document.querySelectorAll('.tab-panel').forEach(p=>p.classList.remove('active'));
    document.querySelector('.tab-btn[data-panel="source"]').classList.add('active');
    $('panelSource').classList.add('active');
    runSrcSearch();
  }
  function closeSrcSearch(){
    tbSearchWrap.classList.remove('visible');
    srcSearchInput.value='';
    clearSrcHighlights();
    srcSearchMatches=[]; srcSearchIdx=0;
    srcSearchCount.textContent='';
  }

  srcSearchInput.addEventListener('input', runSrcSearch);

  function runSrcSearch(){
    clearSrcHighlights();
    const q = srcSearchInput.value;
    if (!q || !activeFile) { srcSearchCount.textContent=''; return; }
    const code = srcCode;
    const html = activeFile.highlighted;
    // Find all match positions in plain text
    const plain = activeFile.content;
    srcSearchMatches = [];
    const re = new RegExp(escReg(q), 'gi');
    let m;
    while((m=re.exec(plain))!==null) srcSearchMatches.push({start:m.index,end:m.index+m[0].length,line:lineOf(plain,m.index)});
    srcSearchIdx = 0;
    srcSearchCount.textContent = srcSearchMatches.length ? `${srcSearchIdx+1}/${srcSearchMatches.length}` : 'No matches';
    scrollToSrcMatch(0);
  }
  function nextSrcMatch(dir){
    if(!srcSearchMatches.length) return;
    srcSearchIdx=(srcSearchIdx+dir+srcSearchMatches.length)%srcSearchMatches.length;
    srcSearchCount.textContent=`${srcSearchIdx+1}/${srcSearchMatches.length}`;
    scrollToSrcMatch(srcSearchIdx);
  }
  function scrollToSrcMatch(idx){
    if(!srcSearchMatches.length) return;
    const m=srcSearchMatches[idx];
    // Scroll source to the right line
    const lines=$('srcWrap');
    const lineH=Math.round($('srcPre').scrollHeight/Math.max(1,(activeFile?.content.split('\n').length||1)));
    lines.scrollTop=Math.max(0,(m.line-4)*lineH);
  }
  function clearSrcHighlights(){ /* highlights are CSS-based via selection */ }
  function escReg(s){ return s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'); }
  function lineOf(src,pos){ let n=1; for(let i=0;i<pos;i++) if(src[i]==='\n')n++; return n; }

  // ─── ImGui call search ────────────────────────────────────────────────────────
  const tbCallSearchWrap = $('tbCallSearchWrap');
  const callSearchInput  = $('callSearch');

  $('btnCallSearch').addEventListener('click', ()=>{
    tbCallSearchWrap.classList.toggle('visible');
    if(tbCallSearchWrap.classList.contains('visible')){ callSearchInput.focus(); filterCalls(); }
  });
  $('callSearchClose').addEventListener('click', closeCallSearch);
  function closeCallSearch(){
    tbCallSearchWrap.classList.remove('visible');
    callSearchInput.value='';
    filterCalls();
  }
  callSearchInput.addEventListener('input', filterCalls);
  $('callsFilter').addEventListener('input', filterCalls);

  function filterCalls(){
    const q1=(callSearchInput.value||'').toLowerCase();
    const q2=($('callsFilter').value||'').toLowerCase();
    const q=(q1||q2).toLowerCase();
    document.querySelectorAll('.call-item').forEach(el=>{
      const txt=el.textContent.toLowerCase();
      el.style.display=(!q||txt.includes(q))?'':'none';
    });
    // Update count
    if(q1) $('callSearchCount').textContent=
      Array.from(document.querySelectorAll('.call-item')).filter(e=>e.style.display!=='none').length+' calls';
    else $('callSearchCount').textContent='';
  }

  // ─── File filter ──────────────────────────────────────────────────────────────
  $('fileSearch').addEventListener('input', e => {
    const q=e.target.value.toLowerCase();
    document.querySelectorAll('.fi:not(.dir)').forEach(el=>{
      el.style.display=(!q||el.textContent.toLowerCase().includes(q))?'':'none';
    });
  });

  // ─── Folder picker ────────────────────────────────────────────────────────────
  const dropzone = $('dropzone');
  dropzone.addEventListener('click', ()=>{ if('showDirectoryPicker' in window) $('pickBtn').click(); });
  dropzone.addEventListener('dragover', e=>{ e.preventDefault(); dropzone.classList.add('drag-over'); });
  dropzone.addEventListener('dragleave', ()=>dropzone.classList.remove('drag-over'));
  dropzone.addEventListener('drop', async e => {
    e.preventDefault(); dropzone.classList.remove('drag-over');
    const items=[...(e.dataTransfer.items||[])].filter(i=>i.kind==='file');
    const entries=items.map(i=>i.webkitGetAsEntry?.()).filter(Boolean);
    if(entries.length) loadProject(await readEntries(entries), 'Dropped Project');
  });

  if ('showDirectoryPicker' in window) {
    $('pickBtn').addEventListener('click', async e => {
      e.stopPropagation();
      try {
        const dir = await window.showDirectoryPicker({mode:'read'});
        showLoad('Reading project files…');
        loadProject(await readDir(dir, dir.name), dir.name);
      } catch(err) {
        if(err.name!=='AbortError') toast('Error: '+err.message,'err');
      } finally { hideLoad(); }
    });
  } else {
    $('pickBtn').style.display='none';
    $('fallbackLabel').style.display='block';
    $('fallbackInput').addEventListener('change', async()=>{
      const files=[...$('fallbackInput').files].filter(f=>/\.(cpp|h|hpp|c|cxx|cc)$/i.test(f.name));
      const objs=await Promise.all(files.map(async f=>({ name:f.name, path:f.webkitRelativePath||f.name, content:await f.text() })));
      loadProject(objs, objs[0]?.path.split('/')[0]||'Project');
    });
  }

  async function readDir(handle, base, depth=0) {
    if(depth>4) return [];
    const files=[];
    for await (const entry of handle.values()) {
      const path=base+'/'+entry.name;
      if(entry.kind==='directory') files.push(...await readDir(entry, path, depth+1));
      else if(/\.(cpp|h|hpp|c|cxx|cc)$/i.test(entry.name)){
        const f=await entry.getFile();
        files.push({name:entry.name, path, content:await f.text()});
      }
    }
    return files;
  }
  async function readEntries(entries) {
    const files=[];
    for(const entry of entries){
      if(entry.isFile&&/\.(cpp|h|hpp|c|cxx|cc)$/i.test(entry.name)){
        const f=await new Promise((r,j)=>entry.file(r,j));
        files.push({name:entry.name,path:entry.fullPath,content:await f.text()});
      } else if(entry.isDirectory){
        const reader=entry.createReader();
        const sub=await new Promise((r,j)=>reader.readEntries(r,j));
        files.push(...await readEntries(sub));
      }
    }
    return files;
  }

  // ─── Demo project ─────────────────────────────────────────────────────────────
  $('demoBtn').addEventListener('click', () => {
    const src = DEMO_SOURCE;
    const res = ImGuiParser.parse(src);
    const f = { name:'demo_ui.cpp', path:'demo/demo_ui.cpp', content:src,
      tree:res.tree, calls:res.calls, nodeCount:res.nodeCount, error:res.error,
      highlighted:ImGuiParser.highlightCpp(src) };
    loadProject([f], 'Demo Project');
  });

  // ─── Load project ─────────────────────────────────────────────────────────────
  function loadProject(rawFiles, projName) {
    if (!rawFiles.length) { toast('No .cpp/.h files found','err'); return; }

    projectFiles = rawFiles.map(f => {
      const res = ImGuiParser.parse(f.content);
      return { ...f, tree:res.tree, calls:res.calls, nodeCount:res.nodeCount,
        error:res.error, highlighted:ImGuiParser.highlightCpp(f.content) };
    }).sort((a,b)=>b.calls.length-a.calls.length||a.name.localeCompare(b.name));

    landing.style.display='none';
    workspace.style.display='grid';
    if(bgAnimId){ cancelAnimationFrame(bgAnimId); bgAnimId=null; }

    $('navProject').style.display='flex';
    $('navProjName').textContent=projName;
    const total=projectFiles.reduce((s,f)=>s+f.calls.length,0);
    $('navProjStats').textContent=`${projectFiles.length} files · ${total} calls`;

    buildFileList(projectFiles);
    selectFile(projectFiles.find(f=>f.calls.length>0)||projectFiles[0]);
    toast(`Loaded ${projectFiles.length} files, ${total} ImGui calls`,'ok');
  }

  // ─── File list ────────────────────────────────────────────────────────────────
  function buildFileList(files) {
    fileList.innerHTML='';
    const dirs={};
    files.forEach(f=>{ const d=f.path.split('/').slice(1,-1).join('/')||'.'; (dirs[d]=dirs[d]||[]).push(f); });
    const sortedDirs=Object.keys(dirs).sort();
    sortedDirs.forEach(dir=>{
      if(dir!=='.'&&sortedDirs.length>1){
        const el=document.createElement('div');
        el.className='fi dir';
        el.innerHTML=`<span class="fi-icon">📁</span><span class="fi-name">${dir}</span>`;
        fileList.appendChild(el);
      }
      dirs[dir].forEach(f=>{
        const ext=f.name.split('.').pop().toLowerCase();
        const icon=ext==='h'||ext==='hpp'?'📋':ext==='cpp'||ext==='cxx'?'📝':'📄';
        const bdg=ext==='cpp'||ext==='cxx'?'cpp':ext==='h'?'h':'hpp';
        const ind=(dir!=='.'&&sortedDirs.length>1)?'<span class="fi-indent"></span>':'';
        const cnt=f.calls.length>0?`<span class="fi-badge ${bdg}">${f.calls.length}</span>`:'';
        const el=document.createElement('div');
        el.className='fi'; el.dataset.path=f.path;
        el.innerHTML=`${ind}<span class="fi-icon">${icon}</span><span class="fi-name">${f.name}</span>${cnt}`;
        el.title=`${f.path} · ${f.calls.length} ImGui calls`;
        el.addEventListener('click',()=>selectFile(f));
        fileList.appendChild(el);
        f._el=el;
      });
    });
    const lines=files.reduce((s,f)=>s+(f.content.split('\n').length),0);
    const total=files.reduce((s,f)=>s+f.calls.length,0);
    paneStats.innerHTML=`<span>${files.length} files</span><span>${lines.toLocaleString()} lines</span><span>${total} ImGui calls</span>`;
  }

  // ─── Select file ──────────────────────────────────────────────────────────────
  function selectFile(f) {
    activeFile=f;
    document.querySelectorAll('.fi').forEach(el=>el.classList.remove('active'));
    if(f._el) f._el.classList.add('active');

    tbFilename.textContent=f.path;
    if(f.error){ setPill(`Error: ${f.error}`,'err'); }
    else if(!f.calls.length){ setPill('No ImGui calls','warn'); }
    else { setPill(`${f.calls.length} calls · ${f.nodeCount} nodes`,'ok'); }

    // Canvas
    canvasEmpty.style.display=f.calls.length?'none':'flex';
    ImGuiRenderer.loadTree(f.calls.length?f.tree:null);

    // Source
    srcInfo.textContent=`${f.name}  ·  ${f.content.split('\n').length} lines  ·  ${f.calls.length} ImGui:: calls`;
    srcCode.innerHTML=f.highlighted;

    // UI tree
    buildUITree(f.tree);

    // Calls list
    buildCallsList(f.calls, f.content);

    // Re-run any active search
    if(tbSearchWrap.classList.contains('visible')) runSrcSearch();
    filterCalls();
  }
  function setPill(msg,cls){
    parsePill.textContent=msg;
    parsePill.className='parse-pill '+cls;
  }

  // ─── UI Tree ──────────────────────────────────────────────────────────────────
  function buildUITree(tree) {
    uitreeBody.innerHTML='';
    if(!tree?.children?.length){
      uitreeBody.innerHTML='<div style="padding:14px;color:var(--text3);font-size:.78rem">No nodes found</div>'; return;
    }
    tree.children.forEach(n=>uitreeBody.appendChild(makeUINode(n)));
  }
  const ICONS={window:'🪟',mainmenubar:'🗂',menubar:'🗂',menu:'📋',menuitem:'•',child:'📦',
    button:'🔘',small_button:'⚬',text:'📝',text_colored:'🌈',bullet_text:'•',label_text:'≡',
    separator:'─',separator_text:'─',slider_float:'🎚',slider_int:'🎚',drag_float:'↔',
    drag_int:'↔',checkbox:'☑',radio:'⊙',input_text:'⌨',input_float:'⌨',input_int:'⌨',
    combo:'📑',listbox:'📑',color_edit:'🎨',color_button:'🎨',collapsing_header:'▼',
    treenode:'▶',tabbar:'📑',tabitem:'📄',table:'📊',plot_lines:'📈',plot_histogram:'📊',
    progress_bar:'▓',image:'🖼',image_button:'🖼',selectable:'▣',same_line:'↔',
    columns:'⊞',next_column:'→',spacing:'⬛',
  };
  const KIND_TYPES={window:'Window',mainmenubar:'MainMenuBar',menubar:'MenuBar',menu:'Menu',
    menuitem:'MenuItem',child:'Child',button:'Button',small_button:'SmallButton',
    text:'Text',text_colored:'TextColored',bullet_text:'BulletText',label_text:'LabelText',
    separator:'Separator',separator_text:'SeparatorText',slider_float:'SliderFloat',
    slider_int:'SliderInt',drag_float:'DragFloat',drag_int:'DragInt',
    slider_angle:'SliderAngle',vslider:'VSlider',checkbox:'Checkbox',radio:'RadioButton',
    input_text:'InputText',input_float:'InputFloat',input_int:'InputInt',
    combo:'Combo',listbox:'ListBox',color_edit:'ColorEdit',color_button:'ColorButton',
    collapsing_header:'CollapsingHeader',treenode:'TreeNode',tabbar:'BeginTabBar',
    tabitem:'TabItem',table:'BeginTable',table_row:'TableNextRow',plot_lines:'PlotLines',
    plot_histogram:'PlotHistogram',progress_bar:'ProgressBar',image:'Image',
    image_button:'ImageButton',selectable:'Selectable',same_line:'SameLine',
    columns:'Columns',next_column:'NextColumn',spacing:'Spacing',dummy:'Dummy',
    indent:'Indent',unindent:'Unindent',end_columns:'EndColumns',
  };
  function makeUINode(node, depth=0){
    const el=document.createElement('div');
    el.className='un'; el.dataset.k=node.kind||node.type;
    const icon=ICONS[node.type]||'○';
    const typeName=KIND_TYPES[node.type]||node.type;
    const lbl=node.title||node.label||node.text||node.id||typeName;
    const hdr=document.createElement('div');
    hdr.className='un-hdr';
    hdr.innerHTML=`<span class="un-ic">${icon}</span><span class="un-label" title="${escHtml(lbl)}">${escHtml(lbl.length>30?lbl.slice(0,30)+'…':lbl)}</span><span class="un-type">${typeName}</span>`;
    el.appendChild(hdr);
    hdr.addEventListener('click',()=>{ hdr.classList.toggle('selected'); showInspector(node); });
    const children=node.children||[];
    if(children.length){
      const ch=document.createElement('div'); ch.className='un-ch';
      children.forEach(c=>ch.appendChild(makeUINode(c,depth+1)));
      el.appendChild(ch);
      let open=depth<2;
      if(!open) ch.style.display='none';
      hdr.addEventListener('click',()=>{ open=!open; ch.style.display=open?'':'none'; });
    }
    return el;
  }

  // ─── Inspector ────────────────────────────────────────────────────────────────
  function showInspector(node){
    inspEmpty.style.display='none'; inspBody.style.display='block';
    const typeName=KIND_TYPES[node.type]||node.type;
    const rows=[];
    const row=(k,v,cls='')=>rows.push(`<div class="insp-row"><span class="insp-key">${k}</span><span class="insp-val ${cls}">${escHtml(String(v))}</span></div>`);
    rows.push(`<div class="insp-type">ImGui::${typeName}</div>`);
    if(node.title  !=null) row('title',   node.title, 's');
    if(node.label  !=null) row('label',   node.label, 's');
    if(node.text   !=null) row('text',    node.text,  's');
    if(node.id     !=null) row('id',      node.id,    's');
    if(node.hint   !=null) row('hint',    node.hint,  's');
    if(node.preview!=null) row('preview', node.preview,'s');
    if(node.min    !=null) row('min',     node.min,   'n');
    if(node.max    !=null) row('max',     node.max,   'n');
    if(node.frac   !=null) row('frac',    node.frac,  'n');
    if(node.columns!=null) row('columns', node.columns,'n');
    if(node.count  !=null) row('count',   node.count, 'n');
    if(node.selected!=null)row('selected',node.selected,'b');
    if(node.nextPos) row('nextPos', `${node.nextPos.x}, ${node.nextPos.y}`, 'n');
    if(node.nextSize)row('nextSize',`${node.nextSize.w} × ${node.nextSize.h}`,'n');
    if(node.kind   ) row('kind',    node.kind,  '');
    if(node.args?.length){
      rows.push(`<div class="insp-row" style="padding-top:6px;border-top:1px solid var(--border)"><span class="insp-key">raw args (${node.args.length})</span></div>`);
      node.args.forEach((a,i)=>row(`  [${i}]`,a.length>40?a.slice(0,40)+'…':a,'s'));
    }
    const ccount=(node.children||[]).length;
    if(ccount) row('children', ccount, 'n');
    inspBody.innerHTML=rows.join('');
    // Switch to inspector
    activateTab('inspector');
  }
  function activateTab(name){
    document.querySelectorAll('.tab-btn').forEach(b=>b.classList.remove('active'));
    document.querySelectorAll('.tab-panel').forEach(p=>p.classList.remove('active'));
    document.querySelector(`.tab-btn[data-panel="${name}"]`).classList.add('active');
    $('panel'+capitalize(name)).classList.add('active');
  }

  // ─── Calls list ───────────────────────────────────────────────────────────────
  function buildCallsList(calls, source) {
    callsList.innerHTML='';
    calls.forEach(call=>{
      const el=document.createElement('div');
      el.className='call-item';
      const argStr=call.args.map(a=>a.length>30?a.slice(0,30)+'…':a).join(', ');
      el.innerHTML=`<span class="call-ln">${call.line}</span><span class="call-fn">ImGui::${escHtml(call.func)}</span><span class="call-args">(${escHtml(argStr)})</span>`;
      el.title=`Line ${call.line}: ImGui::${call.func}(${call.args.join(', ')})`;
      el.addEventListener('click', ()=>{
        // Jump to line in source panel
        activateTab('source');
        const lineH=Math.round($('srcWrap').scrollHeight/Math.max(1,source.split('\n').length));
        $('srcWrap').scrollTop=Math.max(0,(call.line-4)*lineH);
      });
      callsList.appendChild(el);
    });
  }

  // ─── Landing ──────────────────────────────────────────────────────────────────
  function goLanding(){
    workspace.style.display='none'; landing.style.display='flex';
    $('navProject').style.display='none';
    projectFiles=[]; activeFile=null;
    ImGuiRenderer.loadTree(null);
  }

  // ─── Loading ──────────────────────────────────────────────────────────────────
  let loadEl=null;
  function showLoad(msg='Loading…'){
    if(!loadEl){ loadEl=document.createElement('div'); loadEl.className='loading';
      loadEl.innerHTML=`<div class="spin"></div><div class="loading-txt"></div>`;
      document.body.appendChild(loadEl); }
    loadEl.querySelector('.loading-txt').textContent=msg;
    loadEl.style.display='flex';
  }
  function hideLoad(){ if(loadEl) loadEl.style.display='none'; }

  // ─── Toast ────────────────────────────────────────────────────────────────────
  let toastTimer;
  function toast(msg, type='info'){
    const el=$('toast');
    el.textContent=msg; el.className=`toast show ${type}`;
    clearTimeout(toastTimer);
    toastTimer=setTimeout(()=>el.classList.remove('show'),3000);
  }

  function escHtml(s){ return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }

  // ═══ DEMO SOURCE ═════════════════════════════════════════════════════════════
  const DEMO_SOURCE = `
#include "imgui.h"
#include "imgui_impl_glfw.h"

static bool show_demo   = true;
static bool vsync       = true;
static float clearColor[4] = {0.1f, 0.1f, 0.18f, 1.0f};
static float gamma      = 2.2f;
static int   msaa       = 4;
static float camFov     = 60.0f;
static float masterVol  = 0.8f;
static float musicVol   = 0.6f;
static bool  muted      = false;

void RenderUI(float fps) {
    // ── Main menu bar ─────────────────────────────────────────────────────────
    if (ImGui::BeginMainMenuBar()) {
        if (ImGui::BeginMenu("File")) {
            ImGui::MenuItem("New Project",  "Ctrl+N");
            ImGui::MenuItem("Open Project", "Ctrl+O");
            ImGui::MenuItem("Save",         "Ctrl+S");
            ImGui::Separator();
            ImGui::MenuItem("Exit", "Alt+F4");
            ImGui::EndMenu();
        }
        if (ImGui::BeginMenu("Edit")) {
            ImGui::MenuItem("Undo", "Ctrl+Z");
            ImGui::MenuItem("Redo", "Ctrl+Y");
            ImGui::Separator();
            ImGui::MenuItem("Preferences…");
            ImGui::EndMenu();
        }
        if (ImGui::BeginMenu("View")) {
            ImGui::MenuItem("Show Grid",     "", &show_demo);
            ImGui::MenuItem("Show Console",  "", &show_demo);
            ImGui::MenuItem("Show Profiler", "", &show_demo);
            ImGui::EndMenu();
        }
        if (ImGui::BeginMenu("Help")) {
            ImGui::MenuItem("Documentation");
            ImGui::MenuItem("About");
            ImGui::EndMenu();
        }
        ImGui::EndMainMenuBar();
    }

    // ── Settings window ───────────────────────────────────────────────────────
    ImGui::SetNextWindowPos(ImVec2(20, 40), ImGuiCond_Once);
    ImGui::SetNextWindowSize(ImVec2(420, 520), ImGuiCond_Once);
    ImGui::Begin("Settings");

    // Sidebar + content using Columns
    ImGui::Columns(2, "settings_cols", true);
    ImGui::SetColumnWidth(0, 120.0f);

    // Left sidebar: Selectable tabs
    if (ImGui::Selectable("Rendering", true))  {}
    if (ImGui::Selectable("Camera",    false)) {}
    if (ImGui::Selectable("Audio",     false)) {}
    if (ImGui::Selectable("Input",     false)) {}
    if (ImGui::Selectable("Network",   false)) {}

    ImGui::NextColumn();

    // Right: content
    ImGui::SeparatorText("Rendering");
    ImGui::ColorEdit4("Clear Color", clearColor);
    ImGui::SliderFloat("Gamma",      &gamma,  0.5f, 3.0f);
    ImGui::SliderInt("MSAA Samples", &msaa,   1, 16);
    ImGui::Checkbox("V-Sync",        &vsync);
    ImGui::Checkbox("Wireframe",     &show_demo);
    ImGui::Separator();
    ImGui::SliderFloat("Shadow Bias", &gamma, 0.0f, 0.01f);
    ImGui::SliderFloat("Bloom Intensity", &masterVol, 0.0f, 2.0f);
    ImGui::Checkbox("SSAO",          &vsync);
    ImGui::Checkbox("HDR",           &show_demo);

    ImGui::Columns(1);

    if (ImGui::Button("Apply"))  {}
    ImGui::SameLine();
    if (ImGui::Button("Cancel")) {}
    ImGui::SameLine();
    if (ImGui::Button("Defaults")) {}

    ImGui::End();

    // ── Entity Inspector ──────────────────────────────────────────────────────
    ImGui::SetNextWindowPos(ImVec2(460, 40), ImGuiCond_Once);
    ImGui::SetNextWindowSize(ImVec2(300, 500), ImGuiCond_Once);
    ImGui::Begin("Entity Inspector");

    ImGui::Text("Entity: Player (ID #42)");
    ImGui::Separator();

    if (ImGui::CollapsingHeader("Transform")) {
        static float pos[3]={10.5f,0.0f,-3.2f};
        static float rot[3]={0.0f,45.0f,0.0f};
        ImGui::DragFloat("Pos X", &pos[0], 0.1f, -1000.f, 1000.f);
        ImGui::DragFloat("Pos Y", &pos[1], 0.1f, -1000.f, 1000.f);
        ImGui::DragFloat("Pos Z", &pos[2], 0.1f, -1000.f, 1000.f);
        ImGui::SliderFloat("Rot Y", &rot[1], 0.0f, 360.0f);
    }
    if (ImGui::CollapsingHeader("Rigidbody")) {
        static float mass=70.f, friction=0.5f;
        static bool kinematic=false, gravity=true;
        ImGui::SliderFloat("Mass",     &mass,     0.1f, 1000.0f);
        ImGui::SliderFloat("Friction", &friction, 0.0f, 1.0f);
        ImGui::Checkbox("Kinematic",   &kinematic);
        ImGui::Checkbox("Use Gravity", &gravity);
    }
    if (ImGui::CollapsingHeader("Mesh Renderer")) {
        static bool castShadows=true, receiveShadows=true;
        ImGui::Checkbox("Cast Shadows",    &castShadows);
        ImGui::Checkbox("Receive Shadows", &receiveShadows);
        ImGui::ColorEdit3("Material Color", clearColor);
    }
    if (ImGui::CollapsingHeader("Scripts")) {
        ImGui::Text("PlayerController.cs");
        ImGui::Text("HealthComponent.cs");
        if (ImGui::Button("+ Add Script")) {}
    }

    ImGui::Separator();
    ImGui::Checkbox("Active",       &show_demo);
    ImGui::SameLine();
    ImGui::Checkbox("Static",       &muted);
    ImGui::Separator();
    if (ImGui::Button("Delete"))    {}
    ImGui::SameLine();
    if (ImGui::Button("Duplicate")) {}

    ImGui::End();

    // ── Profiler ──────────────────────────────────────────────────────────────
    ImGui::SetNextWindowPos(ImVec2(780, 40), ImGuiCond_Once);
    ImGui::SetNextWindowSize(ImVec2(340, 260), ImGuiCond_Once);
    ImGui::Begin("Profiler");

    char buf[32]; sprintf(buf, "%.1f FPS", fps);
    ImGui::Text(buf);
    ImGui::Separator();
    ImGui::PlotLines("Frame Time",  frameTimes, 90, 0, "ms", 0.0f, 50.0f);
    ImGui::PlotHistogram("GPU Load", gpuLoad, 30, 0, nullptr, 0.0f, 1.0f);
    ImGui::Separator();
    ImGui::Text("Draw Calls: 142");
    ImGui::Text("Triangles:  284,912");
    ImGui::ProgressBar(0.72f, ImVec2(-1,0), "GPU 72%");
    ImGui::ProgressBar(0.43f, ImVec2(-1,0), "CPU 43%");
    ImGui::ProgressBar(0.31f, ImVec2(-1,0), "RAM 31%");

    ImGui::End();
}
`.trim();

})();
