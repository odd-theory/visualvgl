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
