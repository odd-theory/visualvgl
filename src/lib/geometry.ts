import type {Element,PathNode} from './model';

export type Point={x:number;y:number};
export type CanvasTransform={mode:'move'|'resize'|'rotate';element:Element;start:Point;handle?:string;startAngle:number};
export type AlignmentGuide={axis:'x'|'y';position:number};

/** A pointer-down on an unselected layer replaces the previous selection atomically. */
export function moveSelectionMembers(elements:Element[],selectedIds:string[],clickedId:string):Element[]{
 const activeIds=selectedIds.includes(clickedId)?new Set(selectedIds):new Set([clickedId]);
 return elements.filter(element=>activeIds.has(element.id));
}

export function lineMetrics(element:Element){
 const x1=element.lineStartX??0,y1=element.lineStartY??0,x2=element.lineEndX??element.w,y2=element.lineEndY??element.h,dx=x2-x1,dy=y2-y1;
 return{length:Math.hypot(dx,dy),angle:Math.atan2(dy,dx)*180/Math.PI,startX:x1,startY:y1,endX:x2,endY:y2};
}
export function lineGeometryPatch(element:Element,options:{angle?:number;length?:number;curve?:number;start?:Point;end?:Point}){
 const current=lineMetrics(element),midX=(current.startX+current.endX)/2,midY=(current.startY+current.endY)/2;
 let start=options.start??{x:current.startX,y:current.startY},end=options.end??{x:current.endX,y:current.endY};
 if(options.angle!==undefined||options.length!==undefined){const angle=(options.angle??current.angle)*Math.PI/180,length=Math.max(1,options.length??current.length),dx=Math.cos(angle)*length/2,dy=Math.sin(angle)*length/2;start={x:midX-dx,y:midY-dy};end={x:midX+dx,y:midY+dy}}
 const curve=options.curve??element.lineCurve??0,dx=end.x-start.x,dy=end.y-start.y,lineLength=Math.hypot(dx,dy)||1,cx=(start.x+end.x)/2-dy/lineLength*curve,cy=(start.y+end.y)/2+dx/lineLength*curve;
 const points=Array.from({length:25},(_,index)=>{const t=index/24,u=1-t;return{x:u*u*start.x+2*u*t*cx+t*t*end.x,y:u*u*start.y+2*u*t*cy+t*t*end.y}}),pad=Math.max(1,element.strokeWidth/2),minX=Math.min(...points.map(p=>p.x))-pad,minY=Math.min(...points.map(p=>p.y))-pad,maxX=Math.max(...points.map(p=>p.x))+pad,maxY=Math.max(...points.map(p=>p.y))+pad,originX=element.x+minX,originY=element.y+minY;
 return{x:Math.floor(originX),y:Math.floor(originY),w:Math.max(1,Math.ceil(maxX-minX)),h:Math.max(1,Math.ceil(maxY-minY)),lineStartX:start.x-minX,lineStartY:start.y-minY,lineEndX:end.x-minX,lineEndY:end.y-minY,lineCurve:curve};
}

/** Create smooth cubic Bézier nodes from a captured pen stroke. */
export function nodesFromPolyline(points:Point[]):PathNode[]{
 return points.map((point,index)=>{const before=points[Math.max(0,index-1)],after=points[Math.min(points.length-1,index+1)],dx=(after.x-before.x)/6,dy=(after.y-before.y)/6;return{x:point.x,y:point.y,inX:point.x-dx,inY:point.y-dy,outX:point.x+dx,outY:point.y+dy,smooth:true}});
}

/** Deterministically convert editable anchors and tangent handles into SVG path data. */
export function pathFromNodes(nodes:PathNode[],closed=false):string{
 if(!nodes.length)return'';let path=`M ${fmt(nodes[0].x)} ${fmt(nodes[0].y)}`;for(let i=1;i<nodes.length;i++){const prev=nodes[i-1],next=nodes[i];path+=` C ${fmt(prev.outX)} ${fmt(prev.outY)} ${fmt(next.inX)} ${fmt(next.inY)} ${fmt(next.x)} ${fmt(next.y)}`}if(closed&&nodes.length>1){const last=nodes[nodes.length-1],first=nodes[0];path+=` C ${fmt(last.outX)} ${fmt(last.outY)} ${fmt(first.inX)} ${fmt(first.inY)} ${fmt(first.x)} ${fmt(first.y)} Z`}return path;
}
const fmt=(value:number)=>Number(value.toFixed(3)).toString();

/** Converts a browser client point to design-pixel coordinates using the SVG viewport. */
export function clientToDesign(client:Point,rect:{left:number;top:number;width:number;height:number},display:{width:number;height:number}):Point{
 return{x:(client.x-rect.left)*display.width/rect.width,y:(client.y-rect.top)*display.height/rect.height};
}

