import type {Element} from './model';

/** Return selected roots in document order, excluding children of selected groups. */
export function selectionRoots(elements:Element[],ids:readonly string[]):Element[]{
 const selected=new Set(ids),byId=new Map(elements.map(item=>[item.id,item]));
 return elements.filter(item=>{if(!selected.has(item.id))return false;let parent=item.parentId;while(parent){if(selected.has(parent))return false;parent=byId.get(parent)?.parentId}return true});
}
export function subtreeIds(elements:Element[],roots:readonly string[]):Set<string>{
 const ids=new Set(roots);let changed=true;while(changed){changed=false;for(const item of elements)if(item.parentId&&ids.has(item.parentId)&&!ids.has(item.id)){ids.add(item.id);changed=true}}return ids;
}
export function deleteLayers(elements:Element[],ids:readonly string[]):Element[]{const removed=subtreeIds(elements,ids);return elements.filter(item=>!removed.has(item.id))}
export function groupLayers(elements:Element[],ids:readonly string[],id:string):{elements:Element[];group:Element}{
 const roots=selectionRoots(elements,ids);if(roots.length<2)throw new Error('Select at least two separate layers.');
 if(roots.some(item=>item.parentId!==roots[0].parentId))throw new Error('Select layers in the same group before grouping them.');
 if(roots.some(item=>!!item.designOnly!==!!roots[0].designOnly))throw new Error('Select either design sources or display layers, not both.');
 const all=subtreeIds(elements,roots.map(item=>item.id)),members=elements.filter(item=>all.has(item.id)),x=Math.min(...members.map(item=>item.x)),y=Math.min(...members.map(item=>item.y)),right=Math.max(...members.map(item=>item.x+item.w)),bottom=Math.max(...members.map(item=>item.y+item.h));
 const group:Element={id,name:`Group ${roots.length}`,type:'group',parentId:roots[0].parentId,x,y,w:right-x,h:bottom-y,rotation:0,locked:false,scaleX:1,scaleY:1,fill:'#00000000',stroke:'#00000000',strokeWidth:0,opacity:1,text:'',fontSize:16,radius:0,visible:true,designOnly:roots[0].designOnly};
 const rootIds=new Set(roots.map(item=>item.id)),at=elements.findIndex(item=>rootIds.has(item.id)),next=elements.map(item=>rootIds.has(item.id)?{...item,parentId:id}:item);next.splice(at,0,group);return{elements:next,group};
}
export function ungroupLayer(elements:Element[],id:string):{elements:Element[];selectedIds:string[]}{
 const group=elements.find(item=>item.id===id);if(!group||group.type!=='group')throw new Error('Select a group to ungroup.');
 const children=elements.filter(item=>item.parentId===id);return{elements:elements.filter(item=>item.id!==id).map(item=>item.parentId===id?{...item,parentId:group.parentId}:item),selectedIds:children.map(item=>item.id)};
}
