import type {Element,Project} from './model';

/** Resolve instance appearance while preserving its document identity and placement. */
export function resolveComponentElement(project:Project,element:Element):Element{
 const definition=element.componentId?project.components.find(item=>item.id===element.componentId):undefined;
 if(!definition)return element;
 return {...definition.element,...(element.overrides as Partial<Element>|undefined),id:element.id,name:element.name,parentId:element.parentId,componentId:element.componentId,overrides:element.overrides,x:element.x,y:element.y,w:element.w,h:element.h,rotation:element.rotation,locked:element.locked,visible:element.visible};
}

/** Bake the resolved appearance into the instance without changing its placement or children. */
export function detachComponent(project:Project,element:Element):Element{
 const resolved=resolveComponentElement(project,element);
 return {...resolved,componentId:undefined,overrides:undefined};
}

/** Apply a definition update to linked children that still match their previous defaults. */
export function propagateComponentChildren(project:Project,componentId:string,sourceInstanceId:string,updatedChildren:Element[]):Project{
 const component=project.components.find(item=>item.id===componentId);
 if(!component)return project;
 const oldById=new Map((component.elements||[]).map(item=>[item.id,item]));
 const nextById=new Map(updatedChildren.map(item=>[item.id,item]));
 const protectedKeys=new Set(['id','name','parentId','componentId','componentSourceId','componentInstanceId','overrides','x','y']);
 const equal=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
 return {...project,components:project.components.map(item=>item.id===componentId?{...item,elements:updatedChildren}:item),screens:project.screens.map(screen=>({...screen,elements:screen.elements.map(item=>{
  if(!item.componentSourceId||!item.componentInstanceId||item.componentInstanceId===sourceInstanceId)return item;
  const root=screen.elements.find(candidate=>candidate.id===item.componentInstanceId);
  const before=oldById.get(item.componentSourceId),after=nextById.get(item.componentSourceId);
  if(root?.componentId!==componentId||!before||!after)return item;
  const patch:Record<string,unknown>={};
  for(const key of new Set([...Object.keys(before),...Object.keys(after)]))if(!protectedKeys.has(key)&&equal((item as unknown as Record<string,unknown>)[key],(before as unknown as Record<string,unknown>)[key]))patch[key]=(after as unknown as Record<string,unknown>)[key];
  if(item.x===root.x+before.x)patch.x=root.x+after.x;
  if(item.y===root.y+before.y)patch.y=root.y+after.y;
  return {...item,...patch};
 })}))};
}

/** Build an editable definition from selected layers, retaining the selected groups' hierarchy. */
export function createComponentFromSelection(elements:Element[],selectedIds:string[],name:string,makeId:()=>string):Project['components'][number]{
 const selected=new Set(selectedIds);let changed=true;
 while(changed){changed=false;for(const item of elements)if(item.parentId&&selected.has(item.parentId)&&!selected.has(item.id)){selected.add(item.id);changed=true}}
 const members=elements.filter(item=>selected.has(item.id));if(!members.length)throw new Error('Select at least one layer.');
 const x=Math.min(...members.map(item=>item.x)),y=Math.min(...members.map(item=>item.y)),right=Math.max(...members.map(item=>item.x+item.w)),bottom=Math.max(...members.map(item=>item.y+item.h));
 const id=makeId();
 if(members.length===1){const item=members[0];return{id,name,element:{...item,id:makeId(),name,x:0,y:0,parentId:undefined,componentId:undefined,componentSourceId:undefined,componentInstanceId:undefined,designOnly:undefined,overrides:undefined},properties:{}}}
 const root:Element={id:makeId(),name,type:'group',x:0,y:0,w:right-x,h:bottom-y,rotation:0,locked:false,scaleX:1,scaleY:1,strokeWidth:0,fill:'#00000000',stroke:'#00000000',opacity:1,text:'',fontSize:16,radius:0,visible:true};
 const ids=new Map(members.map(item=>[item.id,makeId()]));
 const children=members.map(item=>({...item,id:ids.get(item.id)!,x:item.x-x,y:item.y-y,parentId:item.parentId&&ids.has(item.parentId)?ids.get(item.parentId):root.id,componentId:undefined,componentSourceId:undefined,componentInstanceId:undefined,designOnly:undefined,overrides:undefined}));
 return{id,name,element:root,elements:children,properties:{}};
}

export function instantiateComponent(component:Project['components'][number],x:number,y:number,makeId:()=>string,name:string):Element[]{
 const root:Element={...component.element,id:makeId(),name,x,y,parentId:undefined,componentId:component.id,designOnly:undefined,overrides:{}};
 const ids=new Map((component.elements||[]).map(item=>[item.id,makeId()]));
 const children=(component.elements||[]).map(item=>({...item,id:ids.get(item.id)!,x:x+item.x,y:y+item.y,parentId:item.parentId===component.element.id?root.id:ids.get(item.parentId||'')||root.id,componentId:undefined,componentSourceId:item.id,componentInstanceId:root.id,designOnly:undefined,overrides:undefined}));
 return [root,...children];
}