/** Applies a pointer gesture to an immutable start geometry; no cumulative pointer drift. */
export function transformElement(gesture:CanvasTransform,current:Point,minSize=4,constrain=false):Partial<Element>{
 const {element:e,start}=gesture,dx=current.x-start.x,dy=current.y-start.y;
 if(gesture.mode==='move')return{x:Math.round(e.x+dx),y:Math.round(e.y+dy)};
 if(gesture.mode==='rotate'){
  const next=Math.atan2(current.y-(e.y+e.h/2),current.x-(e.x+e.w/2));
  const raw=e.rotation+(next-gesture.startAngle)*180/Math.PI;return{rotation:constrain?Math.round(raw/15)*15:Math.round(raw)};
 }
 const theta=e.rotation*Math.PI/180,localDx=dx*Math.cos(theta)+dy*Math.sin(theta),localDy=-dx*Math.sin(theta)+dy*Math.cos(theta),handle=gesture.handle||'se';
 let x=0,y=0,w=e.w,h=e.h;
 if(handle.includes('e'))w=Math.max(minSize,e.w+localDx);
 if(handle.includes('s'))h=Math.max(minSize,e.h+localDy);
 if(handle.includes('w')){w=Math.max(minSize,e.w-localDx);x=e.w-w;}
 if(handle.includes('n')){h=Math.max(minSize,e.h-localDy);y=e.h-h;}
 if(constrain){const ratio=e.w/Math.max(minSize,e.h);if(handle.includes('e')||handle.includes('w')){h=Math.max(minSize,w/ratio);y=(e.h-h)/2}else{w=Math.max(minSize,h*ratio);x=(e.w-w)/2}if(handle.includes('n'))y=e.h-h;if(handle.includes('s'))y=0;if(handle.includes('w'))x=e.w-w;if(handle.includes('e'))x=0;}
 const localCenterX=x+w/2-e.w/2,localCenterY=y+h/2-e.h/2;
 const centerDx=localCenterX*Math.cos(theta)-localCenterY*Math.sin(theta),centerDy=localCenterX*Math.sin(theta)+localCenterY*Math.cos(theta);
 const centerX=e.x+e.w/2+centerDx,centerY=e.y+e.h/2+centerDy;
 const line=e.type==='line'?{lineStartX:((e.lineStartX??0)-x)*w/e.w,lineStartY:((e.lineStartY??0)-y)*h/e.h,lineEndX:((e.lineEndX??e.w)-x)*w/e.w,lineEndY:((e.lineEndY??e.h)-y)*h/e.h}:{};
 const polygon=e.type==='polygon'?{polygonPoints:(e.polygonPoints||[]).map(point=>({x:(point.x-x)*w/e.w,y:(point.y-y)*h/e.h}))}:{};
 return{x:Math.round(centerX-w/2),y:Math.round(centerY-h/2),w:Math.round(w),h:Math.round(h),...(e.type==='path'?{scaleX:e.scaleX*w/e.w,scaleY:e.scaleY*h/e.h}:{}),...line,...polygon};
}

/** Snap a moving selection to display and peer edges/centers in device-pixel space. */
export function snapTranslation(moving:Element[],peers:Element[],delta:Point,display:{width:number;height:number}|null,threshold:number):{delta:Point;guides:AlignmentGuide[]}{
 if(!moving.length)return{delta,guides:[]};
 const bounds={left:Math.min(...moving.map(e=>e.x)),top:Math.min(...moving.map(e=>e.y)),right:Math.max(...moving.map(e=>e.x+e.w)),bottom:Math.max(...moving.map(e=>e.y+e.h))};
 const movingX=[bounds.left,(bounds.left+bounds.right)/2,bounds.right],movingY=[bounds.top,(bounds.top+bounds.bottom)/2,bounds.bottom];
 const targetsX=[...(display?[0,display.width/2,display.width]:[]),...peers.flatMap(e=>[e.x,e.x+e.w/2,e.x+e.w])],targetsY=[...(display?[0,display.height/2,display.height]:[]),...peers.flatMap(e=>[e.y,e.y+e.h/2,e.y+e.h])];
 const closest=(movingMarks:number[],targets:number[],offset:number)=>{let best:{adjust:number;position:number}|undefined;for(const mark of movingMarks){const projected=mark+offset;for(const target of targets){const adjust=target-projected;if(Math.abs(adjust)<=threshold&&(!best||Math.abs(adjust)<Math.abs(best.adjust)))best={adjust,position:target};}}return best;};
 const x=closest(movingX,targetsX,delta.x),y=closest(movingY,targetsY,delta.y);
 return{delta:{x:delta.x+(x?.adjust||0),y:delta.y+(y?.adjust||0)},guides:[...(x?[{axis:'x' as const,position:x.position}]:[]),...(y?[{axis:'y' as const,position:y.position}]:[])]};
}
