'use strict';
(() => {
  // [column, depth, parent]. A fractional column centers a parent over its branches.
  const fork = {0:[.5,0],1:[0,1,0],tag:[1,.95,0],2:[1,1.35,'tag'],3:[1,2.35,2],4:[1,3.35,3]};
  const plans = {
    task1:fork,
    task2:{0:[.5,0],1:[.5,1,0],2:[0,2,1],3:[1,2,1]},
    task3:{0:[.5,0],1:[0,1,0],2:[1,1,0]},
    task4:fork,
    disturbance:{0:[.5,0],'1a':[0,1,0],'1b':[1,1,0],tag:[.5,1.99,'1a'],2:[.5,2.34,'tag'],3:[0,3.34,2],4:[1,3.34,2]},
    task5:{0:[1,0],1:[.5,1,0],2:[0,2,1],3:[1,2,1],tag:[2,.95,0],4:[2,1.35,'tag'],5:[2,2.35,4],6:[2,3.35,5],7:[2,4.35,6]},
    task6:{0:[.5,0],1:[0,1,0],2:[0,2,1],3:[0,3,2],tag:[1,.95,0],4:[1,1.35,'tag'],5:[1,2.35,4],6:[1,3.35,5],7:[1,4.35,6]},
    task7:{0:[1.5,0],1:[1,1,0],2:[3,1,0],3:[1,2,1],4:[3,2,2],5:[0,3,3],6:[2,3,3],7:[3,3,4],8:[0,4,5],9:[2,4,6],10:[3,4,7],tag:[1,3.99,5],11:[1,4.4,'tag'],12:[1,5.4,11],13:[1,6.4,12],14:[1,7.4,13],15:[1,8.4,14]}
  };
  const returns={task1:1,task4:1,task5:3,task6:3,task7:9};
  const paths={
    globe:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M2 12h20M12 2q-9 10 0 20 9-10 0-20Z',
    camera:'M3 7h4l2-3h6l2 3h4v13H3ZM16 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
    user:'M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0M4 21a8 8 0 0 1 16 0Z',
    check:'M4 12l5 5L20 6',times:'M5 5l14 14M5 19L19 5',play:'M6 4l13 8-13 8Z',
    redo:'M4 4v6h6M4 10a8.5 8.5 0 1 1 0 6'
  };
  const icon = name => '<svg aria-hidden="true" viewBox="0 0 24 24" class="icon"><path stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.3" fill="'+(name==='play'?'currentColor':'none')+'" d="'+paths[name]+'"/></svg>';
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  const inView=new Set();
  const viewObserver=new IntersectionObserver(entries=>{
    for(const e of entries){
      if(e.isIntersecting)inView.add(e.target);
      else inView.delete(e.target);
      playback(e.target);
    }
  },{rootMargin:'100px 0px'});
  function playback(v){
    if(!inView.has(v)||document.hidden||v.closest('[hidden]')){
      v.pause();
      return;
    }
    const group=v.closest('.media-wrapper');
    const source=group.getAttribute('data-view-'+group.dataset.activeView);
    if(v.getAttribute('src')!==source)v.src=source;
    if(!reduce.matches){
      v.muted=true;
      v.play().catch(err=>{if(err.name!=='AbortError')v.controls=true});
    }else v.controls=true;
  }
  document.addEventListener('visibilitychange',()=>inView.forEach(playback));
  const active=(area,mode)=>{
    for (const b of area.querySelectorAll('button[data-select]')){
      const selected=b.dataset.select===mode;
      b.classList.toggle('active',selected);
      b.setAttribute('aria-pressed',String(selected));
    }
  };
  function select(group,mode){
    if(!group.querySelector('[data-select="'+mode+'"]'))return;
    group.dataset.activeView=mode;
    active(group,mode);
    const img=group.querySelector('img');
    const v=group.querySelector('video');
    if(img)img.src=group.getAttribute('data-view-'+mode);
    if(v)playback(v);
  }
  const ns='http://www.w3.org/2000/svg';
  function svg(type,attrs,parent){
    const obj=document.createElementNS(ns,type);
    for (const [k,v] of Object.entries(attrs))obj.setAttribute(k,v);
    parent.append(obj);
    return obj;
  }
  // Round orthogonal corners without changing the exact endpoints.
  function line(points){
    let d='M'+points[0];
    for(let k=1;k<points.length-1;k++){
      const a=points[k-1],b=points[k],c=points[k+1];
      const side=p=>Math.hypot(p[0]-b[0],p[1]-b[1]);
      const r=Math.min(8,side(a)/2,side(c)/2);
      const near=p=>b.map((v,i)=>v+r*Math.sign(p[i]-v));
      d+='L'+near(a)+'Q'+b+' '+near(c);
    }
    return d+'L'+points.at(-1);
  }
  function setUp(task){
    const map=task.querySelector('.tree-map'),frame=task.querySelector('.tree-scroll');
    const stepBtn=task.querySelector('.next-step-btn'),caption=task.querySelector('.next-action-label');
    const keys=task.querySelector('.global-view-controls');
    const max=Number(task.dataset.maxSteps),cols=Number(task.dataset.cols);
    const layout=plans[task.id],nodes={};
    const wires=svg('svg',{class:'wires','aria-hidden':'true'},map);
    const count=document.createElement('span');
    count.className='step-count';caption.after(count);
    let step=0,oldWidth=0,raf=0;
    for(const n of map.querySelectorAll('[data-node]'))nodes[n.dataset.node]=n;
    for(const i of task.querySelectorAll('i')){
      const type=i.className.split('fa-').at(-1);
      i.outerHTML=icon(paths[type]?type:'user');
    }
    active(keys,'s');
    for(const g of task.querySelectorAll('.media-wrapper')){
      active(g,g.dataset.activeView);
      const v=g.querySelector('video');
      if(v){
        v.defaultPlaybackRate=2;
        v.playbackRate=v.defaultPlaybackRate;
        viewObserver.observe(v);
      }
    }
    for(const b of task.querySelectorAll('[data-select]')){
      b.title=b.getAttribute('aria-label');
      b.addEventListener('click',()=>{
        const mode=b.dataset.select;
        if(keys.contains(b)){
          active(keys,mode);
          task.querySelectorAll('.media-wrapper').forEach(g=>select(g,mode));
        }else select(b.closest('.media-wrapper'),mode);
      });
    }
    function draw(advance=false){
      const width=frame.clientWidth;
      const pitchX=Math.min(cols===4?211:cols===3?277:328,Math.max(146,width/cols));
      const cramped=pitchX<(cols===4?205:254);
      map.classList.toggle('compact',cramped);
      map.style.width=(pitchX*cols)+'px';
      const cw=Math.floor(Math.min(cols===4?164:234,pitchX-(cramped?15:cols===4?44:65)));
      map.style.setProperty('--card',cw+'px');
      const level=nodes[0].offsetHeight+(cramped?78:76);
      const visible=Object.entries(nodes).filter(([,n])=>!n.hidden);
      const rect={};
      let bottom=0;
      for(const [key,n] of visible){
        const [col,depth]=layout[key];
        const x=Math.round((col+.5)*pitchX);
        const y=Math.round(34+depth*level);
        const left=Math.round(x-n.offsetWidth/2);
        n.style.left=left+'px';n.style.top=y+'px';
        const label=n.querySelector('.t-label');
        const h=n.offsetHeight;
        rect[key]={x,y,left,right:left+n.offsetWidth,top:y-(label?Math.round(.61*label.offsetHeight):0),bottom:y+h,mid:y+h/2};
        bottom=Math.max(bottom,y+h);
      }
      const back=returns[task.id];
      if(back && rect.tag)bottom=Math.max(bottom,rect[back].bottom+28);
      const height=Math.ceil(bottom+21);
      map.style.height=height+'px';
      wires.setAttribute('height',height);
      wires.replaceChildren();
      function link(a,b,feedback=false){
        const from=rect[a],to=rect[b];
        if(!from||!to)return;
        let pts,arrow;
        if(feedback){
          const right=from.x>to.x?1:-1;
          // Keep the return path between the view controls and the adjacent card.
          const lane=to.x+right*pitchX/2+(cramped?0:cols===4?14:17);
          const edge=right>0?to.right:to.left;
          const under=from.bottom+26;
          pts=[[from.x,from.bottom-1],[from.x,under],[lane,under],[lane,to.mid],[edge+8*right,to.mid]];
          arrow=[[edge,to.mid],[edge+10*right,to.mid-5],[edge+10*right,to.mid+5]];
        }else{
          const base=from.bottom-1,tip=to.top;
          const mid=base+Math.min(25,Math.floor((tip-base-10)/2));
          pts=from.x===to.x?[[from.x,base],[to.x,tip-8]]:[[from.x,base],[from.x,mid],[to.x,mid],[to.x,tip-8]];
          arrow=[[to.x,tip],[to.x-5,tip-10],[to.x+5,tip-10]];
        }
        const group=svg('g',{'data-from':a,'data-to':b},wires);
        const path=svg('path',{d:line(pts),class:feedback?'feedback':'route'},group);
        const point=svg('polygon',{points:arrow.join(' ')},group);
        if(advance && !reduce.matches && +nodes[b].dataset.step===step){
          if(!feedback){
            const len=path.getTotalLength();
            path.animate([{strokeDasharray:len,strokeDashoffset:len},{strokeDasharray:len,strokeDashoffset:0}],{duration:235,easing:'ease-out'});
          }else path.animate([{opacity:0,strokeDashoffset:22},{opacity:1,strokeDashoffset:0}],{duration:310,delay:120,fill:'backwards'});
          point.animate([{opacity:0},{opacity:1}],{delay:feedback?340:160,duration:90,fill:'backwards'});
        }
      }
      for (const [id] of visible){
        const parent=layout[id][2];
        if(parent!=null)link(parent,id);
      }
      if(back)link(back,'tag',true);
      if(task.id==='disturbance')link('1b','tag');
      // Keep the currently expanded branch in the mobile viewport.
      if(advance || width!==oldWidth){
        const selected=visible.find(([,n])=>+n.dataset.step===step);
        const current=rect[selected?.[0]||'0'];
        if(step===0||current.left<frame.scrollLeft||current.right>frame.scrollLeft+width)
          frame.scrollTo({left:current.x-width/2,behavior:advance&&!reduce.matches?'smooth':'instant'});
        oldWidth=width;
      }
    }
    function show(advance){
      task.dataset.currentStep=step;
      count.textContent=step+' / '+max;
      const done=step===max;
      stepBtn.innerHTML=icon(done?'redo':'play');
      caption.textContent=done?'Reset':'Next action';
      stepBtn.setAttribute('aria-label',caption.textContent+' · '+task.querySelector('.task-label').textContent.trim());
      for (const node of Object.values(nodes)){
        const visible=+node.dataset.step<=step;
        const fresh=node.hidden && visible;
        node.hidden=!visible;
        node.classList.toggle('arrive',fresh&&advance);
        node.classList.toggle('feedback-tag',fresh&&node.dataset.node==='tag');
        const v=node.querySelector('video');
        if(!v)continue;
        if(!visible){
          v.pause();
          if(v.hasAttribute('src')){v.removeAttribute('src');v.load()}
        }else if(fresh)playback(v);
      }
      draw(advance);
    }
    stepBtn.addEventListener('click',event=>{
      step=step===max?0:step+1;
      show(true);
      if(!event.isTrusted)return;
      const revealed=Object.values(nodes).find(n=>+n.dataset.step===step);
      const r=revealed.getBoundingClientRect();
      const top=task.querySelector('.control-btn-container').offsetHeight+52;
      const behavior=reduce.matches?'instant':'smooth';
      if(!step)task.scrollIntoView({block:'start',behavior});
      else if(r.bottom>window.innerHeight-30||r.top<top){
        const anchor=Math.max(top,(window.innerHeight-r.height)*.55);
        window.scrollBy({top:r.top-anchor,behavior});
      }
    });
    const enqueue=()=>{cancelAnimationFrame(raf);raf=requestAnimationFrame(()=>draw())};
    // Observe width changes without redrawing on every tick of the height animation.
    new ResizeObserver(()=>{if(oldWidth!==frame.clientWidth)enqueue()}).observe(frame);
    document.fonts.ready.then(enqueue);
    show(false);
  }
  document.querySelectorAll('.task-tree-container').forEach(setUp);
})();
