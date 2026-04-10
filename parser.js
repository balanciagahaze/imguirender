// parser.js — ImGui C++ source parser (faithful)

const ImGuiParser = (() => {

  // ─── Strip comments, preserve string literals and line numbers ───────────────
  function stripComments(src) {
    let r = ''; let i = 0;
    while (i < src.length) {
      if (src[i]==='/' && src[i+1]==='/') {
        while (i<src.length && src[i]!=='\n') i++;
        r += '\n'; continue;
      }
      if (src[i]==='/' && src[i+1]==='*') {
        i += 2;
        while (i<src.length && !(src[i]==='*' && src[i+1]==='/')) {
          r += src[i]==='\n' ? '\n' : ' '; i++;
        }
        i += 2; continue;
      }
      if (src[i]==='"') {
        r += src[i++];
        while (i<src.length && src[i]!=='"') {
          if (src[i]==='\\') { r+=src[i++]; }
          r+=src[i++];
        }
        r+=src[i++]||''; continue;
      }
      r+=src[i++];
    }
    return r;
  }

  // ─── Parse argument list starting at '(' ─────────────────────────────────────
  function parseArgs(src, fromIdx) {
    let depth=0, i=fromIdx, cur='', args=[];
    while (i < src.length) {
      const ch = src[i];
      if (ch==='(') { depth++; if(depth>1) cur+=ch; i++; continue; }
      if (ch===')') { depth--; if(depth===0){ args.push(cur.trim()); break; } cur+=ch; i++; continue; }
      if (ch===',' && depth===1) { args.push(cur.trim()); cur=''; i++; continue; }
      cur+=ch; i++;
    }
    return { args, end: i+1 };
  }

  // ─── Extract first quoted string from arg ─────────────────────────────────────
  function qs(raw) {
    const m = raw ? raw.match(/"((?:\\.|[^"\\])*)"/) : null;
    return m ? m[1] : null;
  }

  // ─── Parse a float/int from arg string ───────────────────────────────────────
  function pf(s) {
    if (!s) return null;
    // Handle ImVec2(x, y) — extract first number
    const vm = s.match(/ImVec2\s*\(\s*([\d.\-+e]+)/);
    if (vm) return parseFloat(vm[1]);
    const n = parseFloat(s.replace(/f$/,'').trim());
    return isNaN(n) ? null : n;
  }

  // ─── Extract ImVec2 or value pair ─────────────────────────────────────────────
  function pVec2(s) {
    if (!s) return null;
    const m = s.match(/ImVec2\s*\(\s*([\d.\-+e]+)\s*,\s*([\d.\-+e]+)/);
    if (m) return { x: parseFloat(m[1]), y: parseFloat(m[2]) };
    return null;
  }

  // ─── Get line number of position in source ────────────────────────────────────
  function lineOfPos(src, pos) {
    let n = 1;
    for (let i=0; i<pos && i<src.length; i++) if(src[i]==='\n') n++;
    return n;
  }

  // ─── Find all ImGui:: calls in source ────────────────────────────────────────
  function findCalls(stripped, original) {
    const calls = [];
    // Also handle ImGui_ namespace aliases (some projects alias ImGui to ig etc.)
    const re = /\bImGui\s*::\s*(\w+)\s*\(/g;
    let m;
    while ((m = re.exec(stripped)) !== null) {
      const { args, end } = parseArgs(stripped, m.index + m[0].length - 1);
      calls.push({
        func: m[1],
        args,
        pos: m.index,
        line: lineOfPos(original, m.index),
        raw: m[0] + '(' + args.join(', ') + ')',
      });
    }
    return calls;
  }

  // ─── Build UI node tree from call list ───────────────────────────────────────
  function buildTree(calls) {
    const root = { type:'root', children:[] };
    const stack = [root];
    // Style color stack
    const styleColorStack = [];
    // NextWindow context
    let nextPos = null, nextSize = null, nextBgAlpha = null;

    function cur() { return stack[stack.length-1]; }
    function addChild(n) {
      if (!cur().children) cur().children = [];
      cur().children.push(n);
      return n;
    }
    function pushNode(n) {
      addChild(n); stack.push(n);
      return n;
    }
    function pop(kinds) {
      if (stack.length>1 && (!kinds || kinds.includes(cur().kind||cur().type))) stack.pop();
    }

    for (const call of calls) {
      const { func, args } = call;
      const label = qs(args[0]) ?? args[0] ?? '';

      switch (func) {

        // ── Window ──────────────────────────────────────────────────────────
        case 'Begin': {
          const win = pushNode({
            type:'window', kind:'window', title: qs(args[0])||args[0]||'Window',
            children:[], nextPos, nextSize, nextBgAlpha,
            styleColors: [...styleColorStack],
          });
          nextPos=null; nextSize=null; nextBgAlpha=null;
          break;
        }
        case 'End': pop(['window']); break;

        case 'BeginChild': {
          pushNode({ type:'child', kind:'child', id:qs(args[0])||args[0]||'', children:[] });
          break;
        }
        case 'EndChild': pop(['child']); break;

        // ── NextWindow ──────────────────────────────────────────────────────
        case 'SetNextWindowPos': {
          const v = pVec2(args[0]);
          if (v) nextPos = v;
          break;
        }
        case 'SetNextWindowSize': {
          const v = pVec2(args[0]);
          if (v) nextSize = { w: v.x, h: v.y };
          break;
        }
        case 'SetNextWindowBgAlpha': {
          nextBgAlpha = pf(args[0]);
          break;
        }
        case 'SetNextWindowCollapsed':
        case 'SetNextWindowFocus':
        case 'SetNextWindowContentSize': break;

        // ── MenuBar ─────────────────────────────────────────────────────────
        case 'BeginMainMenuBar':
          pushNode({ type:'mainmenubar', kind:'menubar', children:[] }); break;
        case 'EndMainMenuBar': pop(['menubar']); break;
        case 'BeginMenuBar':
          pushNode({ type:'menubar', kind:'menubar', children:[] }); break;
        case 'EndMenuBar': pop(['menubar']); break;
        case 'BeginMenu':
          pushNode({ type:'menu', kind:'menu', label, children:[] }); break;
        case 'EndMenu': pop(['menu']); break;
        case 'MenuItem':
          addChild({ type:'menuitem', kind:'menuitem', label,
            shortcut: qs(args[1])||'', selected: args[2]==='true', args }); break;

        // ── TabBar ──────────────────────────────────────────────────────────
        case 'BeginTabBar':
          pushNode({ type:'tabbar', kind:'tab', id:label, children:[] }); break;
        case 'EndTabBar': pop(['tab']); break;
        case 'BeginTabItem':
          pushNode({ type:'tabitem', kind:'tab', label, children:[] }); break;
        case 'EndTabItem': pop(['tabitem']); break;

        // ── Tree ────────────────────────────────────────────────────────────
        case 'TreeNode': case 'TreeNodeEx':
          pushNode({ type:'treenode', kind:'header', label, children:[] }); break;
        case 'TreePop': pop(['header','treenode']); break;
        case 'CollapsingHeader':
          addChild({ type:'collapsing_header', kind:'header', label, children:[], args }); break;

        // ── Table ───────────────────────────────────────────────────────────
        case 'BeginTable': {
          const cols = Math.max(1, pf(args[1])||3);
          pushNode({ type:'table', kind:'table', id:label, columns:cols, headers:[], children:[] });
          break;
        }
        case 'EndTable': pop(['table']); break;
        case 'TableSetupColumn':
          if (cur().kind==='table') cur().headers.push(label);
          break;
        case 'TableHeadersRow': break;
        case 'TableNextRow':
          addChild({ type:'table_row', kind:'row', cells:[] }); break;
        case 'TableSetColumnIndex': case 'TableNextColumn': break;

        // ── Combo ───────────────────────────────────────────────────────────
        case 'BeginCombo':
          pushNode({ type:'combo', kind:'combo', label, preview:qs(args[1])||'', children:[] }); break;
        case 'EndCombo': pop(['combo']); break;
        case 'Combo':
          addChild({ type:'combo', kind:'combo', label, preview:qs(args[1])||'...', args }); break;

        // ── Columns (legacy) ─────────────────────────────────────────────────
        case 'Columns': {
          const n = pf(args[0])??2;
          addChild({ type:'columns', kind:'layout', count: Math.max(1,n), args });
          if (n<=1) addChild({ type:'end_columns', kind:'layout', args });
          break;
        }
        case 'NextColumn':
          addChild({ type:'next_column', kind:'layout', args }); break;

        // ── Widgets ─────────────────────────────────────────────────────────
        case 'Text': case 'TextUnformatted':
          addChild({ type:'text', kind:'text', text:label, args }); break;
        case 'TextColored':
          addChild({ type:'text_colored', kind:'text', text:qs(args[1])||args[1]||'', color:args[0], args }); break;
        case 'TextWrapped':
          addChild({ type:'text_wrapped', kind:'text', text:label, args }); break;
        case 'LabelText':
          addChild({ type:'label_text', kind:'text', label, value:qs(args[1])||args[1]||'', args }); break;
        case 'BulletText':
          addChild({ type:'bullet_text', kind:'text', text:label, args }); break;
        case 'SeparatorText':
          addChild({ type:'separator_text', kind:'separator', text:label, args }); break;

        case 'Button':
          addChild({ type:'button', kind:'button', label, args }); break;
        case 'SmallButton':
          addChild({ type:'small_button', kind:'button', label, args }); break;
        case 'InvisibleButton':
          addChild({ type:'button', kind:'button', label:'[Invisible]', args }); break;
        case 'ArrowButton':
          addChild({ type:'button', kind:'button', label:'▶', args }); break;
        case 'ImageButton':
          addChild({ type:'image_button', kind:'button', label:'[Image]', args }); break;

        case 'Selectable':
          addChild({ type:'selectable', kind:'selectable',
            label, selected: args[1]==='true', args }); break;
        case 'ListBox':
          addChild({ type:'listbox', kind:'combo', label, args }); break;

        case 'Checkbox': case 'CheckboxFlags':
          addChild({ type:'checkbox', kind:'checkbox', label, args }); break;
        case 'RadioButton':
          addChild({ type:'radio', kind:'checkbox', label, selected:args[2]==='true', args }); break;

        case 'SliderFloat': case 'SliderFloat2': case 'SliderFloat3': case 'SliderFloat4':
          addChild({ type:'slider_float', kind:'slider', label,
            min:pf(args[2])??0, max:pf(args[3])??1, args }); break;
        case 'SliderInt': case 'SliderInt2': case 'SliderInt3':
          addChild({ type:'slider_int', kind:'slider', label,
            min:pf(args[2])??0, max:pf(args[3])??100, args }); break;
        case 'SliderAngle':
          addChild({ type:'slider_angle', kind:'slider', label,
            min:pf(args[2])??-180, max:pf(args[3])??180, args }); break;
        case 'VSliderFloat': case 'VSliderInt':
          addChild({ type:'vslider', kind:'slider', label, min:pf(args[3])??0, max:pf(args[4])??1, args }); break;
        case 'DragFloat': case 'DragFloat2': case 'DragFloat3': case 'DragFloat4':
          addChild({ type:'drag_float', kind:'slider', label,
            min:pf(args[3])??0, max:pf(args[4])??1, args }); break;
        case 'DragInt': case 'DragInt2':
          addChild({ type:'drag_int', kind:'slider', label,
            min:pf(args[3])??0, max:pf(args[4])??100, args }); break;

        case 'InputText': case 'InputTextMultiline':
          addChild({ type:'input_text', kind:'input', label, hint:'', args }); break;
        case 'InputTextWithHint':
          addChild({ type:'input_text', kind:'input', label, hint:qs(args[1])||'', args }); break;
        case 'InputFloat': case 'InputFloat2': case 'InputFloat3': case 'InputFloat4':
          addChild({ type:'input_float', kind:'input', label, args }); break;
        case 'InputInt': case 'InputInt2':
          addChild({ type:'input_int', kind:'input', label, args }); break;

        case 'ColorEdit3': case 'ColorEdit4':
        case 'ColorPicker3': case 'ColorPicker4':
          addChild({ type:'color_edit', kind:'color', label, args }); break;
        case 'ColorButton':
          addChild({ type:'color_button', kind:'color', label, args }); break;

        case 'Image':
          addChild({ type:'image', kind:'image', args }); break;

        case 'PlotLines':
          addChild({ type:'plot_lines', kind:'plot', label, args }); break;
        case 'PlotHistogram':
          addChild({ type:'plot_histogram', kind:'plot', label, args }); break;

        case 'ProgressBar': {
          const frac = pf(args[0])??0.5;
          addChild({ type:'progress_bar', kind:'progress', frac, label:qs(args[2])||'', args }); break;
        }
        case 'Separator':
          addChild({ type:'separator', kind:'separator', args }); break;
        case 'SameLine': {
          const offset = pf(args[0]), spacing = pf(args[1]);
          addChild({ type:'same_line', kind:'layout', offset, spacing, args }); break;
        }
        case 'Spacing':
          addChild({ type:'spacing', kind:'layout', args }); break;
        case 'Dummy':
          addChild({ type:'dummy', kind:'layout', args }); break;
        case 'Indent':
          addChild({ type:'indent', kind:'layout', args }); break;
        case 'Unindent':
          addChild({ type:'unindent', kind:'layout', args }); break;

        case 'PushStyleColor': {
          styleColorStack.push({ col: args[0], val: args[1] });
          break;
        }
        case 'PopStyleColor': {
          const n = Math.max(1, pf(args[0])||1);
          for (let i=0;i<n;i++) styleColorStack.pop();
          break;
        }

        // Often no visual output needed
        case 'PushStyleVar': case 'PopStyleVar':
        case 'PushID': case 'PopID':
        case 'SetNextItemWidth':
        case 'SetColumnWidth': case 'SetColumnOffset':
        case 'BeginGroup': case 'EndGroup':
        case 'AlignTextToFramePadding':
        case 'SetItemDefaultFocus':
        case 'SetKeyboardFocusHere':
        case 'SetScrollHereY': case 'SetScrollPosX':
        case 'OpenPopup': case 'CloseCurrentPopup':
        case 'BeginPopup': case 'EndPopup':
        case 'BeginDragDropSource': case 'EndDragDropSource':
        case 'BeginDragDropTarget': case 'EndDragDropTarget':
        case 'BeginDisabled': case 'EndDisabled':
        case 'PushItemWidth': case 'PopItemWidth':
        case 'SeparatorEx':
          break;

        default:
          break;
      }
    }
    return root;
  }

  // ─── Count nodes in tree ────────────────────────────────────────────────────
  function countNodes(node) {
    let n = node.type!=='root' ? 1 : 0;
    for (const ch of (node.children||[])) n += countNodes(ch);
    return n;
  }

  // ─── Main parse entry ───────────────────────────────────────────────────────
  function parse(source) {
    try {
      const stripped = stripComments(source);
      const calls = findCalls(stripped, source);
      const tree = buildTree(calls);
      return { tree, calls, nodeCount: countNodes(tree), error: null };
    } catch (e) {
      return { tree:{type:'root',children:[]}, calls:[], nodeCount:0, error: e.message };
    }
  }

  // ─── Syntax highlighter ─────────────────────────────────────────────────────
  const KW = new Set(['if','else','for','while','do','switch','case','break','continue',
    'return','true','false','nullptr','null','void','static','auto','const','struct',
    'class','namespace','using','include','define','ifdef','ifndef','endif','elif',
    'pragma','template','typename','inline','virtual','override','public','private',
    'protected','new','delete','this','operator','explicit','friend','mutable','noexcept']);
  const TYPES = new Set(['bool','int','float','double','char','unsigned','long','short',
    'size_t','uint8_t','uint16_t','uint32_t','uint64_t','int8_t','int16_t','int32_t','int64_t',
    'std','string','vector','map','unordered_map','set','pair','unique_ptr','shared_ptr',
    'ImVec2','ImVec4','ImColor','ImDrawList','ImFont','ImFontAtlas','ImGuiIO','ImGuiStyle',
    'ImGuiContext','ImGuiWindowFlags','ImGuiInputTextFlags','ImGuiTreeNodeFlags',
    'ImGuiSelectableFlags','ImGuiTableFlags','ImGuiTabBarFlags','ImGuiColorEditFlags',
    'ImGuiComboFlags','ImGuiBackendFlags','ImGuiConfigFlags','ImTextureID']);

  function highlightCpp(source) {
    const lines = source.split('\n');
    return lines.map((line, i) => {
      const ln = String(i+1).padStart(5,' ');
      const hasImGui = /ImGui\s*::/.test(line);
      const hl = tokenizeLine(line);
      const cls = hasImGui ? 'hl' : '';
      return `<span style="color:#484f58;user-select:none">${ln} </span><span class="${cls}">${hl}\n</span>`;
    }).join('');
  }

  function tokenizeLine(line) {
    let r='', i=0;
    while (i < line.length) {
      // Line comment
      if (line[i]==='/' && line[i+1]==='/') {
        r+=`<span class="cm">${esc(line.slice(i))}</span>`; break;
      }
      // String
      if (line[i]==='"') {
        let j=i+1;
        while(j<line.length && line[j]!=='"'){if(line[j]==='\\')j++;j++;}
        r+=`<span class="st">${esc(line.slice(i,j+1))}</span>`;
        i=j+1; continue;
      }
      // Char
      if (line[i]==="'") {
        let j=i+1;
        while(j<line.length&&line[j]!=="'"){if(line[j]==='\\')j++;j++;}
        r+=`<span class="st">${esc(line.slice(i,j+1))}</span>`;
        i=j+1; continue;
      }
      // Number
      if (/\d/.test(line[i])&&(i===0||/[\s\(,=+\-\*\/&|^~<>!]/.test(line[i-1]))) {
        let j=i;
        while(j<line.length&&/[\d.xXa-fA-FuUlLfF]/.test(line[j]))j++;
        r+=`<span class="nm">${esc(line.slice(i,j))}</span>`; i=j; continue;
      }
      // Preprocessor
      if (line[i]==='#'&&i===line.search(/\S/)) {
        r+=`<span class="kw">${esc(line.slice(i))}</span>`; break;
      }
      // Identifier
      if (/[a-zA-Z_]/.test(line[i])) {
        let j=i;
        while(j<line.length&&/\w/.test(line[j]))j++;
        const word=line.slice(i,j);
        // ImGui:: call
        if(word==='ImGui'&&line[j]===':'&&line[j+1]===':'){
          let k=j+2;
          while(k<line.length&&/\w/.test(line[k]))k++;
          r+=`<span class="ig">ImGui::${esc(line.slice(j+2,k))}</span>`;
          i=k; continue;
        }
        if(KW.has(word))      r+=`<span class="kw">${esc(word)}</span>`;
        else if(TYPES.has(word)||/^Im[A-Z]/.test(word)) r+=`<span class="ty">${esc(word)}</span>`;
        else r+=esc(word);
        i=j; continue;
      }
      if(/[{}()\[\];,.]/.test(line[i])) r+=`<span class="pn">${esc(line[i])}</span>`;
      else r+=esc(line[i]);
      i++;
    }
    return r;
  }

  function esc(s){ return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }

  return { parse, highlightCpp, countNodes };
})();
