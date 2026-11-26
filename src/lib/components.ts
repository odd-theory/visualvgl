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
