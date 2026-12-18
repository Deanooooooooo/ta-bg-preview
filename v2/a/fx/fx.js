(() => {
  'use strict';
  const base = new URL('.', document.currentScript.src);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');

  // Top-left texture coordinates. Restrict rasterization to the masked band.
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
    uniform float seconds;
    uniform int scene;
    uniform vec2 size;

    // Smoothly interpolate four independent channels of random samples.
    vec4 noise4c(vec2 p) {
      vec2 f = fract(p);
      return texture2D(field,(floor(p)+f*f*(3.-2.*f)+.5)/256.);
    }
    vec4 lagoon(vec2 p, float mask) {
      float depth = smoothstep(.32,1.,uv.y);
      float t = seconds * .730603;
      vec2 orbit = vec2(cos(t),sin(t));
      // Short ripples recede into tighter bands near the horizon.
      vec2 q = vec2(p.x*.054,log(1.+max(0.,p.y-size.y*.32)*.012)*31.);
      vec2 swell = noise4c(q*.31+orbit*.64).rg-.5;
      vec4 a = noise4c(q+swell*1.6+orbit*.64);
      vec4 b = noise4c(q*vec2(1.81,1.37)-orbit.yx*.76+swell);
      vec2 wave = a.rg-.5+(b.ba-.5)*.51+swell*.68;
      vec2 delta = wave * vec2(3.0,4.2)*mix(.6,1.,depth);
      vec2 pos = uv+delta/size;
      vec3 still = texture2D(photo,uv).rgb;
      vec3 shifted = texture2D(photo,pos).rgb;
      float crest = a.b-.5+(b.g-.5)*.52;
      float line = 1.-smoothstep(.0,.16,abs(crest));
      float focus = line*smoothstep(.22,.80,a.a*.6+b.r*.4);
      float light = (focus-.11)*.36 + wave.x*.08;
      // Composite just the change in light, retaining the native photo grain
      // even on screens with a higher pixel density than the drawing buffer.
      vec3 diff = clamp(shifted-still,vec3(-.16),vec3(.16));
      diff = diff*.7 + vec3(.91,1.,.86)*light*mix(.45,.9,depth);
      float alpha = clamp(5.*max(abs(diff.r),max(abs(diff.g),abs(diff.b))),.01,.75);
      return vec4(clamp(still+diff/alpha,0.,1.),mask*alpha);
    }
    float vapor(vec2 p) {
      vec2 bend = noise4c(p*.68).rg-.5;
      p += bend*.85;
      return smoothstep(.24,.81,dot(vec3(noise4c(p).b,
        noise4c(p*2.15).a,noise4c(p*4.32).r),vec3(.59,.28,.13)));
    }
    vec4 mist(vec2 p, float mask) {
      float ridge = scene == 1 ? 1. : 0.;
      float crest = mix(.245,.428,smoothstep(.22,.74,uv.x));
      if (size.x<700.) crest = mix(.23,.39,smoothstep(.10,.82,uv.x));
      // The portrait crop only shows a sliver of ridge beside the tree.
      bool narrow = scene == 1 && size.x<700.;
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
      return vec4(.93,.905,.86,opacity*mask);
    }
    void main() {
      float m = texture2D(matte,uv).r;
      if (m < .004) { gl_FragColor=vec4(0.); return; }
      vec4 c;
      if (scene == 0) c=lagoon(uv*size,m);
      else c=mist(uv*size,m);
      gl_FragColor=vec4(c.rgb*c.a,c.a);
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

    return {
      setup(item,mask,mobile) {
        const {img,pic} = item; const id = item.scene;
        const w = pic.clientWidth, h = pic.clientHeight;
        const scale = Math.min(1,(mobile ? 840 : 1536)/Math.max(w,h));
        canvas.width = Math.round(w*scale);
        canvas.height = Math.round(h*scale);
        gl.viewport(0,0,canvas.width,canvas.height);
        const ratio = img.naturalWidth/img.naturalHeight;
        const x = Math.min(1,w/h/ratio), y = Math.min(1,h/w*ratio);
        const [px,py] = getComputedStyle(img).objectPosition.split(' ').map(parseFloat);
        gl.uniform4f(loc('crop'),(1-x)*px/100,(1-y)*py/100,x,y);
        gl.uniform4fv(loc('bounds'),[[0,.32,1,1],[.65,.25,1,.95],[0,.08,1,.68]][id]);
        gl.uniform2f(loc('size'),mobile ? 640 : 1000,(mobile ? 640 : 1000)/ratio);
        gl.uniform1i(loc('scene'),id);
        for (const [unit,source] of [[0,id ? mask : img],[1,mask]]) {
          gl.activeTexture(gl.TEXTURE0+unit);
          gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,source);
        }
      },
      draw(t) {
        gl.uniform1f(time,t);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
      }
    };
  }

  function start() {
    const slide = document.querySelector('.slide[data-key="maldives"]');
    const chapter = document.querySelector('.strip a[href="#d-bhutan"]');
    const chapterM = document.querySelector('.strip a[href="#d-maldives"]');
    const items = [slide,document.querySelector('#d-bhutan'),document.querySelector('.insp-feat'),document.querySelector('#d-maldives')]
      .map((root,id) => ({
        id, scene:[0,1,2,0][id], pic:root.querySelector('picture'), img:root.querySelector('img'),
        name:['lagoon','ridge','valley','lagoon'][id], elapsed:0, visible:false
      }));
    const canvas = document.createElement('canvas');
    canvas.className = 'travel-fx';
    canvas.setAttribute('aria-hidden','true');
    const masks = new Map();
    let renderer, active, frame, last, generation=0;

    function stop() {
      generation++;
      cancelAnimationFrame(frame);
      canvas.remove();
      active = null;
    }
    function animate(now) {
      if (now-last >= 32) {
        active.elapsed += Math.min(80,now-last)/1000;
        last = now;
        renderer.draw(active.elapsed);
      }
      frame = requestAnimationFrame(animate);
    }
    async function select(force=false) {
      const next = !document.hidden && !reduce.matches && items.find(item =>
        item.visible && item.img.complete && item.img.naturalWidth &&
        (item.id===0 ? slide.classList.contains('is-on') :
          item.id===1 ? chapter.classList.contains('is-on') :
          item.id===3 ? chapterM.classList.contains('is-on') : true));
      if (!force && next===active) return;
      stop();
      if (!next) return;
      active = next;
      const ticket = generation;
      const mobile = next.img.currentSrc.includes('-m-');
      const file = next.name+(mobile ? '-m' : '')+'.png';
      if (!masks.has(file)) {
        const mask = new Image();
        mask.src = new URL(file,base);
        masks.set(file,mask);
      }
      const mask = masks.get(file);
      try {
        await Promise.all([next.img.decode(),mask.decode()]);
        if (ticket!==generation) return;
        renderer ??= createRenderer(canvas);
        if (!renderer) return;
        renderer.setup(next,mask,mobile);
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
        item.visible = e.isIntersecting && e.intersectionRatio>0;
      }
      refresh();
    }, {threshold:[0,.001]});
    const resize = new ResizeObserver(entries => {
      if (entries.some(e=>e.target===active?.pic)) select(true);
    });
    for (const item of items) {
      visibility.observe(item.pic);
      resize.observe(item.pic);
      item.img.addEventListener('load',()=>select(active===item));
    }
    const classes = new MutationObserver(refresh);
    for (const node of [slide,chapter,chapterM])
      classes.observe(node,{attributes:true,attributeFilter:['class']});
    document.addEventListener('visibilitychange',refresh);
    reduce.addEventListener('change',refresh);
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
