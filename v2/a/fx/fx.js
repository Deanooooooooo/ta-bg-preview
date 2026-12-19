(() => {
  'use strict';
  const base = new URL('.', document.currentScript.src);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const hover = matchMedia('(hover: hover) and (pointer: fine)');

  // Each photograph's life. Masks are in image space: R water or mist, G foliage that sways, B sky whose clouds drift.
  // water: 1 lagoon light, 2 rippled reflections; wp = horizon (uv.y), strength, light, speed.
  const SCENES = {
    maldives:   {mask:'lagoon', water:1, wp:[.32,1,1,1], bounds:[0,.32,1,1], mobileMask:1},
    seychelles: {mask:'seychelles', water:1, wp:[.56,.95,.9,1], sway:7, bounds:[0,0,1,1], mobileMask:1},
    alps:       {snow:1, spin:[.615,.058,1,0], bounds:[0,0,1,1]},
    kyoto:      {mask:'kyoto', sway:4.5, leaves:14, bounds:[0,0,1,1]},
    dubai:      {mask:'dubai', water:2, wp:[.737,1,.7,1], bounds:[0,.72,1,1]},
    borabora:   {mask:'borabora-hero', water:1, wp:[.715,1.1,1.05,1], bounds:[0,.7,1,1], mobileMask:1},
    'insp-borabora': {mask:'borabora', water:1, wp:[.72,1.15,1.1,1], bounds:[0,.7,1,1]},
    mauritius:  {mask:'mauritius', water:2, wp:[.4,2,1.5,.9], bounds:[0,.38,1,1]},
    sardinia:   {mask:'sardinia', water:1, wp:[.3,1.5,1.2,.9], bounds:[0,.26,1,1]},
    stmoritz:   {mask:'stmoritz', water:2, wp:[.49,2.2,1.5,.9], bounds:[0,.47,1,1]},
    courchevel: {snow:.9, bounds:[0,0,1,1]},
    gstaad:     {snow:.9, bounds:[0,0,1,1]}
  };

  // Top-left texture coordinates. Restrict rasterization to the scene's band.
  const vertex = `
    attribute vec2 corner;
    uniform vec4 crop, bounds;
    varying vec2 uv;
    void main() {
      uv = mix(max(crop.xy,bounds.xy), min(crop.xy+crop.zw,bounds.zw), corner);
      vec2 p = (uv-crop.xy)/crop.zw;
      gl_Position = vec4(p*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);
    }`;
  const fragment = `
    #ifdef GL_ES
    precision highp float;
    #endif
    varying vec2 uv;
    uniform sampler2D photo, matte, field;
    uniform float seconds, sway, sky, snow, leaves;
    uniform int water, mist;
    uniform vec2 size, view;
    uniform vec4 crop, wp, spin;

    // Smoothly interpolate four independent channels of random samples.
    vec4 noise4c(vec2 p) {
      vec2 f = fract(p);
      return texture2D(field,(floor(p)+f*f*(3.-2.*f)+.5)/256.);
    }
    vec4 hash(vec2 cell) { return texture2D(field,(floor(cell)+.5)/256.); }

    vec3 lagoon(vec2 p, vec3 still) {
      float depth = smoothstep(wp.x,1.,uv.y);
      float t = seconds * .730603 * wp.w;
      vec2 orbit = vec2(cos(t),sin(t));
      // Short ripples recede into tighter bands near the horizon.
      vec2 q = vec2(p.x*.054,log(1.+max(0.,p.y-size.y*wp.x)*.012)*31.);
      vec2 swell = noise4c(q*.31+orbit*.64).rg-.5;
      vec4 a = noise4c(q+swell*1.6+orbit*.64);
      vec4 b = noise4c(q*vec2(1.81,1.37)-orbit.yx*.76+swell);
      vec2 wave = a.rg-.5+(b.ba-.5)*.51+swell*.68;
      vec2 delta = wave * vec2(3.0,4.2)*mix(.6,1.,depth)*wp.y;
      vec3 shifted = texture2D(photo,uv+delta/size).rgb;
      float crest = a.b-.5+(b.g-.5)*.52;
      float line = 1.-smoothstep(.0,.16,abs(crest));
      float focus = line*smoothstep(.22,.80,a.a*.6+b.r*.4);
      float light = (focus-.11)*.36 + wave.x*.08;
      vec3 diff = clamp(shifted-still,vec3(-.16),vec3(.16));
      return still + diff*.7 + vec3(.91,1.,.86)*light*mix(.45,.9,depth)*wp.z;
    }
    // Calm water: reflections break into slow horizontal bands that roll towards the viewer.
    vec3 ripple(vec2 p) {
      float d = max(0.,uv.y-wp.x);
      float near = smoothstep(0.,1.-wp.x,d);
      float y = log(1.+d*size.y*.02)*18.;
      float t = seconds*wp.w;
      vec4 a = noise4c(vec2(p.x*.016+t*.04,y-t*.8));
      vec4 b = noise4c(vec2(p.x*.029-t*.06,y*1.9-t*1.25)+17.);
      vec2 wave = vec2(a.r-.5+(b.g-.5)*.6,a.b-.5+(b.a-.5)*.5);
      vec2 delta = wave*vec2(8.,3.4)*mix(.3,1.,near)*wp.y;
      vec3 c = texture2D(photo,uv+delta/size).rgb;
      // Sky light caught on the ripple faces, so even a plain, streaky surface visibly moves.
      float glint = smoothstep(.6,.92,a.a*.6+b.r*.4);
      float face = a.g-.5+(b.b-.5)*.6;
      return c + vec3(1.,.96,.88)*(glint*.08+face*.045)*wp.z*mix(.5,1.,near);
    }
    // Foliage in a breeze: coherent gusts roll across, each branch answers a little late.
    vec2 breeze(vec2 p) {
      float t = seconds;
      float gust = .6+.4*sin(t*.5-p.x*.005);
      vec4 n = noise4c(p*.011+vec2(t*.18,t*.07));
      vec4 m = noise4c(p*.03-vec2(t*.45,0.)+40.);
      vec2 d = vec2(sin(t*1.25+n.r*6.283)*.75+(m.g-.5)*.5, cos(t*1.05+n.g*6.283)*.4+(m.b-.5)*.3);
      return d*gust;
    }
    float vapor(vec2 p) {
      vec2 bend = noise4c(p*.68).rg-.5;
      p += bend*.85;
      return smoothstep(.24,.81,dot(vec3(noise4c(p).b,
        noise4c(p*2.15).a,noise4c(p*4.32).r),vec3(.59,.28,.13)));
    }
    float mistOf(vec2 p) {
      float ridge = mist == 1 ? 1. : 0.;
      float crest = mix(.245,.428,smoothstep(.22,.74,uv.x));
      if (size.x<700.) crest = mix(.23,.39,smoothstep(.10,.82,uv.x));
      // The portrait crop only shows a sliver of ridge beside the tree.
      bool narrow = mist == 1 && size.x<700.;
      float y = uv.y - mix(crest,narrow ? .409 : .445,ridge);
      float rate = mix(size.x, size.x*.26,ridge);
      vec2 wind = vec2(seconds*rate,0.);
      float far = vapor((p-wind/19.)/(narrow ? vec2(69.,23.) : vec2(154.,31.))+12.);
      float near = vapor((p-wind/13.)/(narrow ? vec2(51.,13.) : vec2(106.,17.))+73.);
      float band = smoothstep(-.105,.012,y);
      float back = 1.-smoothstep(.025,.16,abs(y-.018));
      float front = 1.-smoothstep(.018,.15,abs(y-mix(.06,narrow ? .081 : .135,ridge)));
      float opacity = (.26*far*back+.30*near*front)*band;
      if (narrow) opacity *= 1.16;
      return opacity;
    }
    // One depth of snow in screen pixels: a flake per occupied cell, drifting and swaying as it falls.
    float flakes(vec2 s, float cell, float speed, float radius, float fill, float seed) {
      float t = seconds;
      vec2 q = s - vec2(t*speed*.16 + sin(t*.31+seed)*cell*.25, t*speed);
      vec2 id = floor(q/cell);
      vec4 h = hash(id+seed*vec2(37.,91.));
      if (h.z > fill) return 0.;
      vec2 c = (h.xy*.64+.18)*cell;
      c.x += sin(t*(.6+h.w)+h.z*40.)*cell*.12;
      float r = radius*(.55+.7*h.w);
      vec2 o = q-id*cell-c;
      float d = length(o*vec2(1.,radius > 4. ? .72 : 1.));
      return (1.-smoothstep(r*.4,r,d))*(.6+.4*h.x);
    }
    // A maple leaf: five pointed lobes, spinning and tumbling as it drifts down.
    vec4 leaf(vec2 s, float i) {
      vec4 h = hash(vec2(i*7.,200.)), g = hash(vec2(i*7.,201.));
      float speed = 34.+30.*h.r;
      float span = view.y+140.;
      float fall = seconds*speed+h.g*span;
      float lap = floor(fall/span);
      vec4 k = hash(vec2(i*7.+lap*13.,202.));
      float y = mod(fall,span)-70.;
      float x = k.r*(view.x+80.)-40.+sin(seconds*(.45+.35*h.b)+h.a*6.283)*(30.+45.*g.r)+(y+70.)*.18;
      float big = k.g > .8 ? 1.4 : 1.;
      float R = (14.+10.*g.g)*big*min(1.,view.x/900.+.3);
      vec2 d = s-vec2(x,y);
      float ang = seconds*(.35+.55*g.b)*(g.a>.5 ? 1. : -1.)+h.a*6.283;
      d = mat2(cos(ang),-sin(ang),sin(ang),cos(ang))*d;
      float flip = cos(seconds*(.6+.5*h.b)+g.r*6.283);
      d.x /= max(abs(flip),.2);
      float a = atan(d.x,-d.y);
      float r = length(d)/R;
      // Japanese maple: seven narrow, deeply cut lobes; the two by the stem are small.
      float spoke = abs(cos(a*3.5));
      float f = (.3+.7*pow(spoke,1.3))*mix(1.,.5,smoothstep(2.1,3.0,abs(a)));
      float soft = big > 1. ? 2.2 : 1.;
      float alpha = clamp((f-r)*R/soft+.5,0.,1.);
      float stem = (1.-smoothstep(.5,1.2,abs(d.x)))*step(0.,d.y)*step(d.y,R*1.15);
      alpha = max(alpha,stem*.8);
      vec3 col = mix(vec3(.66,.07,.05),vec3(.9,.3,.07),k.b*k.b);
      float vein = smoothstep(.97,1.,spoke)*step(r,f*.8);
      col *= (.74+.34*abs(flip))*(.8+.32*smoothstep(f,0.,r))*(1.+.22*vein);
      if (flip<0.) col = col*.8+vec3(.06,.03,.01);
      return vec4(col,alpha*.96);
    }

    void main() {
      vec4 m = texture2D(matte,uv);
      vec2 p = uv*size;
      vec2 s = (uv-crop.xy)/crop.zw*view;
      vec3 still = texture2D(photo,uv).rgb;
      vec3 c = still;
      if (water > 0 && m.r > .004)
        c = mix(c, water == 1 ? lagoon(p,still) : ripple(p), m.r);
      if (sway > 0. && m.g > .004)
        c = texture2D(photo,uv-breeze(p)*sway*m.g/size).rgb;
      if (sky > 0. && m.b > .004) {
        // Flow the photograph's own clouds downwind: two phases, each faded out before it resets.
        float f0 = fract(seconds/9.), f1 = fract(seconds/9.+.5);
        vec4 n = noise4c(p*.006+3.);
        vec2 v = vec2(.7+.6*n.r,(n.g-.5)*.2)*sky*size.x/size;
        vec3 a = texture2D(photo,uv-v*f0).rgb, b = texture2D(photo,uv-v*f1).rgb;
        vec3 flow = mix(a,b,abs(2.*f0-1.));
        float wisp = vapor((p-vec2(seconds*size.x*.016,0.))/vec2(130.,38.)+5.);
        c = mix(c,mix(flow,vec3(.96,.96,.95),wisp*.34),m.b);
      }
      if (mist > 0 && m.r > .004) c = mix(c,vec3(.93,.905,.86),mistOf(p)*m.r);
      if (spin.z > 0.) {
        vec2 r = p-spin.xy*size;
        float along = r.x, across = r.y+along*.05;
        float width = 7.+max(0.,along)*.2;
        float plume = smoothstep(-12.,14.,along)*exp(-max(0.,along)/300.)*exp(-across*across/(width*width));
        float puff = vapor((p-vec2(seconds*52.,sin(seconds*.4)*3.))/vec2(40.,10.)+31.);
        c = mix(c,vec3(.97,.98,1.),plume*(.3+.7*puff)*.9*spin.z);
      }
      if (snow > 0.) {
        float far = flakes(s,30.,30.,1.7,.62,1.);
        float mid = flakes(s,64.,58.,2.7,.55,2.);
        float near = flakes(s,130.,110.,4.6,.45,3.);
        float a = max(far*.85,max(mid*.9,near*.75))*snow;
        c = mix(c,vec3(1.),a);
      }
      if (leaves > 0.)
        for (int i=0; i<12; i++) {
          if (float(i) >= leaves) break;
          vec4 l = leaf(s,float(i));
          c = mix(c,l.rgb,l.a);
        }
      // Composite only the change: the least alpha that turns the photograph underneath into c,
      // so the page's own photo (and its grain) shows wherever nothing moves.
      vec3 d = c-still;
      vec3 need = max(d/max(1.-still,.004),-d/max(still,.004));
      float alpha = clamp(max(need.r,max(need.g,need.b)),0.,1.);
      if (alpha < .002) { gl_FragColor = vec4(0.); return; }
      gl_FragColor = vec4(clamp(still+d/alpha,0.,1.)*alpha,alpha);
    }`;

  function createRenderer(canvas) {
    const gl = canvas.getContext('webgl', {alpha:true, antialias:false, depth:false});
    if (!gl) return null;
    const program = gl.createProgram();
    function attach(type, source) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader,source);
      gl.compileShader(shader);
      gl.attachShader(program,shader);
      gl.deleteShader(shader);
    }
    attach(gl.VERTEX_SHADER,vertex);
    attach(gl.FRAGMENT_SHADER,fragment);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program,gl.LINK_STATUS)) return null;
    gl.useProgram(program);
    const corner = gl.getAttribLocation(program,'corner');
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([0,0,1,0,0,1,1,1]),gl.STATIC_DRAW);
    gl.vertexAttribPointer(corner,2,gl.FLOAT,false,0,0);
    gl.enableVertexAttribArray(corner);

    const loc = name => gl.getUniformLocation(program,name);
    const time = loc('seconds');
    ['photo','matte','field'].forEach((name,i) => {
      gl.activeTexture(gl.TEXTURE0+i);
      gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
      gl.uniform1i(loc(name),i);
      for (const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])
        gl.texParameteri(gl.TEXTURE_2D,axis,i===2 ? gl.REPEAT : gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    });
    let seed = 937;
    const bytes = new Uint8Array(256*256*4);
    for (let i=0;i<bytes.length;i++) {
      seed = (Math.imul(seed,1664525)+1013904223)>>>0;
      bytes[i] = seed>>>24;
    }
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,256,256,0,gl.RGBA,gl.UNSIGNED_BYTE,bytes);
    const white = new Uint8Array([255,255,255,255]);

    return {
      setup(item,mask,mobile,small) {
        const {img,pic} = item, fx = SCENES[item.key];
        const w = pic.clientWidth, h = pic.clientHeight;
        const scale = Math.min(1,(small ? 840 : 1536)/Math.max(w,h));
        canvas.width = Math.round(w*scale);
        canvas.height = Math.round(h*scale);
        gl.viewport(0,0,canvas.width,canvas.height);
        const ratio = img.naturalWidth/img.naturalHeight;
        const x = Math.min(1,w/h/ratio), y = Math.min(1,h/w*ratio);
        const [px,py] = getComputedStyle(img).objectPosition.split(' ').map(parseFloat);
        gl.uniform4f(loc('crop'),(1-x)*px/100,(1-y)*py/100,x,y);
        gl.uniform4fv(loc('bounds'),fx.bounds);
        gl.uniform2f(loc('size'),mobile ? 640 : 1000,(mobile ? 640 : 1000)/ratio);
        gl.uniform2f(loc('view'),w,h);
        gl.uniform1i(loc('water'),fx.water||0);
        gl.uniform1i(loc('mist'),fx.mist||0);
        gl.uniform4fv(loc('wp'),fx.wp||[0,0,0,0]);
        gl.uniform4fv(loc('spin'),fx.spin||[0,0,0,0]);
        gl.uniform1f(loc('sway'),fx.sway||0);
        gl.uniform1f(loc('sky'),fx.sky||0);
        gl.uniform1f(loc('snow'),fx.snow||0);
        gl.uniform1f(loc('leaves'),fx.leaves ? Math.round(fx.leaves*(small ? .7 : 1)) : 0);
        gl.activeTexture(gl.TEXTURE0);
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img);
        gl.activeTexture(gl.TEXTURE1);
        if (mask) gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,mask);
        else gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,white);
      },
      draw(t) {
        gl.uniform1f(time,t);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
      }
    };
  }

  function start() {
    const items = [];
    const add = (root, key, kind, gate) => {
      const pic = root && root.querySelector('picture'), img = pic && pic.querySelector('img');
      if (img && SCENES[key]) items.push({key, kind, root, pic, img, gate, elapsed:0, visible:0, hover:false});
    };
    for (const slide of document.querySelectorAll('.slide[data-key]'))
      add(slide, slide.dataset.key, 'slide', () => slide.classList.contains('is-leaving') ? 2 : slide.classList.contains('is-on') ? 1 : 0);
    for (const frame of document.querySelectorAll('.frame[id^="d-"]')) {
      const link = document.querySelector(`.strip a[href="#${frame.id}"]`);
      if (link) add(frame, frame.id.slice(2), 'frame', () =>
        frame.classList.contains('fx-ready') &&
        !frame.nextElementSibling?.classList.contains('fx-ready') ? 1 : 0);
    }
    for (const tile of document.querySelectorAll('.insp-tile')) {
      const img = tile.querySelector('img'), name = img && (img.getAttribute('src').match(/insp-([a-z]+)-/)||[])[1];
      // a tile keeps its own mask when the hero shows the same place in another crop
      const key = SCENES['insp-'+name] ? 'insp-'+name : name;
      add(tile, key, 'tile', function () { return hover.matches ? (this.hover ? 3 : 0) : 1; });
    }
    const canvas = document.createElement('canvas');
    canvas.className = 'travel-fx';
    canvas.setAttribute('aria-hidden','true');
    const masks = new Map();
    let renderer, active, frame, last, generation=0, shown='';

    function stop() {
      generation++;
      cancelAnimationFrame(frame);
      canvas.remove();
      active = null;
    }
    function follow() {
      // Ride along with whatever the page does to the photograph (reel zoom, frame parallax, hover zoom).
      const t = getComputedStyle(active.img).transform;
      if (t !== shown) canvas.style.transform = shown = t === 'none' ? '' : t;
    }
    function animate(now) {
      if (now-last >= interval) {
        active.elapsed += Math.min(80,now-last)/1000;
        last = now;
        follow();
        renderer.draw(active.elapsed);
      }
      frame = requestAnimationFrame(animate);
    }
    let interval = 32;
    // Most fully in view wins, then nearest the middle of the screen; two tiles side by side take turns.
    function score(item) {
      if (!item.visible || !item.img.complete || !item.img.naturalWidth) return 0;
      const g = item.gate.call(item);
      if (!g) return 0;
      const r = item.pic.getBoundingClientRect();
      const w = Math.max(0,Math.min(innerWidth,r.right)-Math.max(0,r.left)), h = Math.max(0,Math.min(innerHeight,r.bottom)-Math.max(0,r.top));
      if (!w || !h) return 0;
      const shown = Math.round(w*h/(r.width*r.height)*10);
      const centre = Math.round(Math.abs((r.top+r.bottom)/2-innerHeight/2)/120);
      return g*1e4+shown*100+(99-Math.min(99,centre));
    }
    let turn = 0, tied = 0;
    setInterval(() => { if (tied > 1) { turn++; refresh(); } },6500);
    async function select(force=false) {
      let next = null, best = 0, ties = [];
      if (!document.hidden && !reduce.matches)
        for (const item of items) {
          const s = score(item);
          if (s > best) { best = s; ties = [item]; }
          else if (s && s === best) ties.push(item);
        }
      tied = ties.length;
      if (tied) next = ties[turn % tied];
      if (!force && next===active) return;
      stop();
      if (!next) return;
      active = next;
      const ticket = generation;
      const fx = SCENES[next.key];
      const mobile = next.img.currentSrc.includes('-m-');
      const small = innerWidth <= 700;
      interval = 32;
      let mask = null;
      if (fx.mask) {
        const file = fx.mask+(mobile && fx.mobileMask ? '-m' : '')+'.png?v=26';
        if (!masks.has(file)) {
          const image = new Image();
          image.src = new URL(file,base);
          masks.set(file,image);
        }
        mask = masks.get(file);
      }
      try {
        await Promise.all([next.img.decode(),mask && mask.decode()]);
        if (ticket!==generation) return;
        renderer ??= createRenderer(canvas);
        if (!renderer) return;
        renderer.setup(next,mask,mobile,small);
        shown = '';
        follow();
        next.pic.append(canvas);
        last = performance.now();
        renderer.draw(next.elapsed);
        frame = requestAnimationFrame(animate);
      } catch {
        if (ticket===generation) stop();
      }
    }
    const refresh = () => select();
    const visibility = new IntersectionObserver(entries => {
      for (const e of entries) {
        const item = items.find(i=>i.pic===e.target);
        item.visible = e.isIntersecting ? e.intersectionRatio : 0;
      }
      refresh();
    }, {threshold:[0,.001,.2,.4,.6,.8,1]});
    const resize = new ResizeObserver(entries => {
      if (entries.some(e=>e.target===active?.pic)) select(true);
    });
    const classes = new MutationObserver(refresh);
    for (const item of items) {
      visibility.observe(item.pic);
      resize.observe(item.pic);
      item.img.addEventListener('load',()=>select(active===item));
      if (item.kind === 'slide') classes.observe(item.root,{attributes:true,attributeFilter:['class']});
      if (item.kind === 'frame') classes.observe(item.root,{attributes:true,attributeFilter:['class']});
      if (item.kind === 'tile') {
        const a = item.root.querySelector('a') || item.root;
        const set = on => () => { item.hover = on; refresh(); };
        a.addEventListener('pointerenter',set(true));
        a.addEventListener('pointerleave',set(false));
        a.addEventListener('focus',set(true));
        a.addEventListener('blur',set(false));
      }
    }
    for (const link of document.querySelectorAll('.strip a'))
      classes.observe(link,{attributes:true,attributeFilter:['class']});
    document.addEventListener('visibilitychange',refresh);
    reduce.addEventListener('change',refresh);
    hover.addEventListener('change',refresh);
    canvas.addEventListener('webglcontextlost',event=>{
      event.preventDefault();
      stop();
      renderer = null;
    });
    canvas.addEventListener('webglcontextrestored',refresh);
  }

  // Let the high-priority hero decode and paint before any mask or GL work.
  function ready() {
    requestAnimationFrame(()=>requestAnimationFrame(()=>{
      if ('requestIdleCallback' in window) requestIdleCallback(start,{timeout:1000});
      else start();
    }));
  }
  if (document.readyState==='complete') ready();
  else window.addEventListener('load',ready,{once:true});
})();
